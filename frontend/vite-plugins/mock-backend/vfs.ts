import type { ArchiveEntry } from './archive.ts';
import type { Row } from './util.ts';
import { unpack } from './archive.ts';
import { HttpError } from './http.ts';
import { sum } from './util.ts';

export interface FsNode {
  type: 'file' | 'directory' | 'symlink';
  mode: number;
  created: number;
  modified: number;
  content: Buffer;
  children: Map<string, FsNode>;
  target: string;
}

const MIME_TYPES: Record<string, string> = {
  '7z': 'application/x-7z-compressed',
  bz2: 'application/x-bzip2',
  css: 'text/css',
  csv: 'text/csv',
  db: 'application/vnd.sqlite3',
  flac: 'audio/flac',
  gif: 'image/gif',
  gz: 'application/gzip',
  html: 'text/html',
  jar: 'application/jar',
  jpeg: 'image/jpeg',
  jpg: 'image/jpeg',
  js: 'text/javascript',
  json: 'application/json',
  lz: 'application/x-lzip',
  lz4: 'application/x-lz4',
  md: 'text/markdown',
  mp3: 'audio/mpeg',
  ogg: 'audio/ogg',
  png: 'image/png',
  sqlite: 'application/vnd.sqlite3',
  sqlite3: 'application/vnd.sqlite3',
  svg: 'image/svg+xml',
  tar: 'application/x-tar',
  toml: 'application/toml',
  wav: 'audio/x-wav',
  webp: 'image/webp',
  xml: 'application/xml',
  xz: 'application/x-xz',
  yaml: 'application/yaml',
  yml: 'application/yaml',
  zip: 'application/zip',
  zst: 'application/zstd',
};

const isBinary = (content: Buffer) => content.subarray(0, 8192).includes(0);

export function mimeOf(name: string, node: FsNode): string {
  if (node.type === 'directory') return 'inode/directory';
  if (node.type === 'symlink') return 'inode/symlink';
  const known = MIME_TYPES[name.split('.').pop()?.toLowerCase() ?? ''];
  if (known) return known;
  return isBinary(node.content) ? 'application/octet-stream' : 'text/plain';
}

export function normalize(...paths: string[]): string {
  const parts: string[] = [];
  for (const part of paths.join('/').split('/')) {
    if (part === '..') parts.pop();
    else if (part && part !== '.') parts.push(part);
  }
  return `/${parts.join('/')}`;
}

export const dirname = (path: string) => normalize(path, '..');
export const basename = (path: string) => path.split('/').filter(Boolean).pop() ?? '';

export const createFile = (content: Buffer | string, modified = Date.now()): FsNode => ({
  type: 'file',
  mode: 0o644,
  created: modified,
  modified,
  content: Buffer.from(content),
  children: new Map(),
  target: '',
});

export const createDirectory = (modified = Date.now()): FsNode => ({
  ...createFile('', modified),
  type: 'directory',
  mode: 0o755,
});

/** File contents are replaced on write and never mutated, so copies can share them. */
export function copyNode(node: FsNode): FsNode {
  return {
    ...node,
    children: new Map(Array.from(node.children, ([name, child]) => [name, copyNode(child)])),
  };
}

export const nodeSize = (node: FsNode): number =>
  node.type === 'directory' ? sum(Array.from(node.children.values(), nodeSize)) : node.content.length;

export function* walk(node: FsNode, prefix = ''): Generator<[path: string, node: FsNode]> {
  for (const [name, child] of node.children) {
    const path = prefix ? `${prefix}/${name}` : name;
    yield [path, child];
    yield* walk(child, path);
  }
}

export function toArchiveEntries(name: string, node: FsNode): ArchiveEntry[] {
  const entry = (path: string, item: FsNode): ArchiveEntry => ({
    path,
    directory: item.type === 'directory',
    content: item.content,
    mode: item.mode,
    modified: item.modified,
  });

  return [
    ...(name ? [entry(name, node)] : []),
    ...Array.from(walk(node, name), ([path, child]) => entry(path, child)),
  ].filter(({ path }) => path !== '');
}

export function fromArchiveEntries(entries: ArchiveEntry[]): FsNode {
  const root = createDirectory();
  for (const entry of entries) {
    const parts = entry.path.split('/');
    const name = parts.pop()!;
    let parent = root;
    for (const part of parts) {
      let next = parent.children.get(part);
      if (next?.type !== 'directory') parent.children.set(part, (next = createDirectory(entry.modified)));
      parent = next;
    }
    if (entry.directory) {
      if (!parent.children.has(name)) parent.children.set(name, createDirectory(entry.modified));
    } else {
      parent.children.set(name, { ...createFile(entry.content, entry.modified), mode: entry.mode });
    }
  }
  return root;
}

const PERMISSIONS = ['---', '--x', '-w-', '-wx', 'r--', 'r-x', 'rw-', 'rwx'];
const MODE_PREFIX = { directory: 'd', symlink: 'l', file: '-' };
const modeString = (node: FsNode) =>
  MODE_PREFIX[node.type] + [6, 3, 0].map((shift) => PERMISSIONS[(node.mode >> shift) & 7]).join('');

export const missing = (path: string) => new HttpError(404, `file ${path} not found`);

/** An in-memory server filesystem. Backups and trash entries are mounted read-only through `mounts`. */
export class VirtualFs {
  root = createDirectory();

  readonly #archives = new WeakMap<Buffer, FsNode>();
  readonly #mounts: (kind: string, uuid: string) => FsNode | null;

  constructor(mounts: (kind: string, uuid: string) => FsNode | null = () => null) {
    this.#mounts = mounts;
  }

  /** Whether the item at `path` sits in a mount or an archive. Pass a child path to ask about a directory. */
  isReadOnly(path: string): boolean {
    if (/^\/\.(backups|trash)\/[^/]+/.test(normalize(path))) return true;
    const parts = normalize(path).split('/').filter(Boolean);
    return parts.slice(0, -1).some((_, index) => {
      const node = this.find(`/${parts.slice(0, index + 1).join('/')}`, false);
      return node?.type === 'file' && /\.(zip|7z)$/.test(parts[index]);
    });
  }

  /** Resolves a path, following symlinks on the way and looking into archives like directories. */
  find(path: string, followLast = true, depth = 0): FsNode | null {
    const normalized = normalize(path);
    let parts = normalized.split('/').filter(Boolean);
    let node = this.root;
    let current = '/';

    const mount = /^\/\.(backups|trash)\/([^/]+)/.exec(normalized);
    if (mount) {
      const mounted = this.#mounts(mount[1], mount[2]);
      if (!mounted) return null;
      node = mounted;
      parts = parts.slice(2);
      current = mount[0];
    }

    for (const [index, part] of parts.entries()) {
      const child = this.asDirectory(node)?.children.get(part);
      if (!child) return null;
      node = child;

      if (node.type === 'symlink' && (followLast || index < parts.length - 1)) {
        const target = node.target.startsWith('/') ? node.target : `${current}/${node.target}`;
        const resolved = depth < 8 ? this.find(target, true, depth + 1) : null;
        if (!resolved) return null;
        node = resolved;
      }
      current = normalize(current, part);
    }

    return node;
  }

  asDirectory(node: FsNode): FsNode | null {
    if (node.type === 'directory') return node;
    if (node.type !== 'file' || node.content.length === 0) return null;

    let contents = this.#archives.get(node.content);
    if (!contents) {
      try {
        contents = fromArchiveEntries(unpack(node.content, ''));
      } catch {
        return null;
      }
      this.#archives.set(node.content, contents);
    }
    return contents;
  }

  directory(path: string): FsNode {
    const node = this.find(path);
    const directory = node && this.asDirectory(node);
    if (!directory) throw new HttpError(404, `directory ${path} not found`);
    return directory;
  }

  read(path: string): Buffer {
    const node = this.find(path);
    if (node?.type !== 'file') throw missing(path);
    return node.content;
  }

  assertWritable(path: string) {
    if (this.isReadOnly(path)) throw new HttpError(417, 'filesystem is not writable');
  }

  mkdir(path: string): FsNode {
    this.assertWritable(path);
    let node = this.root;
    let current = '/';
    for (const part of normalize(path).split('/').filter(Boolean)) {
      current = normalize(current, part);
      let child = node.children.get(part);
      if (child?.type === 'symlink') child = this.find(current) ?? undefined;
      if (child && child.type !== 'directory') throw new HttpError(417, `${part} is not a directory`);
      if (!child) node.children.set(part, (child = createDirectory()));
      node = child;
    }
    return node;
  }

  write(path: string, content: Buffer | string): FsNode {
    this.assertWritable(path);
    const existing = this.find(path);
    if (existing?.type === 'directory') throw new HttpError(417, `${path} is a directory`);
    if (existing) {
      existing.content = Buffer.from(content);
      existing.modified = Date.now();
      return existing;
    }

    const node = createFile(content);
    this.put(path, node);
    return node;
  }

  put(path: string, node: FsNode) {
    const name = basename(path);
    if (!name) throw new HttpError(417, 'cannot replace the root directory');
    this.assertWritable(path);
    this.mkdir(dirname(path)).children.set(name, node);
  }

  symlink(path: string, target: string) {
    this.put(path, { ...createFile(''), type: 'symlink', mode: 0o777, target });
  }

  take(path: string): FsNode | null {
    this.assertWritable(path);
    const parent = this.find(dirname(path));
    const node = parent?.children.get(basename(path)) ?? null;
    if (node) {
      parent!.children.delete(basename(path));
      parent!.modified = Date.now();
    }
    return node;
  }

  /** The first free `name copy`, `name copy 1`, ... next to `path`. */
  copyName(path: string): string {
    const name = basename(path);
    const dot = this.find(path)?.type === 'directory' ? -1 : name.indexOf('.', 1);
    const [stem, extension] = dot === -1 ? [name, ''] : [name.slice(0, dot), name.slice(dot)];
    for (let index = 0; ; index++) {
      const candidate = normalize(dirname(path), `${stem} copy${index || ''}${extension}`);
      if (!this.find(candidate, false)) return candidate;
    }
  }

  entry(name: string, node: FsNode, path = name): Row {
    const target = node.type === 'symlink' ? (this.find(path) ?? node) : node;
    const size = nodeSize(target);
    const editable = target.type === 'file' && !isBinary(target.content);

    return {
      name,
      mode: modeString(node),
      mode_bits: node.mode.toString(8).padStart(3, '0'),
      size,
      size_physical: Math.ceil(size / 4096) * 4096,
      editable,
      inner_editable: editable,
      directory: target.type === 'directory',
      file: target.type === 'file',
      symlink: node.type === 'symlink',
      virtual: this.isReadOnly(path),
      mime: mimeOf(name, target),
      modified: new Date(node.modified).toISOString(),
      created: new Date(node.created).toISOString(),
    };
  }

  entryAt(path: string): Row | null {
    const node = this.find(path, false);
    return node && this.entry(basename(path), node, path);
  }

  list(path: string, sort = 'name_asc'): Row[] {
    const entries = Array.from(this.directory(path).children, ([name, node]) =>
      this.entry(name, node, normalize(path, name)),
    );
    const [, field, direction] = /^(.*)_(asc|desc)$/.exec(sort) ?? [null, 'name', 'asc'];
    const key = field === 'physical_size' ? 'size_physical' : field;
    const compare = (a: Row, b: Row) =>
      typeof a[key] === 'number' ? a[key] - b[key] : String(a[key]).localeCompare(String(b[key]));

    return entries.sort(
      (a, b) => Number(b.directory) - Number(a.directory) || (direction === 'desc' ? -1 : 1) * compare(a, b),
    );
  }
}

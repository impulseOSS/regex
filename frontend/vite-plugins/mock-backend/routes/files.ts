import { createHash } from 'node:crypto';
import { crc32 } from 'node:zlib';
import { archiveExtension, pack } from '../archive.ts';
import { offerArchive, offerDownload } from '../downloads.ts';
import { type Context, HttpError, notFound, paginate, readFiles, Reply, type Router, text } from '../http.ts';
import { assertServerPermission, hasServerPermission, hiddenFiles } from '../permissions.ts';
import { fileNameOf, pulledContent } from '../pull.ts';
import { renderUpload, type ServerRuntime } from '../runtime.ts';
import { query, withDatabaseFile } from '../sql.ts';
import { globToRegex, now, type Row, token, uuid } from '../util.ts';
import {
  basename,
  copyNode,
  dirname,
  type FsNode,
  missing,
  nodeSize,
  normalize,
  toArchiveEntries,
  walk,
} from '../vfs.ts';
import { serverLog, serverOf as findServer } from './server.ts';

const BASE = '/api/client/servers/:server/files';

/** CurseForge fingerprints are a murmur2 hash of the file without its whitespace. */
function curseforge(content: Buffer): string {
  const data = content.filter((byte) => ![9, 10, 13, 32].includes(byte));
  const m = 0x5bd1e995;
  const mix = (k: number) => {
    const scaled = Math.imul(k, m);
    return Math.imul(scaled ^ (scaled >>> 24), m);
  };
  let hash = 1 ^ data.length;
  let index = 0;
  for (; index + 4 <= data.length; index += 4) {
    const word = data[index] | (data[index + 1] << 8) | (data[index + 2] << 16) | (data[index + 3] << 24);
    hash = Math.imul(hash, m) ^ mix(word);
  }
  const rest = data.length - index;
  if (rest > 0) {
    for (let i = rest - 1; i >= 0; i--) hash ^= data[index + i] << (8 * i);
    hash = Math.imul(hash, m);
  }
  hash = Math.imul(hash ^ (hash >>> 13), m);
  return String((hash ^ (hash >>> 15)) >>> 0);
}

function fingerprint(content: Buffer, algorithm: string): string {
  if (algorithm === 'crc32') return crc32(content).toString(16).padStart(8, '0');
  if (algorithm === 'curseforge') return curseforge(content);
  return createHash(algorithm).update(content).digest('hex');
}

function directorySizes(name: string, node: FsNode, depth: number): Row {
  const children = Array.from(node.children);
  const directories = children.filter(([, child]) => child.type === 'directory');
  const size = nodeSize(node);
  const shown = depth > 0 ? directories : [];
  const files = children.filter(([, child]) => child.type !== 'directory');
  return {
    name,
    size,
    size_physical: Math.ceil(size / 4096) * 4096,
    files_size: files.reduce((total, [, child]) => total + nodeSize(child), 0),
    inaccessible_size: 0,
    other_size: 0,
    other_count: 0,
    truncated: depth === 0 && directories.length > 0,
    children: shown.map(([childName, child]) => directorySizes(childName, child, depth - 1)),
  };
}

function search(runtime: ServerRuntime, limit: number, body: Row, hidden: (path: string) => boolean): Row {
  const root = normalize(body.root);
  const { path_filter: paths, size_filter: sizes, content_filter: content, match_context: context } = body;
  const globs = (patterns: string[]) => patterns.map((pattern) => globToRegex(pattern, paths.case_insensitive));
  const include = paths ? globs(paths.include) : [];
  const exclude = paths ? globs(paths.exclude) : [];
  const entries: Row[] = [];
  const matches: Row[] = [];

  for (const [path, node] of walk(runtime.fs.directory(root))) {
    if (entries.length >= limit) break;
    if (node.type !== 'file' || hidden(normalize(root, path))) continue;
    if (include.length > 0 && !include.some((regex) => regex.test(path))) continue;
    if (exclude.some((regex) => regex.test(path))) continue;
    if (sizes && (node.content.length < sizes.min || (sizes.max > 0 && node.content.length > sizes.max))) continue;

    const entry: Row = { ...runtime.fs.entry(basename(path), node, normalize(root, path)), name: path };
    if (!content) {
      entries.push(entry);
      continue;
    }

    const found = entry.editable && node.content.length <= content.max_search_size;
    const file = found ? contentMatches(node.content.toString(), content, context) : null;
    if (file && file.blocks.length > 0) {
      entries.push(entry);
      matches.push({ file: path, ...file });
    } else if (content.include_unmatched) {
      entries.push(entry);
    }
  }
  return { entries, ...(content && context ? { content_matches: matches } : {}) };
}

function contentMatches(source: string, filter: Row, context: Row | undefined): { truncated: boolean; blocks: Row[] } {
  const { before = 0, after = 0, max_matches: max = 1 } = context ?? {};
  const fold = (value: string) => (filter.case_insensitive ? value.toLowerCase() : value);
  const needle = fold(filter.query);
  const lines = source.split('\n');
  const hits = lines.flatMap((line, index) => (fold(line).includes(needle) ? [index] : []));

  const blocks: Row[] = [];
  for (const hit of hits.slice(0, max)) {
    const start = Math.max(0, hit - before);
    const end = Math.min(lines.length - 1, hit + after);
    const previous = blocks.at(-1);
    // overlapping context is shown once
    if (previous && start <= previous.end_line) previous.end_line = end + 1;
    else blocks.push({ start_line: start + 1, end_line: end + 1 });
  }

  for (const block of blocks) {
    block.content = lines.slice(block.start_line - 1, block.end_line).join('\n');
    block.matches = [];
    const folded = fold(block.content);
    for (let at = folded.indexOf(needle); at !== -1; at = folded.indexOf(needle, at + needle.length)) {
      const startByte = Buffer.byteLength(block.content.slice(0, at));
      block.matches.push({
        start_byte: startByte,
        end_byte: startByte + Buffer.byteLength(block.content.slice(at, at + needle.length)),
      });
    }
  }
  return { truncated: hits.length > max, blocks };
}

/** Reports files as missing when the rules of a subuser hide them, wherever a request names them. */
function assertVisible({ db, user, query: params, body }: Context, server: Row) {
  const hidden = hiddenFiles(db, server, user);
  const root = body.root ?? params.get('root') ?? '/';
  const files = [
    ...(Array.isArray(body.files) ? body.files : []),
    ...params.getAll('files'),
    body.file,
    body.link,
    body.name,
  ];
  const named = files.flatMap((file) => (typeof file === 'object' ? [file?.from, file?.to, file?.file] : [file]));
  const paths = [root, params.get('file'), params.get('directory'), body.path, body.destination];
  for (const path of [
    ...paths,
    ...named.filter((file) => typeof file === 'string').map((file) => normalize(root, file)),
  ]) {
    if (typeof path === 'string' && hidden(normalize(path))) throw new HttpError(404, 'file not found');
  }
}

/** The server a request is about, once every file it names turned out to be visible to the user. */
function serverOf(ctx: Context): ServerRuntime {
  const runtime = findServer(ctx);
  assertVisible(ctx, runtime.server);
  return runtime;
}

export function fileRoutes(router: Router) {
  const paths = ({ body }: Context): string[] => body.files.map((file: string) => normalize(body.root, file));
  const queryPath = ({ query: params }: Context, key: string) => normalize(params.get(key) ?? '/');

  router.get(`${BASE}/list`, (ctx) => {
    const { fs, server, uploads } = serverOf(ctx);
    const directory = queryPath(ctx, 'directory');
    const hidden = hiddenFiles(ctx.db, server, ctx.user);
    const entries = fs.list(directory, ctx.query.get('sort') ?? undefined);
    const virtual = fs.isReadOnly(`${directory}/x`);
    return {
      is_filesystem_primary: !virtual,
      is_filesystem_writable: !virtual,
      is_filesystem_fast: !virtual,
      entries: paginate(
        ctx,
        entries.filter(({ name }) => !hidden(normalize(directory, name))),
      ),
      uploads: Array.from(uploads.values())
        .filter((upload) => upload.directory === directory)
        .map(renderUpload),
    };
  });

  router.get(`${BASE}/contents`, (ctx) => {
    const { fs } = serverOf(ctx);
    const path = queryPath(ctx, 'file');
    const content = fs.read(path);
    const limit = ctx.db.settings.server.max_file_manager_view_size;
    if (content.length > limit) throw new HttpError(413, 'file size exceeds limit');
    serverLog(ctx, 'file.read-content', { file: path });
    return new Reply(content, { 'Content-Type': 'application/octet-stream' });
  });
  router.post(`${BASE}/write`, (ctx) => {
    const runtime = serverOf(ctx);
    runtime.writeFile(queryPath(ctx, 'file'), ctx.raw, ctx.user);
  });
  router.get(`${BASE}/lines`, (ctx) => {
    const content = serverOf(ctx).fs.read(queryPath(ctx, 'file')).toString();
    const lines = content.split('\n');
    const start = Math.max(1, Number(ctx.query.get('start_line')) || 1);
    const end = Math.min(lines.length, Number(ctx.query.get('end_line')) || start + 100);
    const selected = lines.slice(start - 1, end);
    return {
      start_line: selected.length > 0 ? start : null,
      end_line: selected.length > 0 ? start + selected.length - 1 : null,
      content: selected.join('\n'),
      eof: end >= lines.length,
    };
  });
  router.get(`${BASE}/fingerprint`, (ctx) => ({
    fingerprint: fingerprint(serverOf(ctx).fs.read(queryPath(ctx, 'file')), ctx.query.get('algorithm') ?? 'sha256'),
  }));
  router.post(`${BASE}/stat`, (ctx) => {
    const { fs } = serverOf(ctx);
    const entries = (ctx.body.files as string[]).map((file) => {
      const entry = fs.entryAt(normalize(ctx.body.root, file));
      return entry && { ...entry, name: file };
    });
    return { entries: entries.filter((entry) => entry !== null) };
  });
  router.get(`${BASE}/directory-sizes`, (ctx) => {
    const directory = queryPath(ctx, 'directory');
    const depth = Number(ctx.query.get('depth') ?? 3);
    return {
      directory_sizes: directorySizes(basename(directory) || '/', serverOf(ctx).fs.directory(directory), depth),
    };
  });
  router.post(`${BASE}/ignore-matches`, (ctx) => {
    const { fs } = serverOf(ctx);
    const files = Array.from(walk(fs.root), ([path]) => path);
    const limit = ctx.db.settings.server.max_file_manager_search_results;
    return {
      counts: (ctx.body.patterns as string[]).map((pattern) => {
        const regex = globToRegex(pattern.trim().replace(/^!/, ''));
        return pattern.trim() === '' || pattern.startsWith('#')
          ? null
          : Math.min(limit, files.filter((path) => regex.test(path)).length);
      }),
    };
  });
  router.post(`${BASE}/search`, (ctx) => {
    const { db, body, user } = ctx;
    const runtime = serverOf(ctx);
    if (body.content_filter) assertServerPermission(db, runtime.server, user, 'files.read-content');
    const limit = db.settings.server.max_file_manager_search_results;
    return search(runtime, limit, body, hiddenFiles(db, runtime.server, user));
  });

  router.post(`${BASE}/sqlite-query`, (ctx) => {
    const runtime = serverOf(ctx);
    const { file, query: sql, rows, read_only: readOnly } = ctx.body;
    const path = normalize(file);
    if (!readOnly) assertServerPermission(ctx.db, runtime.server, ctx.user, 'files.update');
    const { result, content } = withDatabaseFile(runtime.fs.read(path), (sqlite) => query(sqlite, sql, rows, readOnly));
    if (!readOnly) runtime.writeFile(path, content, ctx.user);
    serverLog(ctx, 'file.sqlite-query', { file: path, query: sql });
    return { results: result };
  });

  // changes

  router.put(`${BASE}/chmod`, (ctx) => {
    const { fs } = serverOf(ctx);
    const { root, files } = ctx.body;
    let updated = 0;
    for (const { file, mode, recursive } of files) {
      const path = normalize(root, file);
      const node = fs.find(path);
      if (!node) continue;
      fs.assertWritable(path);
      node.mode = Number.parseInt(String(mode), 8) & 0o777;
      updated++;
      if (!recursive) continue;
      for (const [, child] of walk(node)) {
        // a directory without its execute bits could not be opened anymore
        child.mode = child.type === 'directory' ? node.mode | ((node.mode & 0o444) >> 2) : node.mode;
        updated++;
      }
    }
    serverLog(ctx, 'file.chmod', { directory: root, files });
    return { updated };
  });
  router.post(`${BASE}/create-directory`, (ctx) => {
    const path = normalize(ctx.body.root, ctx.body.name);
    const { fs } = serverOf(ctx);
    if (fs.find(path, false)) throw new HttpError(417, 'file or directory already exists');
    fs.mkdir(path);
    serverLog(ctx, 'file.create-directory', { directory: ctx.body.root, name: ctx.body.name });
  });
  router.post(`${BASE}/create-symlink`, (ctx) => {
    const { fs } = serverOf(ctx);
    const { root, link, target } = ctx.body;
    const path = normalize(root, link);
    if (fs.find(path, false)) throw new HttpError(417, 'file or directory already exists');
    fs.symlink(path, target);
    serverLog(ctx, 'file.create-symlink', { directory: root, link, target });
  });
  router.put(`${BASE}/rename`, (ctx) => {
    const runtime = serverOf(ctx);
    const { root, files } = ctx.body;
    let renamed = 0;
    for (const { from, to } of files) {
      const [source, target] = [normalize(root, from), normalize(root, to)];
      if (source === target || !runtime.fs.find(source, false) || runtime.fs.find(target, false)) continue;
      if (target.startsWith(`${source}/`)) throw new HttpError(417, 'cannot move a directory into itself');
      runtime.rename(source, target);
      renamed++;
    }
    if (renamed > 0) serverLog(ctx, 'file.rename', { directory: root, files });
    return { renamed };
  });
  router.post(`${BASE}/delete`, (ctx) => {
    const runtime = serverOf(ctx);
    const entries = [];
    let deleted = 0;
    for (const path of paths(ctx)) {
      if (!runtime.fs.find(path, false)) continue;
      const entry = runtime.remove(path, ctx.body.permanent ?? false);
      if (entry) entries.push(runtime.renderTrash(entry));
      deleted++;
    }
    if (deleted > 0) {
      serverLog(ctx, entries.length > 0 ? 'file.trash' : 'file.delete', {
        directory: ctx.body.root,
        files: ctx.body.files,
      });
    }
    return { deleted, entries };
  });
  router.post(`${BASE}/patch`, (ctx) => {
    const runtime = serverOf(ctx);
    const { root, format, source, strip } = ctx.body;
    if (format !== 'git') throw new HttpError(417, 'the mock backend can only apply git patches');
    for (const permission of ['files.create', 'files.delete']) {
      assertServerPermission(ctx.db, runtime.server, ctx.user, permission);
    }
    const patch =
      source.type === 'file'
        ? runtime.fs.read(normalize(root, source.path)).toString()
        : Buffer.from(source.data, 'base64').toString();
    const patched = runtime.patch(root, patch, strip);
    serverLog(ctx, 'file.patch', { directory: root, files: patched });
    return { patched: patched.length };
  });

  // operations, which report their progress through the console socket

  const start = (
    runtime: ServerRuntime,
    data: Row,
    size: number,
    files: number,
    apply: () => void | Promise<void>,
  ) => ({ identifier: runtime.operation(data, size, files, apply).id });
  const totals = (nodes: FsNode[]): [size: number, files: number] => [
    nodes.reduce((total, node) => total + nodeSize(node), 0),
    nodes.reduce((total, node) => total + 1 + Array.from(walk(node)).length, 0),
  ];
  const existing = (runtime: ServerRuntime, path: string): FsNode => {
    const node = runtime.fs.find(path);
    if (!node) throw missing(path);
    return node;
  };

  router.delete(`${BASE}/operations/:id`, (ctx) => {
    serverOf(ctx).cancelOperation(ctx.params.id);
    serverLog(ctx, 'file.operation.cancel', { operation: ctx.params.id });
  });
  router.post(`${BASE}/copy`, (ctx) => {
    const runtime = serverOf(ctx);
    const path = normalize(ctx.body.path);
    const node = existing(runtime, path);
    const target = ctx.body.destination ? normalize(ctx.body.destination) : runtime.fs.copyName(path);
    if (!ctx.body.overwrite && runtime.fs.find(target, false)) throw new HttpError(409, 'destination already exists');
    runtime.fs.assertWritable(target);
    serverLog(ctx, 'file.copy', { file: path, destination: target });
    return start(runtime, { type: 'copy', path, destination_path: target }, ...totals([node]), () => {
      runtime.fs.put(target, copyNode(node));
      runtime.collab.fileChanged(target);
    });
  });
  const splitConflicts = (runtime: ServerRuntime, root: string, files: Row[], overwrite: boolean) => {
    const skipped: Row[] = [];
    const accepted = files.filter(({ to }) => {
      const entry = overwrite ? null : runtime.fs.entryAt(normalize(root, to));
      if (entry) skipped.push({ ...entry, name: to });
      return !entry;
    });
    return { skipped, accepted };
  };
  router.post(`${BASE}/copy-many`, (ctx) => {
    const runtime = serverOf(ctx);
    const { root, files, overwrite } = ctx.body;
    const { skipped, accepted } = splitConflicts(runtime, root, files, overwrite);
    const nodes = accepted.map(({ from }) => existing(runtime, normalize(root, from)));
    serverLog(ctx, 'file.copy-many', { directory: root, files });
    return {
      skipped,
      ...start(runtime, { type: 'copy_many', path: root, files: accepted }, ...totals(nodes), () => {
        for (const [index, { to }] of accepted.entries()) {
          const target = normalize(root, to);
          runtime.fs.put(target, copyNode(nodes[index]));
          runtime.collab.fileChanged(target);
        }
      }),
    };
  });
  router.post(`${BASE}/copy-remote-many`, (ctx) => {
    const runtime = serverOf(ctx);
    const { root, files, destination, destination_servers: servers, overwrite } = ctx.body;
    return {
      results: (servers as string[]).map((id) => {
        const failed = (error: string) => ({ server: id, identifier: null, error, skipped: [] });
        const server = ctx.db.servers.find((entry) => entry.uuid === id);
        if (!server || !ctx.db.access(server, ctx.user)) return failed('server not found');
        const target = ctx.db.runtime(server);
        if (target.blocked) return failed(target.blocked);
        if (!hasServerPermission(ctx.db, server, ctx.user, 'files.create')) return failed('missing permission');

        const { skipped, accepted } = splitConflicts(target, destination, files, overwrite);
        if (accepted.length === 0) return { server: id, identifier: null, error: null, skipped };
        const nodes = accepted.map(({ from }) => existing(runtime, normalize(root, from)));
        const data = {
          type: 'copy_remote',
          server: runtime.server.uuid,
          path: root,
          files: accepted.map(({ from }) => from),
          destination_server: id,
          destination_path: destination,
        };
        serverLog(ctx, 'file.copy-remote', { directory: root, files, destination, server: id });
        const { identifier } = start(runtime, data, ...totals(nodes), () => {
          for (const [index, { to }] of accepted.entries()) {
            const path = normalize(destination, to);
            target.fs.put(path, copyNode(nodes[index]));
            target.collab.fileChanged(path);
          }
        });
        return { server: id, identifier, error: null, skipped };
      }),
    };
  });
  router.post(`${BASE}/compress`, (ctx) => {
    const runtime = serverOf(ctx);
    const { root, files, format } = ctx.body;
    const nodes = paths(ctx).map((path) => existing(runtime, path));
    const name = ctx.body.name || `archive-${now().slice(0, 19).replace(/[:T]/g, '-')}${archiveExtension(format)}`;
    const target = normalize(root, name);
    runtime.fs.assertWritable(target);
    serverLog(ctx, 'file.compress', { directory: root, name, files });
    return start(runtime, { type: 'compress', path: target, files }, ...totals(nodes), () => {
      const entries = nodes.flatMap((node, index) => toArchiveEntries(normalize(files[index]).slice(1), node));
      runtime.fs.write(target, pack(format, entries));
    });
  });
  router.post(`${BASE}/decompress`, (ctx) => {
    const runtime = serverOf(ctx);
    const { root, file } = ctx.body;
    const path = file.startsWith('/') ? normalize(file) : normalize(root, file);
    runtime.fs.assertWritable(normalize(root, 'x'));
    serverLog(ctx, 'file.decompress', { directory: root, file });
    const data = { type: 'decompress', path, destination_path: normalize(root) };
    return start(runtime, data, runtime.fs.read(path).length, 12, () => runtime.extract(path, root));
  });
  router.post(`${BASE}/pull`, (ctx) => {
    const runtime = serverOf(ctx);
    const { root, url } = ctx.body;
    const target = normalize(root, ctx.body.name || fileNameOf(url));
    runtime.fs.assertWritable(target);
    serverLog(ctx, 'file.pull', { directory: root, url });
    return start(runtime, { type: 'pull', destination_path: target }, pulledContent(url).length, 1, () => {
      runtime.writeFile(target, pulledContent(url), ctx.user);
    });
  });
  router.post(`${BASE}/pull/query`, ({ body }) => ({
    query_result: {
      file_name: fileNameOf(body.url),
      file_size: pulledContent(body.url).length,
      final_url: body.url,
      headers: { 'content-type': 'text/plain' },
    },
  }));

  // revisions

  const revisionsOf = (ctx: Context) => {
    const path = queryPath(ctx, 'file');
    return serverOf(ctx).revisions.filter((revision) => revision.path === path);
  };
  router.get(`${BASE}/revisions`, (ctx) => ({
    revisions: revisionsOf(ctx).map((revision) => ({
      id: revision.id,
      user: ctx.db.renderOptionalUser(revision.user_uuid),
      size: revision.size,
      is_snapshot: revision.is_snapshot,
      created: revision.created,
    })),
  }));
  router.get(`${BASE}/revisions/:id`, (ctx) => {
    const revision = revisionsOf(ctx).find((entry) => entry.id === Number(ctx.params.id));
    if (!revision) throw notFound('revision');
    return text(revision.content.toString());
  });

  trashRoutes(router);
  transferRoutes(router, queryPath);
}

/** Items restored out of a trashed directory, by the id that puts them back. */
const restorations = new Map<string, { entry: string; from: string; to: string }>();

function trashRoutes(router: Router) {
  const TRASH = `${BASE}/trash`;
  const find = (ctx: Context) => {
    const entry = serverOf(ctx).trash.find((item) => item.uuid === ctx.params.entry);
    if (!entry) throw notFound('trash entry');
    return entry;
  };

  router.get(TRASH, (ctx) => {
    const runtime = serverOf(ctx);
    return { entries: paginate(ctx, runtime.trash, runtime.renderTrash) };
  });
  router.delete(TRASH, (ctx) => {
    const runtime = serverOf(ctx);
    const { selector } = ctx.body;
    const before = runtime.trash.length;
    runtime.trash = selector.type === 'all' ? [] : runtime.trash.filter(({ uuid: id }) => !selector.uuids.includes(id));
    serverLog(ctx, selector.type === 'all' ? 'file.trash.empty' : 'file.trash.delete', {});
    return { deleted: before - runtime.trash.length };
  });
  router.get(`${TRASH}/:entry`, (ctx) => ({ entry: serverOf(ctx).renderTrash(find(ctx)) }));

  router.post(`${TRASH}/restore`, (ctx) => {
    const runtime = serverOf(ctx);
    const restored: Row[] = [];
    const conflicts: Row[] = [];
    for (const { uuid: id, path } of ctx.body.entries) {
      const entry = runtime.trash.find((item) => item.uuid === id);
      if (!entry) continue;
      const target = normalize(path ?? entry.path);
      const destination = ctx.body.overwrite ? null : runtime.fs.entryAt(target);
      if (destination) {
        conflicts.push({ uuid: id, destination });
        continue;
      }
      runtime.fs.put(target, entry.node);
      runtime.trash.splice(runtime.trash.indexOf(entry), 1);
      runtime.collab.fileChanged(target);
      restored.push({ ...runtime.renderTrash(entry), name: basename(target), path: target });
    }
    if (restored.length > 0) serverLog(ctx, 'file.trash.restore', { files: restored.map(({ path }) => path) });
    return { restored, conflicts };
  });

  /** The directory inside a trash entry that holds `from`. */
  const holder = (root: FsNode, from: string): FsNode | null =>
    dirname(from)
      .split('/')
      .filter(Boolean)
      .reduce<FsNode | null>((node, part) => node?.children.get(part) ?? null, root);

  router.post(`${TRASH}/:entry/restore`, (ctx) => {
    const runtime = serverOf(ctx);
    const entry = find(ctx);
    const restored: Row[] = [];
    const conflicts: Row[] = [];
    for (const { from, to } of ctx.body.files) {
      const parent = holder(entry.node, from);
      const node = parent?.children.get(basename(from));
      if (!parent || !node) continue;
      const target = normalize(to ?? `${entry.path}/${from}`);
      const destination = ctx.body.overwrite ? null : runtime.fs.entryAt(target);
      if (destination) {
        conflicts.push({ from, destination });
        continue;
      }
      runtime.fs.put(target, node);
      parent.children.delete(basename(from));
      runtime.collab.fileChanged(target);
      const restoration = uuid();
      restorations.set(restoration, { entry: entry.uuid, from, to: target });
      restored.push({ from, to: target, restoration });
    }
    if (restored.length > 0) serverLog(ctx, 'file.trash.restore', { files: restored.map(({ to }) => to) });
    return { restored, conflicts, entry: runtime.renderTrash(entry) };
  });
  router.post(`${TRASH}/:entry/return`, (ctx) => {
    const runtime = serverOf(ctx);
    const entry = find(ctx);
    let returned = 0;
    let unavailable = 0;
    for (const id of ctx.body.restorations as string[]) {
      const restoration = restorations.get(id);
      const parent = restoration && restoration.entry === entry.uuid ? holder(entry.node, restoration.from) : null;
      const node = parent && runtime.fs.take(restoration!.to);
      if (!node) {
        unavailable++;
        continue;
      }
      parent!.children.set(basename(restoration!.from), node);
      restorations.delete(id);
      runtime.collab.fileChanged(restoration!.to);
      returned++;
    }
    return { returned, unavailable };
  });
}

const uploadTokens = new Map<string, { runtime: ServerRuntime; user: Row }>();

/** Uploads and downloads go to the node directly, authorized by a token in the url. */
function transferRoutes(router: Router, queryPath: (ctx: Context, key: string) => string) {
  router.get(`${BASE}/download`, (ctx) => {
    const { fs, server } = serverOf(ctx);
    const root = queryPath(ctx, 'root');
    const files = ctx.query.getAll('files');
    const format = ctx.query.get('archive_format') ?? 'tar_gz';
    const items = files.map((file) => {
      const node = fs.find(normalize(root, file));
      if (!node) throw missing(file);
      return { name: basename(file), node };
    });
    serverLog(ctx, 'file.download', { directory: root, files });

    const [first] = items;
    if (!first) throw new HttpError(400, 'no files selected');
    if (items.length === 1 && first.node.type === 'file') {
      return offerDownload(ctx, server.node_uuid, first.name, () => first.node.content);
    }
    const name = items.length === 1 ? first.name : `${basename(root) || server.name}`;
    return offerArchive(ctx, server.node_uuid, name, format, () =>
      items.flatMap((item) => toArchiveEntries(item.name, item.node)),
    );
  });

  router.get(`${BASE}/upload`, (ctx) => {
    const runtime = serverOf(ctx);
    const id = token();
    uploadTokens.set(id, { runtime, user: ctx.user });
    return { url: `${ctx.origin}/wings-proxy/${runtime.server.node_uuid}/upload/file?token=${id}` };
  });

  const UPLOAD = '/wings-proxy/:node/upload/file';
  const guest = { guest: true };
  const authorize = (ctx: Context) => {
    const grant = uploadTokens.get(ctx.query.get('token') ?? '');
    if (!grant) throw new HttpError(401, 'invalid upload token');
    return grant;
  };
  const assertUploadable = ({ db }: Context, { server }: ServerRuntime, user: Row, path: string) => {
    if (hiddenFiles(db, server, user)(path)) throw new HttpError(404, 'file not found');
  };

  router.post(
    UPLOAD,
    async (ctx) => {
      const { runtime, user } = authorize(ctx);
      for (const file of await readFiles(ctx)) {
        const path = normalize(queryPath(ctx, 'directory'), file.name);
        assertUploadable(ctx, runtime, user, path);
        runtime.writeFile(path, file.content, user);
      }
    },
    guest,
  );

  const upload = (ctx: Context) => {
    const { runtime, user } = authorize(ctx);
    const directory = queryPath(ctx, 'directory');
    const name = ctx.query.get('file') ?? '';
    const path = normalize(directory, name);
    assertUploadable(ctx, runtime, user, path);
    return { runtime, user, directory: dirname(path), path, name: basename(path) };
  };
  const offset = (value: number, status = 200) => new Reply(null, { 'Upload-Offset': String(value) }, status);

  router.add(
    'HEAD',
    UPLOAD,
    (ctx) => {
      const { runtime, path } = upload(ctx);
      return offset(runtime.uploads.get(path)?.uploaded ?? 0);
    },
    guest,
  );
  router.patch(
    UPLOAD,
    (ctx) => {
      const { runtime, user, directory, path, name } = upload(ctx);
      const current = runtime.uploads.get(path) ?? {
        name: `.${name}.upload`,
        target_name: name,
        directory,
        user: user.uuid,
        user_name: user.username,
        uploaded: 0,
        total: Number(ctx.headers['upload-length']) || null,
        resumable: true,
        active: true,
        started: now(),
        updated: now(),
        chunks: [],
      };
      if (Number(ctx.headers['upload-offset']) !== current.uploaded) return offset(current.uploaded, 409);

      runtime.fs.assertWritable(path);
      current.chunks.push(ctx.raw);
      current.uploaded += ctx.raw.length;
      current.updated = now();
      if (ctx.headers['upload-complete'] === '?1') {
        runtime.uploads.delete(path);
        runtime.writeFile(path, Buffer.concat(current.chunks), user);
      } else {
        runtime.uploads.set(path, current);
      }
      runtime.broadcastUploads();
      return offset(current.uploaded);
    },
    guest,
  );
  router.delete(
    UPLOAD,
    (ctx) => {
      const { runtime, path } = upload(ctx);
      runtime.uploads.delete(path);
      runtime.broadcastUploads();
    },
    guest,
  );
}

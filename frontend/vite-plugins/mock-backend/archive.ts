import zlib from 'node:zlib';

export interface ArchiveEntry {
  /** Relative path without a leading or trailing slash. */
  path: string;
  directory: boolean;
  content: Buffer;
  mode: number;
  modified: number;
}

const EXTENSIONS: Record<string, string> = {
  tar: '.tar',
  tar_gz: '.tar.gz',
  tar_xz: '.tar.xz',
  tar_lzip: '.tar.lz',
  tar_bz2: '.tar.bz2',
  tar_lz4: '.tar.lz4',
  tar_zstd: '.tar.zst',
  zip: '.zip',
  seven_zip: '.7z',
};

export const archiveExtension = (format: string) => EXTENSIONS[format] ?? '.tar.gz';

function packTar(entries: ArchiveEntry[]): Buffer {
  const chunks: Buffer[] = [];

  for (const entry of entries) {
    const header = Buffer.alloc(512);
    const name = entry.directory ? `${entry.path}/` : entry.path;
    // ustar splits long paths into a 155 byte prefix and a 100 byte name
    const split = Buffer.byteLength(name) > 100 ? name.lastIndexOf('/', name.length - 2) : -1;
    header.write(name.slice(split + 1), 0, 100);
    header.write(`${entry.mode.toString(8).padStart(7, '0')}\0`, 100);
    header.write('0001750\0', 108);
    header.write('0001750\0', 116);
    header.write(`${entry.content.length.toString(8).padStart(11, '0')}\0`, 124);
    header.write(
      `${Math.floor(entry.modified / 1000)
        .toString(8)
        .padStart(11, '0')}\0`,
      136,
    );
    header.write('        ', 148);
    header.write(entry.directory ? '5' : '0', 156);
    header.write('ustar\x0000', 257);
    if (split > 0) header.write(name.slice(0, split), 345, 155);
    const checksum = header.reduce((total, byte) => total + byte, 0);
    header.write(`${checksum.toString(8).padStart(6, '0')}\0 `, 148);

    chunks.push(header, entry.content, Buffer.alloc((512 - (entry.content.length % 512)) % 512));
  }

  chunks.push(Buffer.alloc(1024));
  return Buffer.concat(chunks);
}

function unpackTar(data: Buffer): ArchiveEntry[] {
  const entries: ArchiveEntry[] = [];
  const string = (start: number, length: number) =>
    data
      .subarray(start, start + length)
      .toString()
      .split('\0')[0];

  let longName: string | null = null;
  for (let offset = 0; offset + 512 <= data.length && data[offset] !== 0;) {
    const size = parseInt(string(offset + 124, 12).trim() || '0', 8) || 0;
    const type = string(offset + 156, 1) || '0';
    const content = data.subarray(offset + 512, offset + 512 + size);
    const prefix = string(offset + 257, 5) === 'ustar' ? string(offset + 345, 155) : '';
    const name = longName ?? (prefix ? `${prefix}/${string(offset, 100)}` : string(offset, 100));
    longName = null;

    if (type === 'L') longName = content.toString().split('\0')[0];
    else if (type === 'x') longName = /\d+ path=([^\n]+)\n/.exec(content.toString())?.[1] ?? null;
    else if (type === '0' || type === '5') {
      entries.push({
        path: name,
        directory: type === '5',
        content: type === '5' ? Buffer.alloc(0) : Buffer.from(content),
        mode: parseInt(string(offset + 100, 8).trim() || '644', 8) & 0o777,
        modified: (parseInt(string(offset + 136, 12).trim() || '0', 8) || 0) * 1000,
      });
    }

    offset += 512 + Math.ceil(size / 512) * 512;
  }

  return entries;
}

function packZip(entries: ArchiveEntry[]): Buffer {
  const files: Buffer[] = [];
  const directory: Buffer[] = [];
  let offset = 0;

  for (const entry of entries) {
    const name = Buffer.from(entry.directory ? `${entry.path}/` : entry.path);
    const compressed = entry.directory ? entry.content : zlib.deflateRawSync(entry.content);
    const date = new Date(entry.modified);
    const time = (date.getHours() << 11) | (date.getMinutes() << 5) | (date.getSeconds() >> 1);
    const day = ((Math.max(date.getFullYear(), 1980) - 1980) << 9) | ((date.getMonth() + 1) << 5) | date.getDate();

    const shared = Buffer.alloc(26);
    shared.writeUInt16LE(20, 0);
    shared.writeUInt16LE(0x800, 2);
    shared.writeUInt16LE(entry.directory ? 0 : 8, 4);
    shared.writeUInt16LE(time, 6);
    shared.writeUInt16LE(day, 8);
    shared.writeUInt32LE(zlib.crc32(entry.content), 10);
    shared.writeUInt32LE(compressed.length, 14);
    shared.writeUInt32LE(entry.content.length, 18);
    shared.writeUInt16LE(name.length, 22);

    const tail = Buffer.alloc(14);
    tail.writeUInt32LE((((entry.directory ? 0o040000 : 0o100000) | entry.mode) << 16) >>> 0, 6);
    tail.writeUInt32LE(offset, 10);

    files.push(Buffer.from('PK\x03\x04', 'latin1'), shared, name, compressed);
    directory.push(Buffer.from('PK\x01\x02\x14\x03', 'latin1'), shared, tail, name);
    offset += 30 + name.length + compressed.length;
  }

  const central = Buffer.concat(directory);
  const end = Buffer.alloc(22);
  end.write('PK\x05\x06', 0, 'latin1');
  end.writeUInt16LE(entries.length, 8);
  end.writeUInt16LE(entries.length, 10);
  end.writeUInt32LE(central.length, 12);
  end.writeUInt32LE(offset, 16);

  return Buffer.concat([...files, central, end]);
}

function unpackZip(data: Buffer): ArchiveEntry[] {
  const end = data.lastIndexOf(Buffer.from('PK\x05\x06', 'latin1'));
  if (end === -1) throw new Error('invalid zip archive');

  const entries: ArchiveEntry[] = [];
  let cursor = data.readUInt32LE(end + 16);
  for (let index = data.readUInt16LE(end + 10); index > 0; index--) {
    const method = data.readUInt16LE(cursor + 10);
    const time = data.readUInt16LE(cursor + 12);
    const day = data.readUInt16LE(cursor + 14);
    const size = data.readUInt32LE(cursor + 20);
    const nameLength = data.readUInt16LE(cursor + 28);
    const local = data.readUInt32LE(cursor + 42);
    const name = data.subarray(cursor + 46, cursor + 46 + nameLength).toString();
    const start = local + 30 + data.readUInt16LE(local + 26) + data.readUInt16LE(local + 28);
    const compressed = data.subarray(start, start + size);
    if (method !== 0 && method !== 8) throw new Error('unsupported zip compression method');

    entries.push({
      path: name,
      directory: name.endsWith('/'),
      content: method === 8 ? zlib.inflateRawSync(compressed) : Buffer.from(compressed),
      mode: (data.readUInt32LE(cursor + 38) >>> 16) & 0o777 || (name.endsWith('/') ? 0o755 : 0o644),
      modified: new Date(
        1980 + (day >> 9),
        ((day >> 5) & 15) - 1,
        day & 31,
        time >> 11,
        (time >> 5) & 63,
        (time & 31) * 2,
      ).getTime(),
    });
    cursor += 46 + nameLength + data.readUInt16LE(cursor + 30) + data.readUInt16LE(cursor + 32);
  }

  return entries;
}

/** Node has no xz, bzip2, lz4, lzip or 7z codec. Those archives hold a plain tar, which `unpack` recognises. */
export function pack(format: string, entries: ArchiveEntry[]): Buffer {
  if (format === 'zip') return packZip(entries);
  if (format === 'tar_gz') return zlib.gzipSync(packTar(entries));
  if (format === 'tar_zstd') return zlib.zstdCompressSync(packTar(entries));
  return packTar(entries);
}

/** Detects the format from the content. A compressed single file is returned under `fallbackName`. */
export function unpack(data: Buffer, fallbackName: string): ArchiveEntry[] {
  const magic = data.subarray(0, 4).toString('hex');
  let entries: ArchiveEntry[];

  if (magic.startsWith('504b')) {
    entries = unpackZip(data);
  } else {
    const inflated = magic.startsWith('1f8b')
      ? zlib.gunzipSync(data)
      : magic === '28b52ffd'
        ? zlib.zstdDecompressSync(data)
        : data;

    if (inflated.subarray(257, 262).toString() === 'ustar') entries = unpackTar(inflated);
    else if (inflated !== data) {
      entries = [{ path: fallbackName, directory: false, content: inflated, mode: 0o644, modified: Date.now() }];
    } else throw new Error('unsupported or corrupt archive');
  }

  return entries
    .map((entry) => ({
      ...entry,
      path: entry.path
        .split('/')
        .filter((part) => part && part !== '.')
        .join('/'),
    }))
    .filter(({ path }) => path !== '' && !path.split('/').includes('..'));
}

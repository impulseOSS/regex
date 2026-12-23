import { createHash } from 'node:crypto';
import type { Database } from './db.ts';
import { type ArchiveEntry, unpack } from './archive.ts';
import { CollabSessions } from './collab.ts';
import { type ConsoleContext, type ConsoleProfile, consoleProfile } from './console.ts';
import { HttpError, notFound } from './http.ts';
import { applyPatch } from './patch.ts';
import { ScheduleRunner } from './schedules.ts';
import { clear, dump, load } from './sql.ts';
import { background, GIB, globToRegex, KIB, MIB, now, omit, type Row, SECOND, uuid } from './util.ts';
import {
  copyNode,
  createDirectory,
  createFile,
  fromArchiveEntries,
  type FsNode,
  nodeSize,
  normalize,
  VirtualFs,
  walk,
} from './vfs.ts';

export interface SocketClient {
  id: string;
  user: Row;
  send: (event: string, args?: unknown[]) => void;
}

export type PowerState = 'offline' | 'starting' | 'stopping' | 'running';

export interface TrashEntry {
  uuid: string;
  name: string;
  path: string;
  node: FsNode;
  deleted: string;
}

interface Operation {
  data: Row;
  cancel: () => void;
}

const LOG_LIMIT = 500;
const REVISION_LIMIT = 25;
const TICK = SECOND;

/** Everything the node daemon would do for one server: process, console, files, backups and long operations. */
export class ServerRuntime {
  readonly db: Database;
  readonly server: Row;
  readonly fs: VirtualFs;
  readonly collab: CollabSessions;
  readonly schedules: ScheduleRunner;
  readonly clients = new Set<SocketClient>();

  state: PowerState = 'offline';
  pendingRestart = false;
  logs: string[] = [];
  installLog: string[] = [];
  crashes: Row[] = [];
  trash: TrashEntry[] = [];
  revisions: Row[] = [];
  operations = new Map<string, Operation>();
  uploads = new Map<string, Row>();
  tunnel: Row | null = null;
  tunnelPorts: Row[] = [];
  firewall: Row[] = [];
  /** How far a running transfer got, null when there is none. */
  transferProgress: Row | null = null;

  #startedAt = 0;
  #players: string[] = [];
  #network = { rx_bytes: 0, rx_packets: 0, tx_bytes: 0, tx_packets: 0 };
  #disk = { read_bytes: 0, read_ops: 0, write_bytes: 0, write_ops: 0 };
  /** Raised by every power action, pending work of an older one gives up when it no longer matches. */
  #generation = 0;
  #cancelInstall: (() => void) | null = null;
  #cancelRestore: (() => void) | null = null;
  #cancelTransfer: (() => void) | null = null;
  #backupTasks = new Map<string, () => void>();
  #revisionId = 1000;
  #crashId = 1;

  constructor(db: Database, server: Row) {
    this.db = db;
    this.server = server;
    this.fs = new VirtualFs((kind, id) => {
      if (kind === 'backups') {
        const backup = db.backups.find((entry) => entry.uuid === id && entry.server_uuid === server.uuid);
        return backup?.is_browsable ? (db.backupContents.get(id) ?? null) : null;
      }
      const entry = this.trash.find((item) => item.uuid === id);
      if (!entry) return null;
      const directory = createDirectory(entry.node.modified);
      directory.children.set(entry.name, entry.node);
      return directory;
    });
    this.collab = new CollabSessions(this);
    this.schedules = new ScheduleRunner(this);
  }

  get egg(): Row {
    return this.db.find(this.db.eggs, this.server.egg_uuid, 'egg');
  }

  get uptime(): number {
    return this.state === 'offline' ? 0 : Date.now() - this.#startedAt;
  }

  broadcast(event: string, args: unknown[] = []) {
    for (const client of this.clients) client.send(event, args);
  }

  // console and power

  get #profile(): ConsoleProfile {
    return consoleProfile(this.egg);
  }

  get #context(): ConsoleContext {
    const allocation = this.db.allocations.find((entry) => entry.uuid === this.server.allocation_uuid);
    return { server: this.server, uptime: this.uptime, port: allocation?.port ?? 25565, players: this.#players };
  }

  print(line: string) {
    this.logs.push(line);
    if (this.logs.length > LOG_LIMIT) this.logs.shift();
    this.broadcast('console output', [line]);
    this.schedules.consoleLine(line);
  }

  setPendingRestart() {
    if (this.state === 'offline' || this.pendingRestart) return;
    this.pendingRestart = true;
    this.broadcast('pending restart', ['true']);
  }

  #setState(state: PowerState) {
    if (this.state === state) return;
    this.state = state;
    if (state === 'offline') {
      this.#players = [];
      if (this.pendingRestart) {
        this.pendingRestart = false;
        this.broadcast('pending restart', ['false']);
      }
    }
    this.broadcast('status', [state]);
    this.schedules.fire('server_state', (trigger) => trigger.state === state);
    this.broadcast('stats', [this.stats()]);
  }

  /** Why the server cannot be used right now, or null. */
  get blocked(): string | null {
    if (this.server.suspended) return 'server is suspended';
    if (this.server.transferring) return 'server is transferring';
    if (this.server.status === 'installing') return 'server is installing';
    if (this.server.status === 'restoring_backup') return 'server is restoring a backup';
    return null;
  }

  assertUsable() {
    if (this.blocked) throw new HttpError(409, this.blocked);
  }

  power(action: string) {
    if (action !== 'kill' && action !== 'stop') this.assertUsable();
    if (!['start', 'stop', 'restart', 'kill'].includes(action)) throw new HttpError(400, 'invalid power action');
    if (action === 'start' && this.state !== 'offline') throw new HttpError(409, 'server is already running');
    if (action === 'stop' && this.state === 'offline') throw new HttpError(409, 'server is already offline');

    this.schedules.fire('power_action', (trigger) => trigger.action === action);
    const generation = ++this.#generation;
    if (action === 'kill') this.#setState('offline');
    else if (action === 'start') background(this.#start(generation));
    else background(this.#stop(generation, action === 'restart'));
  }

  /** Prints lines one after another. False when another power action took over. */
  async #script(lines: string[], generation: number, delay: number): Promise<boolean> {
    for (const line of lines) {
      await wait(delay * (0.5 + Math.random()));
      if (generation !== this.#generation) return false;
      this.print(line);
    }
    return true;
  }

  async #start(generation: number) {
    this.#startedAt = Date.now();
    this.#network = { rx_bytes: 0, rx_packets: 0, tx_bytes: 0, tx_packets: 0 };
    this.#disk = { read_bytes: 0, read_ops: 0, write_bytes: 0, write_ops: 0 };
    this.#setState('starting');
    this.broadcast('daemon message', ['Updating process configuration files...']);
    this.broadcast('daemon message', ['Pulling Docker container image, this could take a few minutes to complete...']);
    await this.#pullImage(this.server.image, () => generation !== this.#generation);
    if (generation !== this.#generation) return;
    this.broadcast('daemon message', ['Finished pulling Docker container image']);

    const lines = this.#profile.boot(this.#context);
    if (this.egg.features.includes('eula') && !/^eula=true/m.test(this.#readText('/eula.txt'))) {
      const accepted = await this.#script(lines.slice(0, 4), generation, 120);
      if (!accepted) return;
      if (!this.fs.find('/eula.txt')) this.fs.write('/eula.txt', 'eula=false\n');
      this.print('You need to agree to the EULA in order to run the server. Go to eula.txt for more info.');
      await wait(300);
      if (generation === this.#generation) this.#setState('offline');
      return;
    }

    if (await this.#script(lines, generation, 220)) this.#setState('running');
  }

  async #stop(generation: number, restart: boolean) {
    if (this.state !== 'offline') {
      this.#setState('stopping');
      if (!(await this.#script(this.#profile.shutdown(), generation, 200))) return;
      this.#setState('offline');
      if (restart) await wait(400);
    }
    if (restart && generation === this.#generation) await this.#start(generation);
  }

  #readText(path: string): string {
    const node = this.fs.find(path);
    return node?.type === 'file' ? node.content.toString() : '';
  }

  async #pullImage(image: string, aborted: () => boolean) {
    const id = uuid().slice(0, 12);
    const total = 180 * MIB;
    for (const status of ['pulling', 'extracting']) {
      for (let step = 1; step <= 4; step++) {
        await wait(130);
        if (aborted()) break;
        this.broadcast('image pull progress', [
          id,
          { status, bytes_processed: (total / 4) * step, bytes_total: total, image },
        ]);
      }
    }
    this.broadcast('image pull completed', [id]);
  }

  command(command: string) {
    if (this.state === 'offline') throw new HttpError(409, 'server is offline');
    if (command === 'crash') return this.crash();
    if (command === this.#profile.stopCommand) return this.power('stop');

    const reply = this.#profile.command(command, this.#context) ?? [
      `\u001b[31mUnknown command: ${command}\u001b[0m (mock console, try "help" or "crash")`,
    ];
    for (const line of reply) this.print(line);
  }

  crash() {
    this.#generation++;
    this.print('\u001b[31mjava.lang.IllegalStateException: Ticking world\u001b[0m');
    this.print('\u001b[31m\tat net.minecraft.server.MinecraftServer.tickServer(MinecraftServer.java:1132)\u001b[0m');
    const crash = this.addCrash(1, this.logs.slice(-100).join('\n'));
    this.#setState('offline');
    this.broadcast('daemon message', ['---------- Detected server process in a crashed state! ----------']);
    this.broadcast('daemon message', ['Exit code: 1']);
    this.broadcast('daemon message', ['Out of memory: false']);
    this.db.log({ scope: 'server', target: this.server.uuid }, null, 'server:crash.detected', {
      crash: crash.id,
      exit_code: 1,
      oom_killed: false,
    });
    this.schedules.fire('crash', () => true);
  }

  addCrash(exitCode: number, content: string, timestamp = now()): Row {
    const crash = {
      id: this.#crashId++,
      timestamp,
      exit_code: exitCode,
      oom_killed: exitCode === 137,
      lines: content.split('\n').length,
      bytes: Buffer.byteLength(content),
      truncated: false,
      content,
    };
    this.crashes.unshift(crash);
    return crash;
  }

  /** Puts a seeded server straight into the running state. */
  resume(uptime: number) {
    this.state = 'running';
    this.logs = this.#profile.boot(this.#context);
    this.#startedAt = Date.now() - uptime;
    this.#network = { rx_bytes: 384 * MIB, rx_packets: 912_442, tx_bytes: 1.7 * GIB, tx_packets: 1_604_118 };
    this.#disk = { read_bytes: 812 * MIB, read_ops: 40_112, write_bytes: 2.1 * GIB, write_ops: 118_903 };
  }

  tick() {
    this.schedules.tick();
    if (this.state !== 'offline') {
      const traffic = Math.random() * 48 * KIB;
      this.#network.rx_bytes += Math.round(traffic);
      this.#network.rx_packets += Math.round(traffic / 420);
      this.#network.tx_bytes += Math.round(traffic * 3.1);
      this.#network.tx_packets += Math.round(traffic / 300);
      this.#disk.write_bytes += Math.round(Math.random() * 96 * KIB);
      this.#disk.write_ops += Math.round(Math.random() * 6);
      this.#disk.read_bytes += Math.round(Math.random() * 12 * KIB);
      this.#disk.read_ops += Math.round(Math.random() * 2);
    }
    if (this.clients.size === 0) return;
    if (this.state === 'running' && Math.random() < 0.07) {
      const line = this.#profile.idle(this.#context);
      if (line) this.print(line);
    }
    if (this.state !== 'offline') this.broadcast('stats', [this.stats()]);
  }

  stats(): Row {
    const running = this.state !== 'offline';
    const { limits } = this.server;
    const node = this.db.find(this.db.nodes, this.server.node_uuid, 'node');
    const memoryLimit = (limits.memory || node.memory) * MIB;
    const wave = (period: number) => (Math.sin(Date.now() / period) + 1) / 2;
    const cpuLimit = limits.cpu || 800;

    return {
      memory_bytes: running ? Math.round(memoryLimit * (0.46 + wave(41_000) * 0.12)) : 0,
      memory_limit_bytes: memoryLimit,
      disk_bytes: this.diskUsage(),
      trash_bytes: this.trashSize(),
      state: this.state,
      network: { ...this.#network },
      disk: { ...this.#disk },
      cpu_absolute: running ? Number((cpuLimit * (0.12 + wave(17_000) * 0.2 + Math.random() * 0.05)).toFixed(2)) : 0,
      cpu_limit_absolute: cpuLimit,
      uptime: this.uptime,
    };
  }

  /** The files are tiny, the constant stands in for the worlds and binaries they represent. */
  diskUsage = () => nodeSize(this.fs.root) + this.trashSize() + 842 * MIB;
  trashSize = () => this.trash.reduce((total, { node }) => total + nodeSize(node), 0);

  // files

  writeFile(path: string, content: Buffer | string, user: Row | null): Row {
    const existing = this.fs.find(path);
    const previous = existing?.type === 'file' ? existing.content : null;
    const file = normalize(path);
    if (previous && !this.revisions.some((revision) => revision.path === file)) {
      this.#revision(file, previous, null, true, new Date(existing!.modified).toISOString());
    }

    const node = this.fs.write(path, content);
    const revision = this.#revision(file, node.content, user, false, now());
    this.db.log({ scope: 'server', target: this.server.uuid }, user, 'server:file.write', {
      file,
      revision_id: revision.id,
    });
    this.collab.fileChanged(file);
    return revision;
  }

  #revision(path: string, content: Buffer, user: Row | null, snapshot: boolean, created: string): Row {
    const revision = {
      id: this.#revisionId++,
      path,
      content,
      user_uuid: user?.uuid ?? null,
      size: content.length,
      is_snapshot: snapshot,
      created,
    };
    this.revisions.unshift(revision);
    const same = this.revisions.filter((entry) => entry.path === path);
    for (const old of same.slice(REVISION_LIMIT)) this.revisions.splice(this.revisions.indexOf(old), 1);
    return revision;
  }

  rename(from: string, to: string) {
    const [source, target] = [normalize(from), normalize(to)];
    const node = this.fs.take(source);
    if (!node) throw notFound(`file ${from}`);
    this.fs.put(target, node);
    for (const revision of this.revisions) {
      if (revision.path === source || revision.path.startsWith(`${source}/`)) {
        revision.path = target + revision.path.slice(source.length);
      }
    }
    this.collab.fileChanged(source);
    this.collab.fileChanged(target);
  }

  /** Removes a file, into the trash unless it is disabled or skipped. */
  remove(path: string, permanent: boolean): TrashEntry | null {
    const normalized = normalize(path);
    const node = this.fs.take(normalized);
    if (!node) throw notFound(`file ${path}`);
    this.collab.fileChanged(normalized);
    const { retention } = this.server.trash ?? this.db.settings.server.trash;
    if (permanent || retention === 0) return null;

    const entry = { uuid: uuid(), name: normalized.split('/').pop()!, path: normalized, node, deleted: now() };
    this.trash.unshift(entry);
    return entry;
  }

  extract(file: string, destination: string) {
    const name = file
      .split('/')
      .pop()!
      .replace(/\.(gz|zst|xz|bz2|lz4|lz)$/, '');
    let entries: ArchiveEntry[];
    try {
      entries = unpack(this.fs.read(file), name);
    } catch (error) {
      if (error instanceof HttpError) throw error;
      throw new HttpError(417, 'failed to decompress, the archive is corrupt or in a format the mock cannot read');
    }
    merge(this.fs.mkdir(destination), fromArchiveEntries(entries));
    this.collab.fileChanged(normalize(destination));
  }

  /** Applies a git style patch and returns the changed files. */
  patch(root: string, patch: string, strip: number): string[] {
    const changes = applyPatch(patch, strip, (file) => {
      const node = this.fs.find(normalize(root, file));
      return node?.type === 'file' ? node.content.toString() : null;
    });
    for (const { from, to, content } of changes) {
      if (from !== null && from !== to) this.remove(normalize(root, from), true);
      if (to !== null) this.writeFile(normalize(root, to), content, null);
    }
    return changes.map(({ from, to }) => to ?? from!);
  }

  renderTrash = (entry: TrashEntry): Row => ({
    uuid: entry.uuid,
    name: entry.name,
    path: entry.path,
    directory: entry.node.type === 'directory',
    file: entry.node.type === 'file',
    size: nodeSize(entry.node),
    deleted: entry.deleted,
  });

  /** Runs a cancellable operation that reports progress and applies its change at the end. */
  operation(
    data: Row,
    size: number,
    files: number,
    apply: () => void | Promise<void>,
  ): { id: string; done: Promise<void> } {
    const id = uuid();
    const steps = 8;
    let cancelled = false;
    const progress: Row = {
      ...data,
      start_time: now(),
      bytes_processed: 0,
      bytes_total: size,
      ...(data.type === 'pull' || data.type === 'export_backup' ? {} : { files_processed: 0 }),
    };
    this.operations.set(id, { data: progress, cancel: () => (cancelled = true) });

    const run = async () => {
      // the caller needs the identifier before the first event mentions it
      await wait(30);
      for (let step = 0; step <= steps && !cancelled; step++) {
        progress.bytes_processed = Math.round((size / steps) * step);
        if ('files_processed' in progress) progress.files_processed = Math.round((files / steps) * step);
        this.broadcast('operation progress', [id, { ...progress }]);
        if (step < steps) await wait(140);
      }
      try {
        if (cancelled) {
          this.broadcast('operation aborted', [id]);
          return;
        }
        await apply();
        this.broadcast('operation completed', [id]);
      } catch (error) {
        this.broadcast('operation error', [id, error instanceof Error ? error.message : String(error)]);
        throw error;
      } finally {
        this.operations.delete(id);
      }
    };

    const done = run();
    // callers that do not wait learn about failures through the event
    done.catch(() => undefined);
    return { id, done };
  }

  cancelOperation(id: string) {
    const operation = this.operations.get(id);
    if (!operation) throw notFound('operation');
    operation.cancel();
  }

  broadcastUploads() {
    this.broadcast('file uploads', [Array.from(this.uploads.values(), renderUpload)]);
  }

  // backups

  ignoring(patterns: string[]): (path: string) => boolean {
    const rules = patterns
      .map((line) => line.trim())
      .filter((line) => line && !line.startsWith('#'))
      .map((line) => ({ negated: line.startsWith('!'), regex: globToRegex(line.replace(/^!/, '')) }));
    // like gitignore, the last matching rule decides
    return (path) => rules.findLast(({ regex }) => regex.test(path))?.negated === false;
  }

  #snapshot(patterns: string[]): FsNode {
    const ignored = this.ignoring(patterns);
    const copy = (node: FsNode, prefix: string): FsNode => ({
      ...node,
      children: new Map(
        Array.from(node.children)
          .filter(([name]) => !ignored(prefix + name))
          .map(([name, child]) => [name, copy(child, `${prefix}${name}/`)]),
      ),
    });
    return copy(this.fs.root, '');
  }

  backup(options: Row = {}): { backup: Row; done: Promise<boolean> } {
    this.assertUsable();
    const instance = options.database_instance_uuid
      ? this.db.find(this.db.databaseInstances, options.database_instance_uuid, 'database instance')
      : null;
    const backup: Row = {
      uuid: uuid(),
      server_uuid: this.server.uuid,
      node_uuid: this.server.node_uuid,
      backup_configuration_uuid: this.server.backup_configuration_uuid,
      system_backup_policy_uuid: null,
      backup_group_uuid: options.backup_group_uuid ?? null,
      database_instance_uuid: instance?.uuid ?? null,
      kind: instance ? 'database_instance' : 'server',
      name: options.name || `Backup at ${now().slice(0, 19).replace('T', ' ')}`,
      ignored_files: options.ignored_files ?? [],
      is_successful: false,
      is_locked: false,
      is_browsable: false,
      is_streaming: false,
      is_abortable: true,
      checksum: null,
      bytes: 0,
      files: 0,
      metadata: {},
      deletion_status: null,
      retention_status: null,
      completed: null,
      created: now(),
      ...(options.system_backup_policy_uuid ? { system_backup_policy_uuid: options.system_backup_policy_uuid } : {}),
    };
    this.db.backups.unshift(backup);
    const trigger = instance ? 'database_backup_status' : 'backup_status';
    this.schedules.fire(trigger, ({ status }) => status === 'starting');

    let aborted = false;
    this.#backupTasks.set(backup.uuid, () => (aborted = true));
    const run = async () => {
      await wait(30);
      this.broadcast('backup started', [backup.uuid]);
      const content = instance ? this.#dumpInstance(instance) : this.#snapshot(backup.ignored_files);
      const files = Array.from(walk(content)).filter(([, node]) => node.type === 'file').length;
      const size = nodeSize(content) + (instance ? 12 : 640) * MIB;
      for (let step = 1; step <= 10 && !aborted; step++) {
        await wait(250);
        this.broadcast('backup progress', [
          backup.uuid,
          {
            bytes_processed: Math.round((size / 10) * step),
            bytes_total: size,
            files_processed: Math.round((files / 10) * step),
          },
        ]);
      }
      this.#backupTasks.delete(backup.uuid);
      if (!this.db.backups.includes(backup)) return false;

      this.completeBackup(backup, content, !aborted);
      this.broadcast('backup completed', [
        backup.uuid,
        {
          successful: !aborted,
          checksum_type: 'sha256',
          checksum: backup.checksum?.split(':')[1] ?? '',
          size: backup.bytes,
          files: backup.files,
          browsable: backup.is_browsable,
          streaming: false,
        },
      ]);
      this.schedules.fire(trigger, ({ status }) => status === (aborted ? 'failed' : 'finished'));
      return !aborted;
    };
    return { backup, done: run() };
  }

  completeBackup(backup: Row, content: FsNode, successful = true, completed = now()) {
    const files = Array.from(walk(content)).filter(([, node]) => node.type === 'file').length;
    Object.assign(backup, {
      is_successful: successful,
      is_abortable: false,
      completed,
      ...(successful && {
        is_browsable: true,
        bytes: nodeSize(content) + (backup.kind === 'server' ? 640 : 12) * MIB,
        files,
        checksum: `sha256:${createHash('sha256').update(backup.uuid).digest('hex')}`,
      }),
    });
    if (successful) this.db.backupContents.set(backup.uuid, content);
  }

  #dumpInstance(instance: Row): FsNode {
    const directory = createDirectory();
    for (const database of instance.databases as Row[]) {
      const sql = this.db.sql.get(database.uuid);
      directory.children.set(`${database.name}.sql`, createFile(sql ? dump(sql) : ''));
    }
    return directory;
  }

  abortBackup(backup: Row) {
    const abort = this.#backupTasks.get(backup.uuid);
    if (!abort) throw new HttpError(409, 'backup is not running');
    abort();
  }

  deleteBackup(backup: Row) {
    if (backup.is_locked) throw new HttpError(409, 'backup is locked');
    if (!backup.completed) this.#backupTasks.get(backup.uuid)?.();
    backup.deletion_status = 'deleting';
    void wait(700).then(() => {
      const index = this.db.backups.indexOf(backup);
      if (index !== -1) this.db.backups.splice(index, 1);
      this.db.backupContents.delete(backup.uuid);
      this.broadcast('backup deleted', [backup.uuid, { successful: true }]);
    });
  }

  async restoreBackup(backup: Row, options: Row = {}): Promise<boolean> {
    this.assertUsable();
    const content = this.db.backupContents.get(backup.uuid);
    if (!content || !backup.is_successful) throw new HttpError(409, 'backup has not completed successfully');
    if (backup.kind === 'database_instance') return this.#restoreInstance(backup, content, options);
    if (this.state !== 'offline') this.power('kill');

    this.server.status = 'restoring_backup';
    this.broadcast('backup restore started');
    let aborted = false;
    this.#cancelRestore = () => (aborted = true);
    for (let step = 1; step <= 10 && !aborted; step++) {
      await wait(250);
      this.broadcast('backup restore progress', [
        {
          bytes_processed: Math.round((backup.bytes / 10) * step),
          bytes_total: backup.bytes,
          files_processed: Math.round((backup.files / 10) * step),
        },
      ]);
    }
    this.#cancelRestore = null;

    if (!aborted) {
      if (options.truncate_directory) this.fs.root = copyNode(content);
      else merge(this.fs.root, copyNode(content));
      this.collab.fileChanged('/');
    }
    this.server.status = aborted ? 'backup_restore_failed' : null;
    this.broadcast('backup restore completed', [String(!aborted)]);
    return !aborted;
  }

  cancelRestore(): boolean {
    if (!this.#cancelRestore) return false;
    this.#cancelRestore();
    return true;
  }

  async #restoreInstance(backup: Row, content: FsNode, options: Row): Promise<boolean> {
    const target = options.database_instance_uuid ?? backup.database_instance_uuid;
    const instance = this.db.find(this.db.databaseInstances, target, 'database instance');
    instance.status = 'restoring_backup';
    this.broadcast('database backup restore started', [backup.uuid, instance.uuid]);
    for (let step = 1; step <= 8; step++) {
      await wait(250);
      this.broadcast('database backup restore progress', [
        backup.uuid,
        instance.uuid,
        { bytes_processed: Math.round((backup.bytes / 8) * step), bytes_total: backup.bytes },
      ]);
    }

    try {
      for (const [file, node] of content.children) {
        const name = file.replace(/\.sql$/, '');
        const database =
          (instance.databases as Row[]).find((entry) => entry.name === name) ??
          this.db.runtimeOfInstance(instance).createDatabase(name);
        const sql = this.db.sql.get(database.uuid);
        if (!sql) continue;
        clear(sql);
        load(sql, node.content.toString(), false);
      }
    } finally {
      instance.status = null;
    }
    this.broadcast('database backup restore completed', [backup.uuid, instance.uuid, 'true']);
    return true;
  }

  // installation and transfers

  async install(options: Row = {}) {
    this.assertUsable();
    if (this.state !== 'offline') this.power('kill');
    let aborted = false;
    this.#cancelInstall = () => (aborted = true);
    this.server.status = 'installing';
    this.installLog = [];
    if (options.truncate_directory) {
      this.fs.root = createDirectory();
      this.collab.fileChanged('/');
    }

    await wait(50);
    this.broadcast('install started');
    await this.#pullImage(this.egg.config_script.container, () => aborted);
    const steps = [
      'Starting installation process',
      'apt-get update -qq',
      'Downloading server files',
      '######################## 100.0%',
      'Extracting archive',
      'Writing default configuration',
      'Installation finished',
    ];
    for (const [index, line] of steps.entries()) {
      await wait(450);
      if (aborted) break;
      this.installLog.push(line);
      this.broadcast('install output', [line]);
      this.broadcast('install progress', [{ progress: index + 1, total: steps.length, label: line }]);
    }
    this.#cancelInstall = null;

    if (!aborted) this.db.seedFiles(this);
    this.server.status = aborted ? 'install_failed' : null;
    this.broadcast('install completed', [String(!aborted)]);
    if (!aborted && options.start_on_completion) this.power('start');
  }

  cancelInstall(): boolean {
    if (!this.#cancelInstall) return false;
    this.#cancelInstall();
    return true;
  }

  /** Pretends to move the server, `finish` applies the new node once everything was copied, `abort` undoes the rest. */
  async transfer(finish: () => void, abort: () => void) {
    this.assertUsable();
    if (this.state !== 'offline') this.power('kill');
    this.server.transferring = true;
    this.broadcast('transfer status', ['processing']);
    let aborted = false;
    this.#cancelTransfer = () => (aborted = true);
    const size = this.diskUsage();
    const files = Array.from(walk(this.fs.root)).length;
    for (let step = 1; step <= 12 && !aborted; step++) {
      this.transferProgress = {
        archive_bytes_processed: Math.round((size / 12) * step),
        network_bytes_processed: Math.round((size / 12) * Math.max(0, step - 1)),
        bytes_total: size,
        files_processed: Math.round((files / 12) * step),
      };
      this.broadcast('transfer logs', [`transferred ${Math.round((step / 12) * 100)}%`]);
      this.broadcast('transfer progress', [this.transferProgress]);
      await wait(400);
    }
    this.#cancelTransfer = null;
    this.transferProgress = null;
    if (aborted) abort();
    else finish();
    this.server.transferring = false;
    this.broadcast('transfer status', [aborted ? 'failure' : 'completed']);
  }

  cancelTransfer(): boolean {
    if (!this.#cancelTransfer) return false;
    this.#cancelTransfer();
    return true;
  }

  /** Stops all pending work, used when the server is deleted. */
  dispose() {
    this.#generation++;
    this.#cancelInstall?.();
    this.#cancelRestore?.();
    this.#cancelTransfer?.();
    this.schedules.abortAll();
    for (const { cancel } of this.operations.values()) cancel();
  }
}

/** An upload without the bytes received so far. */
export const renderUpload = (upload: Row): Row => omit(upload, ['chunks']);

/** Lets the process exit instead of keeping it alive for simulated work. */
export const wait = (ms: number) =>
  new Promise<void>((resolve) => {
    setTimeout(resolve, ms).unref();
  });

function merge(target: FsNode, source: FsNode) {
  for (const [name, node] of source.children) {
    const existing = target.children.get(name);
    if (existing?.type === 'directory' && node.type === 'directory') merge(existing, node);
    else target.children.set(name, node);
  }
}

export function startClock(db: Database): () => void {
  const timer = setInterval(() => {
    for (const runtime of [...db.runtimes.values(), ...db.instanceRuntimes.values()]) {
      try {
        runtime.tick();
      } catch (error) {
        console.error('[mock-backend] background tick failed', error);
      }
    }
  }, TICK);
  timer.unref();
  return () => clearInterval(timer);
}

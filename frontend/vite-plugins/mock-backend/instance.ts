import type { Database } from './db.ts';
import type { PowerState, SocketClient } from './runtime.ts';
import { HttpError } from './http.ts';
import { wait } from './runtime.ts';
import { databaseSize, openDatabase } from './sql.ts';
import { background, MIB, now, type Row, sum, uuid } from './util.ts';

const BOOT: Record<string, string[]> = {
  postgres: [
    'LOG:  starting PostgreSQL 17.2 on x86_64-pc-linux-musl',
    'LOG:  listening on IPv4 address "0.0.0.0", port 5432',
    'LOG:  database system was shut down',
    'LOG:  database system is ready to accept connections',
  ],
  mariadb: [
    '[Note] Starting MariaDB 11.8.3-MariaDB-ubu2404 server',
    '[Note] InnoDB: Initializing buffer pool, total size = 128.000MiB',
    "[Note] Server socket created on IP: '0.0.0.0'.",
    '[Note] mariadbd: ready for connections.',
  ],
  redis: [
    '* oO0OoO0OoO0Oo Redis is starting oO0OoO0OoO0Oo',
    '* Running mode=standalone, port=6379.',
    '* Server initialized',
    '* Ready to accept connections tcp',
  ],
};

/** A database container managed by a database agent. Its sockets carry strings only. */
export class InstanceRuntime {
  readonly db: Database;
  readonly instance: Row;
  readonly clients = new Set<SocketClient>();

  state: PowerState = 'offline';
  logs: string[] = [];
  operations = new Map<string, () => void>();

  #startedAt = 0;
  #generation = 0;

  constructor(db: Database, instance: Row) {
    this.db = db;
    this.instance = instance;
  }

  broadcast(event: string, args: string[]) {
    for (const client of this.clients) client.send(event, args);
  }

  createDatabase(name: string, sql = ''): Row {
    if ((this.instance.databases as Row[]).some((database) => database.name === name)) {
      throw new HttpError(409, 'database with name already exists');
    }
    const database = { uuid: uuid(), name, created: now() };
    this.instance.databases.push(database);
    this.db.sql.set(database.uuid, openDatabase(sql));
    return database;
  }

  #print(line: string) {
    this.logs.push(line);
    if (this.logs.length > 300) this.logs.shift();
    this.broadcast('console output', [line]);
  }

  #setState(state: PowerState) {
    this.state = state;
    this.broadcast('status', [state]);
    this.broadcast('stats', [JSON.stringify(this.stats())]);
  }

  resume(uptime: number) {
    this.state = 'running';
    this.#startedAt = Date.now() - uptime;
    this.logs = [...(BOOT[this.instance.type] ?? ['Ready to accept connections'])];
  }

  power(action: string) {
    if (!['start', 'stop', 'restart', 'kill'].includes(action)) throw new HttpError(400, 'invalid power action');
    if (action === 'start' && this.state !== 'offline') throw new HttpError(409, 'database is already running');
    if (action === 'stop' && this.state === 'offline') throw new HttpError(409, 'database is already offline');
    background(this.#transition(action, ++this.#generation));
  }

  async #transition(action: string, generation: number) {
    const current = async (delay: number) => {
      await wait(delay);
      return generation === this.#generation;
    };

    if (action !== 'start' && this.state !== 'offline') {
      if (action !== 'kill') {
        this.#setState('stopping');
        this.#print('received smart shutdown request');
        if (!(await current(900))) return;
      }
      this.#setState('offline');
    }
    if (action !== 'start' && action !== 'restart') return;

    this.#startedAt = Date.now();
    this.#setState('starting');
    for (const line of BOOT[this.instance.type] ?? ['Ready to accept connections']) {
      if (!(await current(350))) return;
      this.#print(line);
    }
    this.#setState('running');
  }

  tick() {
    if (this.clients.size > 0 && this.state !== 'offline') this.broadcast('stats', [JSON.stringify(this.stats())]);
  }

  stats(): Row {
    const running = this.state !== 'offline';
    const { memory, cpu } = this.db.renderInstance(this.instance);
    const limit = (memory || 1024) * MIB;
    const wave = (Math.sin(Date.now() / 23_000) + 1) / 2;
    return {
      memory_bytes: running ? Math.round(limit * (0.22 + wave * 0.08)) : 0,
      memory_limit_bytes: limit,
      disk_bytes: 48 * MIB + sum((this.instance.databases as Row[]).map(({ uuid: id }) => this.sizeOf(id))),
      state: this.state,
      cpu_absolute: running ? Number(((cpu || 100) * (0.02 + wave * 0.06)).toFixed(2)) : 0,
      uptime: running ? Date.now() - this.#startedAt : 0,
    };
  }

  sizeOf(database: string): number {
    const sql = this.db.sql.get(database);
    return sql ? databaseSize(sql) : 0;
  }

  /** Pretends to copy a remote database, there is no network to reach one. */
  remoteImport(database: Row, body: Row): string {
    if (!URL.canParse(body.url)) throw new HttpError(400, 'invalid url');
    const id = uuid();
    let cancelled = false;
    this.operations.set(id, () => (cancelled = true));
    const operation = {
      type: 'remote_import',
      source_host: new URL(body.url).hostname,
      source_db: body.source_db ?? null,
      db: database.name,
      wipe: body.wipe,
      start_time: now(),
      bytes_processed: 0,
    };
    const run = async () => {
      for (let step = 0; step < 10 && !cancelled; step++) {
        operation.bytes_processed = step * 3 * MIB;
        this.broadcast('operation progress', [id, JSON.stringify(operation)]);
        await wait(300);
      }
      this.operations.delete(id);
      this.broadcast(cancelled ? 'operation aborted' : 'operation completed', [id]);
    };
    background(run());
    return id;
  }
}

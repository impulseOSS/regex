import type { DatabaseSync } from 'node:sqlite';
import type { InstanceRuntime } from '../instance.ts';
import { assign } from '../crud.ts';
import { attachment, type Context, HttpError, paginate, type Router } from '../http.ts';
import { InstanceRuntime as Instance } from '../instance.ts';
import { hasServerPermission } from '../permissions.ts';
import * as sql from '../sql.ts';
import { now, pick, type Row, token, uuid } from '../util.ts';
import { serverLog, serverOf } from './server.ts';

const BASE = '/api/client/servers/:server/databases';
const INSTANCES = `${BASE}/instances`;
const INSTANCE_DATABASES = `${INSTANCES}/:instance/databases`;

const password = () => token(18).replace(/\W/g, 'x');

export function deleteInstance(ctx: Context, instance: Row, force: boolean) {
  const { db } = ctx;
  if (instance.is_locked && !force) throw new HttpError(409, 'database instance is locked');
  for (const { uuid: id } of instance.databases) db.sql.delete(id);
  db.instanceRuntimes.delete(instance.uuid);
  db.databaseInstances.splice(db.databaseInstances.indexOf(instance), 1);
}

export function deleteDatabase(ctx: Context, database: Row, force = false) {
  const { db } = ctx;
  if (database.is_locked && !force) throw new HttpError(409, 'database is locked');
  db.sql.delete(database.uuid);
  db.databases.splice(db.databases.indexOf(database), 1);
}

export function createInstance(ctx: Context, server: Row, body: Row): Row {
  const { db } = ctx;
  const template = db.find(db.databaseAgentTemplates, body.template_uuid, 'database agent template');
  const host = db.databaseAgentHosts.find((entry) => entry.types[template.type]?.enabled !== false);
  if (!host) throw new HttpError(417, 'no database agent host available');
  const used = db.databaseInstances.map(({ port }) => port);
  let port = 30_100;
  while (used.includes(port)) port++;

  const instance: Row = {
    uuid: uuid(),
    server_uuid: server.uuid,
    database_agent_host_uuid: host.uuid,
    template_uuid: template.uuid,
    template_version: template.version,
    type: template.type,
    name: body.name,
    image: body.image,
    ...pick(template, ['env', 'memory', 'swap', 'disk', 'io_weight', 'cpu']),
    overrides: {},
    port,
    is_locked: false,
    status: null,
    databases: [],
    users: [],
    created: now(),
  };
  db.databaseInstances.push(instance);
  const runtime = new Instance(db, instance);
  db.instanceRuntimes.set(instance.uuid, runtime);
  runtime.power('start');
  return instance;
}

/** The routes to browse, query and change the tables of one database. */
function explorerRoutes(
  router: Router,
  path: string,
  resolve: (ctx: Context) => { database: DatabaseSync; type: string; event: string; row: Row },
) {
  const change = (route: string, event: string, run: (database: DatabaseSync, body: Row) => number | void) =>
    router.post(`${path}${route}`, (ctx) => {
      const target = resolve(ctx);
      const affected = run(target.database, ctx.body);
      serverLog(ctx, `${target.event}.${event}`, { name: target.row.name, table: ctx.body.table });
      return affected === undefined ? {} : { affected };
    });

  router.get(`${path}/schema`, (ctx) => {
    const { database, type } = resolve(ctx);
    return sql.schema(database, type);
  });
  router.get(`${path}/tables/types`, (ctx) => ({ types: sql.columnTypes(resolve(ctx).type) }));
  router.post(`${path}/rows`, (ctx) => ({ result: sql.browse(resolve(ctx).database, ctx.body) }));
  router.post(`${path}/query`, (ctx) => {
    const { database, event, row } = resolve(ctx);
    const { query, rows, read_only: readOnly } = ctx.body;
    serverLog(ctx, `${event}.query`, { name: row.name, query });
    return { results: sql.query(database, query, rows, readOnly) };
  });

  change('/rows/insert', 'rows-insert', sql.insertRows);
  change('/rows/update', 'rows-update', sql.updateRows);
  change('/rows/delete', 'rows-delete', sql.deleteRows);
  change('/tables', 'table-create', sql.createTable);
  change('/tables/rename', 'table-rename', sql.renameTable);
  change('/tables/delete', 'table-delete', sql.deleteTable);
  change('/tables/columns', 'column-create', sql.createColumn);
  change('/tables/columns/rename', 'column-rename', sql.renameColumn);
  change('/tables/columns/delete', 'column-delete', sql.deleteColumn);
}

export function databaseRoutes(router: Router) {
  const list = (ctx: Context) => {
    const { server } = serverOf(ctx);
    return ctx.db.databases.filter((database) => database.server_uuid === server.uuid);
  };
  const find = (ctx: Context) => ctx.db.find(list(ctx), ctx.params.database, 'database');
  const render =
    ({ db, user }: Context) =>
    (database: Row): Row => {
      const server = db.find(db.servers, database.server_uuid, 'server');
      const readable = hasServerPermission(db, server, user, 'databases.read-password');
      return { ...db.renderDatabase(database), ...(readable ? {} : { password: null }) };
    };
  const hosts = ({ db }: Context, server: Row) => {
    const node = db.find(db.nodes, server.node_uuid, 'node');
    const linked = [
      ...db.linked('node_database_host', node.uuid),
      ...db.linked('location_database_host', node.location_uuid),
    ].map(({ child }) => child);
    return db.databaseHosts.filter((host) => linked.includes(host.uuid));
  };

  router.get(BASE, (ctx) => ({ databases: paginate(ctx, list(ctx), render(ctx)) }));
  router.post(BASE, (ctx) => {
    const { db, body } = ctx;
    const { server } = serverOf(ctx);
    if (list(ctx).length >= server.feature_limits.databases) {
      throw new HttpError(417, 'maximum number of databases reached');
    }
    const host = db.find(hosts(ctx, server), body.database_host_uuid, 'database host');
    const name = `s${server.uuid_short}_${body.name}`;
    if (db.databases.some((entry) => entry.name === name)) throw new HttpError(409, 'database already exists');
    const database = {
      uuid: uuid(),
      server_uuid: server.uuid,
      database_host_uuid: host.uuid,
      name,
      username: `u${server.uuid_short}_${token(6).replace(/\W/g, 'x')}`,
      password: password(),
      is_locked: false,
      created: now(),
    };
    db.databases.push(database);
    db.sql.set(database.uuid, sql.openDatabase());
    serverLog(ctx, 'database.create', { name });
    return { database: render(ctx)(database) };
  });
  router.get(`${BASE}/hosts`, (ctx) => ({
    database_hosts: hosts(ctx, serverOf(ctx).server).map((host) => ({
      ...pick(host, ['uuid', 'name', 'type', 'maintenance_enabled', 'created']),
      ...ctx.db.databaseHostAddress(host),
    })),
  }));
  router.get(`${BASE}/hosts/:host/sizes`, (ctx) => ({
    sizes: Object.fromEntries(
      list(ctx)
        .filter((database) => database.database_host_uuid === ctx.params.host)
        .map(({ uuid: id }) => [id, ctx.db.sql.has(id) ? sql.databaseSize(ctx.db.sql.get(id)!) : 0]),
    ),
  }));
  router.get(`${BASE}/:database`, (ctx) => ({ database: render(ctx)(find(ctx)) }));
  router.patch(`${BASE}/:database`, (ctx) => {
    const database = find(ctx);
    assign(database, { is_locked: ctx.body.locked });
    serverLog(ctx, 'database.update', { name: database.name, locked: ctx.body.locked });
  });
  router.delete(`${BASE}/:database`, (ctx) => {
    const database = find(ctx);
    deleteDatabase(ctx, database);
    serverLog(ctx, 'database.delete', { name: database.name });
  });
  router.post(`${BASE}/:database/rotate-password`, (ctx) => {
    const database = find(ctx);
    database.password = password();
    serverLog(ctx, 'database.rotate-password', { name: database.name });
    return { password: database.password };
  });
  router.post(`${BASE}/:database/recreate`, (ctx) => {
    const database = find(ctx);
    if (database.is_locked) throw new HttpError(409, 'database is locked');
    ctx.db.sql.set(database.uuid, sql.openDatabase());
    serverLog(ctx, 'database.recreate', { name: database.name });
  });
  explorerRoutes(router, `${BASE}/:database/explorer`, (ctx) => {
    const row = find(ctx);
    const { type } = ctx.db.renderDatabase(row);
    return { database: ctx.db.sql.get(row.uuid)!, type, event: 'database', row };
  });

  instanceRoutes(router);
}

function instanceRoutes(router: Router) {
  const list = (ctx: Context) => {
    const { server } = serverOf(ctx);
    return ctx.db.databaseInstances.filter((instance) => instance.server_uuid === server.uuid);
  };
  const find = (ctx: Context) => ctx.db.find(list(ctx), ctx.params.instance, 'database instance');
  const runtimeOf = (ctx: Context): InstanceRuntime => ctx.db.runtimeOfInstance(find(ctx));
  const log = (ctx: Context, event: string, data: Row = {}) =>
    serverLog(ctx, `database-instance.${event}`, { instance: find(ctx).name, ...data });
  const databaseOf = (ctx: Context) => ctx.db.find(find(ctx).databases, ctx.params.database, 'database');
  const running = (ctx: Context) => {
    const runtime = runtimeOf(ctx);
    if (runtime.state !== 'running') throw new HttpError(417, 'database instance is not running');
    return runtime;
  };
  const upload = (raw: Buffer) => {
    if (raw.length === 0) throw new HttpError(400, 'the file is empty');
    if (raw.subarray(0, 8192).includes(0)) throw new HttpError(400, 'only plain SQL dumps can be imported');
    return raw.toString();
  };

  router.get(INSTANCES, (ctx) => ({ instances: paginate(ctx, list(ctx), ctx.db.renderInstance) }));
  router.post(INSTANCES, (ctx) => {
    const { server } = serverOf(ctx);
    if (list(ctx).length >= server.feature_limits.database_instances) {
      throw new HttpError(417, 'maximum number of database instances reached');
    }
    const instance = createInstance(ctx, server, ctx.body);
    serverLog(ctx, 'database-instance.create', { name: instance.name });
    return { instance: ctx.db.renderInstance(instance) };
  });
  router.get(`${INSTANCES}/templates`, ({ db }) => ({
    templates: db.databaseAgentTemplates.map((template) =>
      pick(template, [
        'uuid',
        'version',
        'name',
        'description',
        'type',
        'docker_images',
        'memory',
        'swap',
        'disk',
        'io_weight',
        'cpu',
        'created',
      ]),
    ),
  }));

  const ONE = `${INSTANCES}/:instance`;
  router.get(ONE, (ctx) => ({ instance: ctx.db.renderInstance(find(ctx)) }));
  router.patch(ONE, (ctx) => {
    assign(find(ctx), { name: ctx.body.name, is_locked: ctx.body.locked });
    log(ctx, 'update');
  });
  router.delete(ONE, (ctx) => {
    const instance = find(ctx);
    log(ctx, 'delete');
    deleteInstance(ctx, instance, false);
  });
  router.get(`${ONE}/resources`, (ctx) => ({ resources: runtimeOf(ctx).stats() }));
  router.post(`${ONE}/power`, (ctx) => {
    runtimeOf(ctx).power(ctx.body.action);
    log(ctx, 'power', { action: ctx.body.action });
  });
  router.post(`${ONE}/update`, (ctx) => {
    const instance = find(ctx);
    const template = ctx.db.find(ctx.db.databaseAgentTemplates, instance.template_uuid, 'database agent template');
    Object.assign(instance, pick(template, ['env', 'memory', 'swap', 'disk', 'io_weight', 'cpu']), {
      template_version: template.version,
    });
    runtimeOf(ctx).power('restart');
    log(ctx, 'apply-update');
  });
  router.delete(`${ONE}/operations/:operation`, (ctx) => {
    const cancel = runtimeOf(ctx).operations.get(ctx.params.operation);
    if (!cancel) throw new HttpError(404, 'operation not found');
    cancel();
    log(ctx, 'operation.cancel');
  });
  router.get(`${ONE}/export`, (ctx) => {
    running(ctx);
    const { name, databases } = find(ctx);
    log(ctx, 'export');
    const dumps = (databases as Row[]).map(
      (database) => `-- Database: ${database.name}\n${sql.dump(ctx.db.sql.get(database.uuid)!)}`,
    );
    return attachment(`${name}.sql`, dumps.join('\n'));
  });
  router.post(`${ONE}/import`, (ctx) => {
    const runtime = running(ctx);
    const databases = find(ctx).databases as Row[];
    const wipe = ctx.query.get('wipe') === 'true';
    // the counterpart of the export, a file without markers goes into the first database
    const parts = upload(ctx.raw).split(/^-- Database: (.+)$/m);
    const imports = parts.length > 1 ? [] : [[databases[0]?.name ?? 'imported', parts[0]]];
    for (let index = 1; index < parts.length; index += 2) imports.push([parts[index].trim(), parts[index + 1]]);
    for (const [name, content] of imports) {
      const database = databases.find((entry) => entry.name === name) ?? runtime.createDatabase(name);
      sql.load(ctx.db.sql.get(database.uuid)!, content, wipe);
    }
    log(ctx, 'import');
  });

  // databases

  router.get(INSTANCE_DATABASES, (ctx) => ({ databases: find(ctx).databases }));
  router.post(INSTANCE_DATABASES, (ctx) => {
    const database = running(ctx).createDatabase(ctx.body.name);
    log(ctx, 'database.create', { name: database.name });
    return { database };
  });
  const DATABASE = `${INSTANCE_DATABASES}/:database`;
  router.delete(DATABASE, (ctx) => {
    const instance = find(ctx);
    const database = databaseOf(ctx);
    ctx.db.sql.delete(database.uuid);
    instance.databases.splice(instance.databases.indexOf(database), 1);
    for (const user of instance.users as Row[]) {
      user.databases = user.databases.filter((grant: Row) => grant.database_uuid !== database.uuid);
    }
    log(ctx, 'database.delete', { name: database.name });
  });
  router.get(`${DATABASE}/size`, (ctx) => ({ size: runtimeOf(ctx).sizeOf(databaseOf(ctx).uuid) }));
  router.post(`${DATABASE}/recreate`, (ctx) => {
    const database = databaseOf(ctx);
    ctx.db.sql.set(database.uuid, sql.openDatabase());
    log(ctx, 'database.recreate', { name: database.name });
  });
  router.get(`${DATABASE}/export`, (ctx) => {
    running(ctx);
    const database = databaseOf(ctx);
    log(ctx, 'database.export', { name: database.name });
    return attachment(`${database.name}.sql`, sql.dump(ctx.db.sql.get(database.uuid)!));
  });
  router.post(`${DATABASE}/import`, (ctx) => {
    running(ctx);
    const database = databaseOf(ctx);
    sql.load(ctx.db.sql.get(database.uuid)!, upload(ctx.raw), ctx.query.get('wipe') === 'true');
    log(ctx, 'database.import', { name: database.name });
  });
  router.post(`${DATABASE}/import/remote`, (ctx) => {
    const database = databaseOf(ctx);
    const operation = running(ctx).remoteImport(database, ctx.body);
    log(ctx, 'database.import-remote', { name: database.name });
    return { operation };
  });
  explorerRoutes(router, `${DATABASE}/explorer`, (ctx) => {
    running(ctx);
    const row = databaseOf(ctx);
    return { database: ctx.db.sql.get(row.uuid)!, type: find(ctx).type, event: 'database-instance.database', row };
  });

  // users

  const USERS = `${ONE}/users`;
  const userOf = (ctx: Context) => ctx.db.find(find(ctx).users, ctx.params.user, 'user');
  const grants = (databases: Row[]) =>
    databases.filter(({ permission }) => permission !== 'none').map((grant) => ({ ...grant, created: now() }));

  router.get(USERS, (ctx) => ({ users: find(ctx).users }));
  router.post(USERS, (ctx) => {
    const instance = find(ctx);
    if (instance.users.some((user: Row) => user.username === ctx.body.username)) {
      throw new HttpError(409, 'user with username already exists');
    }
    const user = {
      uuid: uuid(),
      username: ctx.body.username,
      password: password(),
      databases: grants(ctx.body.databases),
    };
    instance.users.push(user);
    log(ctx, 'user.create', { username: user.username });
    return { user };
  });
  router.delete(`${USERS}/:user`, (ctx) => {
    const { users } = find(ctx);
    const user = userOf(ctx);
    users.splice(users.indexOf(user), 1);
    log(ctx, 'user.delete', { username: user.username });
  });
  router.post(`${USERS}/:user/rotate-password`, (ctx) => {
    const user = userOf(ctx);
    user.password = password();
    log(ctx, 'user.rotate-password', { username: user.username });
    return { password: user.password };
  });
  router.put(`${USERS}/:user/databases`, (ctx) => {
    const user = userOf(ctx);
    const kept = (user.databases as Row[]).filter(
      (grant) => !ctx.body.databases.some((entry: Row) => entry.database_uuid === grant.database_uuid),
    );
    user.databases = [...kept, ...grants(ctx.body.databases)];
    log(ctx, 'user.permissions-update', { username: user.username });
    return { databases: user.databases };
  });
}

import type { Database } from '../db.ts';
import { assign } from '../crud.ts';
import { type Context, HttpError, notFound, paginate, type Router, text } from '../http.ts';
import { ServerRuntime } from '../runtime.ts';
import { background, now, omit, pick, type Row, uuid } from '../util.ts';
import { ADMIN, adminLog, backupRoutes, linkRoutes, searchable } from './admin-common.ts';
import { transferServer } from './admin-infrastructure.ts';

const SERVERS = `${ADMIN}/servers`;
const SERVER = `${SERVERS}/:id`;

const serverOf = ({ db, params }: Context) => db.find(db.servers, params.id, 'server');

function createServer(ctx: Context, body: Row): Row {
  const { db } = ctx;
  const node = db.find(db.nodes, body.node_uuid, 'node');
  db.find(db.users, body.owner_uuid, 'user');
  const egg = db.find(db.eggs, body.egg_uuid, 'egg');
  if (body.external_id && db.servers.some((server) => server.external_id === body.external_id)) {
    throw new HttpError(409, 'server with external id already exists');
  }

  const allocations = [body.allocation_uuid, ...body.allocation_uuids].filter(Boolean).map((id: string) => {
    const allocation = db.find(db.allocations, id, 'allocation');
    if (allocation.server_uuid || allocation.node_uuid !== node.uuid) {
      throw new HttpError(409, 'allocation is not available');
    }
    return allocation;
  });

  const id = uuid();
  const { variables, start_on_completion: start, skip_installer: skip, ...rest } = body;
  const server: Row = {
    ...omit(rest, ['allocation_uuids', 'deployment', 'nest_uuid']),
    uuid: id,
    uuid_short: id.slice(0, 8),
    node_uuid: node.uuid,
    team_uuid: null,
    allocation_uuid: body.allocation_uuid ?? null,
    status: null,
    suspended: false,
    transferring: false,
    variables: Object.fromEntries((variables as Row[]).map(({ env_variable, value }) => [env_variable, value])),
    auto_kill: { enabled: false, seconds: 30 },
    auto_start_behavior: 'unless_stopped',
    trash: null,
    created: now(),
  };
  server.feature_limits = { database_instances: 0, ...server.feature_limits };
  for (const allocation of allocations) allocation.server_uuid = id;
  db.servers.push(server);
  const runtime = new ServerRuntime(db, server);
  db.runtimes.set(id, runtime);

  adminLog(ctx, 'server:create', { uuid: id, name: server.name, egg: egg.name });
  if (skip) db.seedFiles(runtime);
  else background(runtime.install({ start_on_completion: start }));
  return server;
}

/** The node with the most memory left in one of the locations. */
function deploymentNode({ db, body }: Context): Row {
  const { location_uuids: locations, allow_overallocation: over } = body.deployment;
  const free = (node: Row) => node.memory - db.allocatedOnNode(node).memory;
  const [node] = db.nodes
    .filter((entry) => locations.includes(entry.location_uuid) && entry.deployment_enabled)
    .filter((entry) => !entry.maintenance_enabled && (over || free(entry) >= body.limits.memory))
    .sort((a, b) => free(b) - free(a));
  if (!node) throw new HttpError(400, 'could not deploy server: no node with enough resources available');
  return node;
}

export function deleteServer(db: Database, server: Row, deleteBackups: boolean) {
  db.runtimes.get(server.uuid)?.dispose();
  db.runtimes.delete(server.uuid);

  const id = server.uuid;
  const mine = (row: Row) => row.server_uuid === id;
  for (const backup of db.backups.filter(mine)) {
    if (deleteBackups) db.backupContents.delete(backup.uuid);
    else Object.assign(backup, { server_uuid: null, backup_group_uuid: null });
  }
  for (const database of db.databases.filter(mine)) db.sql.delete(database.uuid);
  for (const instance of db.databaseInstances.filter(mine)) {
    for (const database of instance.databases) db.sql.delete(database.uuid);
    db.instanceRuntimes.delete(instance.uuid);
  }
  for (const allocation of db.allocations.filter(mine)) Object.assign(allocation, { server_uuid: null, notes: null });

  const others = (row: Row) => !mine(row);
  const schedules = db.schedules.filter(mine).map((schedule) => schedule.uuid);
  db.backups = db.backups.filter(others);
  db.backupGroups = db.backupGroups.filter(others);
  db.databases = db.databases.filter(others);
  db.databaseInstances = db.databaseInstances.filter(others);
  db.schedules = db.schedules.filter(others);
  db.scheduleSteps = db.scheduleSteps.filter((step) => !schedules.includes(step.schedule_uuid));
  db.subusers = db.subusers.filter(others);
  db.tunnelConnections = db.tunnelConnections.filter(({ from, to }) => from !== id && to !== id);
  for (const group of db.serverGroups) group.server_order = group.server_order?.filter((entry: string) => entry !== id);
  db.unlinkAll(id);
  db.servers.splice(db.servers.indexOf(server), 1);
}

export function adminServerRoutes(router: Router) {
  router.get(SERVERS, (ctx) => ({
    servers: paginate(ctx, ctx.db.servers, ctx.db.renderAdminServer, (server) =>
      [server.uuid, server.uuid_short, server.name, server.description, server.external_id].join('\n'),
    ),
  }));
  router.post(SERVERS, (ctx) => ({ server: ctx.db.renderAdminServer(createServer(ctx, ctx.body)) }));
  router.post(`${SERVERS}/deploy`, (ctx) => {
    const { db } = ctx;
    const node = deploymentNode(ctx);
    const free = db.allocations.find((entry) => entry.node_uuid === node.uuid && entry.server_uuid === null);
    const body = { ...ctx.body, node_uuid: node.uuid, allocation_uuid: free?.uuid ?? null, allocation_uuids: [] };
    return { server: db.renderAdminServer(createServer(ctx, body)) };
  });
  router.get(`${SERVERS}/external/:external`, ({ db, params }) => {
    const server = db.servers.find((entry) => entry.external_id === params.external);
    if (!server) throw notFound('server');
    return { server: db.renderAdminServer(server) };
  });
  router.get(`${SERVERS}/databases/:database`, ({ db, params }) => {
    const database = db.databases.find((entry) => entry.name === params.database || entry.uuid === params.database);
    if (!database) throw notFound('database');
    return { database: db.renderAdminDatabase(database) };
  });
  router.get(`${SERVERS}/database-instances/:instance`, ({ db, params }) => ({
    database_instance: db.renderAdminInstance(db.find(db.databaseInstances, params.instance, 'database instance')),
  }));

  router.get(SERVER, (ctx) => ({ server: ctx.db.renderAdminServer(serverOf(ctx)) }));
  router.patch(SERVER, (ctx) => {
    const { db } = ctx;
    const server = serverOf(ctx);
    const runtime = db.runtime(server);
    const { suspended, nest_uuid: _, ...body } = ctx.body;
    if (suspended !== undefined && suspended !== server.suspended) {
      if (suspended && runtime.state !== 'offline') runtime.power('kill');
      server.suspended = suspended;
    }
    if (body.feature_limits) body.feature_limits = { ...server.feature_limits, ...body.feature_limits };
    assign(server, body);
    if (Object.keys(body).length > 0) runtime.setPendingRestart();
    adminLog(ctx, 'server:update', { uuid: server.uuid, name: server.name });
  });
  router.delete(SERVER, (ctx) => {
    const server = serverOf(ctx);
    if (server.transferring && !ctx.body.force) throw new HttpError(409, 'server is transferring');
    deleteServer(ctx.db, server, ctx.body.delete_backups);
    adminLog(ctx, 'server:delete', { uuid: server.uuid, name: server.name });
  });
  router.post(`${SERVER}/clear-state`, (ctx) => {
    serverOf(ctx).status = null;
    adminLog(ctx, 'server:clear-state', { uuid: ctx.params.id });
  });
  router.post(`${SERVER}/transfer`, (ctx) => {
    const server = serverOf(ctx);
    ctx.db.runtime(server).assertUsable();
    transferServer(ctx, server, ctx.body);
    adminLog(ctx, 'server:transfer', { uuid: server.uuid, node_uuid: ctx.body.node_uuid });
  });
  router.post(`${SERVER}/transfer/cancel`, (ctx) => {
    if (!ctx.db.runtime(serverOf(ctx)).cancelTransfer()) throw new HttpError(409, 'server is not transferring');
    adminLog(ctx, 'server:abort-transfer', { uuid: ctx.params.id });
  });

  router.get(`${SERVER}/variables`, (ctx) => ({ variables: ctx.db.serverVariables(serverOf(ctx), true) }));
  router.put(`${SERVER}/variables`, (ctx) => {
    const server = serverOf(ctx);
    for (const { env_variable, value } of ctx.body.variables) server.variables[env_variable] = value;
    ctx.db.runtime(server).setPendingRestart();
    adminLog(ctx, 'server:variables.update', { uuid: server.uuid });
  });

  // logs

  const logs = (lines: string[], ctx: Context) => {
    const count = Number(ctx.query.get('lines')) || 100;
    return text(lines.slice(-count).join('\n'));
  };
  const crashes = (ctx: Context) => ctx.db.runtime(serverOf(ctx)).crashes;
  const crash = (ctx: Context) => {
    const entry = crashes(ctx).find(({ id }) => id === Number(ctx.params.crash));
    if (!entry) throw notFound('crash');
    return entry;
  };
  router.get(`${SERVER}/logs`, (ctx) => logs(ctx.db.runtime(serverOf(ctx)).logs, ctx));
  router.get(`${SERVER}/logs/install`, (ctx) => logs(ctx.db.runtime(serverOf(ctx)).installLog, ctx));
  router.get(`${SERVER}/logs/crashes`, (ctx) => ({ crashes: crashes(ctx).map((entry) => omit(entry, ['content'])) }));
  router.get(`${SERVER}/logs/crashes/:crash`, (ctx) => text(crash(ctx).content));
  router.delete(`${SERVER}/logs/crashes/:crash`, (ctx) => {
    crashes(ctx).splice(crashes(ctx).indexOf(crash(ctx)), 1);
    adminLog(ctx, 'server:crash.delete', { uuid: ctx.params.id });
  });

  relatedRoutes(router);
}

function relatedRoutes(router: Router) {
  const ALLOCATIONS = `${SERVER}/allocations`;
  const allocation = (ctx: Context) =>
    ctx.db.find(ctx.db.allocationsOf(serverOf(ctx)), ctx.params.allocation, 'allocation');

  router.get(ALLOCATIONS, (ctx) => ({
    allocations: paginate(ctx, ctx.db.allocationsOf(serverOf(ctx)), ctx.db.renderAllocation),
  }));
  router.post(ALLOCATIONS, (ctx) => {
    const { db, body } = ctx;
    const server = serverOf(ctx);
    const row = db.find(db.allocations, body.allocation_uuid, 'allocation');
    if (row.server_uuid) throw new HttpError(409, 'allocation is already assigned');
    row.server_uuid = server.uuid;
    db.runtime(server).setPendingRestart();
    adminLog(ctx, 'server:allocation.create', { uuid: server.uuid, ...pick(row, ['ip', 'port']) });
    return { allocation: db.renderAllocation(row) };
  });
  router.post(`${ALLOCATIONS}/reassign`, (ctx) => {
    const { db } = ctx;
    const server = serverOf(ctx);
    const current = db.allocationsOf(server);
    const free = db.allocations.filter((entry) => entry.node_uuid === server.node_uuid && entry.server_uuid === null);
    if (free.length < current.length) throw new HttpError(417, 'not enough free allocations on the node');
    const next = free.slice(0, current.length);
    const primary = current.findIndex((entry) => entry.uuid === server.allocation_uuid);
    for (const row of current) Object.assign(row, { server_uuid: null, notes: null });
    for (const row of next) row.server_uuid = server.uuid;
    server.allocation_uuid = next[Math.max(primary, 0)]?.uuid ?? null;
    adminLog(ctx, 'server:allocation.reassign', { uuid: server.uuid });
  });
  router.patch(`${ALLOCATIONS}/:allocation`, (ctx) => {
    const row = allocation(ctx);
    assign(row, pick(ctx.body, ['notes']));
    if (ctx.body.primary !== undefined) serverOf(ctx).allocation_uuid = ctx.body.primary ? row.uuid : null;
    adminLog(ctx, 'server:allocation.update', { uuid: ctx.params.id, ...pick(row, ['ip', 'port']) });
  });
  router.delete(`${ALLOCATIONS}/:allocation`, (ctx) => {
    const server = serverOf(ctx);
    const row = allocation(ctx);
    if (server.allocation_uuid === row.uuid) server.allocation_uuid = null;
    Object.assign(row, { server_uuid: null, notes: null });
    adminLog(ctx, 'server:allocation.delete', { uuid: server.uuid, ...pick(row, ['ip', 'port']) });
  });

  backupRoutes(router, `${SERVER}/backups`, 'server', (ctx) => {
    const server = serverOf(ctx);
    const only = ctx.query.get('partially_detached') === 'true' || ctx.body.partially_detached === true;
    return ctx.db.backups.filter(
      (backup) => backup.server_uuid === server.uuid && (!only || backup.node_uuid !== server.node_uuid),
    );
  });

  router.get(`${SERVER}/databases`, (ctx) => {
    const databases = ctx.db.databases.filter((entry) => entry.server_uuid === ctx.params.id);
    return { databases: paginate(ctx, databases, ctx.db.renderAdminDatabase) };
  });
  router.get(`${SERVER}/databases/instances`, (ctx) => {
    const instances = ctx.db.databaseInstances.filter((entry) => entry.server_uuid === ctx.params.id);
    return { instances: paginate(ctx, instances, ctx.db.renderAdminInstance) };
  });

  for (const kind of ['mount', 'device'] as const) {
    linkRoutes(router, {
      path: `${SERVER}/${kind}s`,
      kind: `server_${kind}`,
      key: kind,
      event: `server:${kind}`,
      rows: (db) => db[`${kind}s`],
    });
    router.get(`${SERVER}/${kind}s/available`, (ctx) => {
      const { db } = ctx;
      const server = serverOf(ctx);
      const attached = db.linked(`server_${kind}`, server.uuid).map(({ child }) => child);
      const on = (link: `node_${typeof kind}` | `egg_${typeof kind}`, parent: string, id: string) =>
        db.linked(link, parent).some(({ child }) => child === id);
      const available = db[`${kind}s`].filter(
        ({ uuid: id }) =>
          !attached.includes(id) && on(`node_${kind}`, server.node_uuid, id) && on(`egg_${kind}`, server.egg_uuid, id),
      );
      return { [`${kind}s`]: paginate(ctx, available, (row) => ({ [kind]: row, created: null }), searchable) };
    });
  }
}

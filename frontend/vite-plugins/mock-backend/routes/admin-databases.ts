import { assertUnused, assign, crud, secrets } from '../crud.ts';
import {
  AGENT_VERSION,
  cpu,
  hostConfig,
  hostStatistics,
  memory,
  platform,
  updateHostConfig,
  upgrade,
  upgradeStatus,
} from '../host.ts';
import { type Context, HttpError, paginate, type Router } from '../http.ts';
import { databaseSize } from '../sql.ts';
import { MIB, now, pick, token } from '../util.ts';
import { ADMIN, adminLog, backupRoutes } from './admin-common.ts';
import { deleteDatabase, deleteInstance } from './databases.ts';

export function adminDatabaseRoutes(router: Router) {
  databaseHostRoutes(router);
  agentHostRoutes(router);
  agentTemplateRoutes(router);
}

function databaseHostRoutes(router: Router) {
  const path = `${ADMIN}/database-hosts`;
  const on = ({ db, params }: Context) => db.databases.filter((entry) => entry.database_host_uuid === params.id);
  crud(router, {
    path,
    key: 'database_host',
    event: 'database-host',
    rows: (db) => db.databaseHosts,
    prepare: (body, existing) => {
      if (!body.credentials) return body;
      const { type } = body.credentials;
      const previous = existing?.credentials.type === type ? existing!.credentials : null;
      const names = type === 'details' ? ['password'] : ['connection_string'];
      return { ...body, credentials: secrets(body.credentials, previous, names) };
    },
    onDelete: (_, ctx) => {
      const databases = on(ctx);
      if (!ctx.body.force) assertUnused(databases.length, 'database host', 'databases');
      for (const database of databases) deleteDatabase(ctx, database, true);
    },
  });

  router.get(`${path}/counts`, ({ db }) => ({
    database_hosts: Object.fromEntries(
      db.databaseHosts.map(({ uuid: id }) => [
        id,
        { database_host_server_databases: db.databases.filter((entry) => entry.database_host_uuid === id).length },
      ]),
    ),
  }));
  router.get(`${path}/:id/databases`, (ctx) => ({
    databases: paginate(ctx, on(ctx), ctx.db.renderAdminDatabase),
  }));
  router.get(`${path}/:id/databases/sizes`, (ctx) => ({
    databases: on(ctx).map((database) => ({
      ...pick(database, ['uuid', 'name']),
      server: pick(ctx.db.find(ctx.db.servers, database.server_uuid, 'server'), ['uuid', 'name']),
      size: ctx.db.sql.has(database.uuid) ? databaseSize(ctx.db.sql.get(database.uuid)!) : 0,
    })),
  }));
  router.delete(`${path}/:id/databases/:database`, (ctx) => {
    const database = ctx.db.find(on(ctx), ctx.params.database, 'database');
    deleteDatabase(ctx, database, ctx.body.force);
    adminLog(ctx, 'database-host:database.delete', { uuid: ctx.params.id, name: database.name });
  });
  router.get(`${path}/:id/version`, ({ db, params }) => {
    const { type } = db.find(db.databaseHosts, params.id, 'database host');
    const versions: Record<string, string> = { mysql: '11.8.3-MariaDB', postgres: '17.2', mongodb: '8.0.4' };
    return { version: versions[type] };
  });
  router.post(`${path}/:id/test`, ({ db, params }) => {
    db.find(db.databaseHosts, params.id, 'database host');
  });
}

function agentHostRoutes(router: Router) {
  const path = `${ADMIN}/database-agent-hosts`;
  const HOST = `${path}/:id`;
  const hostOf = ({ db, params }: Context) => db.find(db.databaseAgentHosts, params.id, 'database agent host');
  const on = ({ db, params }: Context) =>
    db.databaseInstances.filter((entry) => entry.database_agent_host_uuid === params.id);

  crud(router, {
    path,
    key: 'database_agent_host',
    event: 'database-agent-host',
    rows: (db) => db.databaseAgentHosts,
    render: (row, { db }) => db.renderDatabaseAgentHost(row),
    defaults: () => ({ token: token(48), version: AGENT_VERSION }),
    onDelete: (_, ctx) => {
      const instances = on(ctx);
      if (!ctx.body.force) assertUnused(instances.length, 'database agent host', 'instances');
      for (const instance of instances) deleteInstance(ctx, instance, true);
    },
  });

  router.get(`${path}/capacities`, ({ db }) => ({
    allocated: Object.fromEntries(db.databaseAgentHosts.map((host) => [host.uuid, db.allocatedOnAgentHost(host)])),
  }));
  router.get(`${HOST}/capacity`, (ctx) => {
    const host = hostOf(ctx);
    return {
      limits: pick(host, ['memory', 'disk']),
      allocated: ctx.db.allocatedOnAgentHost(host),
      instances: on(ctx).map((instance) => ({
        ...pick(instance, ['uuid', 'name', 'cpu', 'memory', 'disk']),
        server_uuid: instance.server_uuid,
        server_name: ctx.db.find(ctx.db.servers, instance.server_uuid, 'server').name,
      })),
    };
  });

  router.get(`${HOST}/config`, (ctx) => hostConfig(ctx.db, 'agent', hostOf(ctx)));
  router.patch(`${HOST}/config`, (ctx) => {
    updateHostConfig(ctx.db, 'agent', hostOf(ctx), ctx.body);
    adminLog(ctx, 'database-agent-host:update-config', { uuid: ctx.params.id });
    return { applied: true };
  });
  router.patch(`${path}/config`, (ctx) => {
    const { database_agent_host_uuids: ids, config } = ctx.body;
    const hosts = ctx.db.databaseAgentHosts.filter((host) => ids.includes(host.uuid));
    const ignored = new Set(hosts.flatMap((host) => updateHostConfig(ctx.db, 'agent', host, config)));
    for (const host of hosts) adminLog(ctx, 'database-agent-host:update-config', { uuid: host.uuid });
    return { applied: hosts.length, ignored_paths: Array.from(ignored) };
  });

  router.get(`${HOST}/token`, (ctx) => ({ token: hostOf(ctx).token }));
  router.post(`${HOST}/reset-token`, (ctx) => {
    hostOf(ctx).token = token(48);
    adminLog(ctx, 'database-agent-host:reset-token', { uuid: ctx.params.id });
    return { token: hostOf(ctx).token };
  });
  router.post(`${HOST}/test`, (ctx) => void hostOf(ctx));
  router.get(`${HOST}/upgrade`, (ctx) => upgradeStatus(hostOf(ctx), AGENT_VERSION));
  router.post(`${HOST}/upgrade`, (ctx) => {
    adminLog(ctx, 'database-agent-host:upgrade', { uuid: ctx.params.id, version: ctx.body.version });
    return upgrade(hostOf(ctx), ctx.body.version, AGENT_VERSION);
  });

  router.get(`${HOST}/system/overview`, (ctx) => {
    const host = hostOf(ctx);
    const online = on(ctx).filter((entry) => ctx.db.runtimeOfInstance(entry).state !== 'offline').length;
    return {
      version: host.version,
      container_type: 'official',
      cpu,
      memory: memory(host.memory * MIB),
      instances: { total: on(ctx).length, online, offline: on(ctx).length - online },
      ...platform,
      local_time: now(),
      upgrade: null,
    };
  });
  router.get(`${HOST}/system/stats`, (ctx) => ({ stats: hostStatistics(hostOf(ctx)) }));

  router.get(`${HOST}/instances`, (ctx) => ({ instances: paginate(ctx, on(ctx), ctx.db.renderAdminInstance) }));
  router.patch(`${HOST}/instances/:instance`, (ctx) => {
    const instance = ctx.db.find(on(ctx), ctx.params.instance, 'database instance');
    // null takes a limit back to what the template says
    const entries = Object.entries({ ...instance.overrides, ...ctx.body }).filter(([, value]) => value !== null);
    instance.overrides = Object.fromEntries(entries);
    adminLog(ctx, 'database-agent-host:instance.update', { uuid: ctx.params.id, instance_uuid: instance.uuid });
  });
  router.delete(`${HOST}/instances/:instance`, (ctx) => {
    const instance = ctx.db.find(on(ctx), ctx.params.instance, 'database instance');
    deleteInstance(ctx, instance, ctx.body.force);
    adminLog(ctx, 'database-agent-host:instance.delete', { uuid: ctx.params.id, name: instance.name });
  });

  backupRoutes(router, `${HOST}/backups`, 'database-agent-host', (ctx) => {
    const instances = on(ctx).map((instance) => instance.uuid);
    return ctx.db.backups.filter((backup) => instances.includes(backup.database_instance_uuid));
  });
}

function agentTemplateRoutes(router: Router) {
  const path = `${ADMIN}/database-agent-templates`;
  const using = ({ db, params }: Context) => db.databaseInstances.filter((entry) => entry.template_uuid === params.id);

  crud(router, {
    path,
    key: 'database_agent_template',
    event: 'database-agent-template',
    rows: (db) => db.databaseAgentTemplates,
    defaults: () => ({ version: 1 }),
    onUpdate: (template) => {
      template.version++;
    },
    duplicate: true,
    onDelete: (_, ctx) => assertUnused(using(ctx).length, 'database agent template', 'instances'),
  });
  router.get(`${path}/:id/instances`, (ctx) => ({ instances: paginate(ctx, using(ctx), ctx.db.renderAdminInstance) }));
  router.post(`${path}/:id/instances/update`, (ctx) => {
    const { db, body, params } = ctx;
    const template = db.find(db.databaseAgentTemplates, params.id, 'database agent template');
    const { type, uuids } = body.instances;
    if (type === 'uuids' && !Array.isArray(uuids)) throw new HttpError(400, 'instances are required');
    const instances = using(ctx).filter(
      (instance) =>
        instance.template_version < template.version && (type === 'outdated' || uuids.includes(instance.uuid)),
    );
    for (const instance of instances) {
      assign(instance, pick(template, ['env', 'memory', 'swap', 'disk', 'io_weight', 'cpu']));
      instance.template_version = template.version;
    }
    adminLog(ctx, 'database-agent-template:instance.update', { uuid: params.id, updated: instances.length });
    return { updated: instances.length };
  });
}

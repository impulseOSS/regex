import type { ServerRuntime } from '../runtime.ts';
import { crud, assertUnused, assign, secrets } from '../crud.ts';
import {
  cpu,
  hostConfig,
  hostStatistics,
  memory,
  platform,
  updateHostConfig,
  upgrade,
  upgradeStatus,
  WINGS_VERSION,
} from '../host.ts';
import { type Context, HttpError, paginate, type Router, text } from '../http.ts';
import { ago, background, DAY, GIB, HOUR, MIB, now, pick, type Row, token, uuid } from '../util.ts';
import { ADMIN, adminLog, backupRoutes, detached, linkRoutes, searchable } from './admin-common.ts';
import { accepted, backupQuery, downloadBackup, exportBackup } from './server.ts';

const NODE = `${ADMIN}/nodes/:id`;

const nodeOf = ({ db, params }: Context) => db.find(db.nodes, params.id, 'node');

export const createNodeToken = () => ({ token_id: token(12).replace(/\W/g, 'x'), token: token(48) });

export function infrastructureRoutes(router: Router) {
  locationRoutes(router);
  attachableRoutes(router);
  backupConfigurationRoutes(router);
  nodeRoutes(router);
  allocationRoutes(router);
  nodeBackupRoutes(router);
  nodeServerRoutes(router);
  policyRoutes(router);
}

function locationRoutes(router: Router) {
  crud(router, {
    path: `${ADMIN}/locations`,
    key: 'location',
    event: 'location',
    rows: (db) => db.locations,
    render: (row, { db }) => db.renderLocation(row),
    duplicate: true,
    onDelete: ({ uuid: id }, { db }) =>
      assertUnused(db.nodes.filter((node) => node.location_uuid === id).length, 'location', 'nodes'),
  });
  router.get(`${ADMIN}/locations/counts`, ({ db }) => ({
    locations: Object.fromEntries(
      db.locations.map(({ uuid: id }) => {
        const nodes = db.nodes.filter((node) => node.location_uuid === id).map((node) => node.uuid);
        const servers = db.servers.filter((server) => nodes.includes(server.node_uuid));
        return [id, { location_nodes: nodes.length, location_servers: servers.length }];
      }),
    ),
  }));
  router.get(`${ADMIN}/locations/:id/nodes`, (ctx) => ({
    nodes: paginate(
      ctx,
      ctx.db.nodes.filter((node) => node.location_uuid === ctx.params.id),
      ctx.db.renderNode,
    ),
  }));

  for (const parent of ['location', 'node'] as const) {
    linkRoutes(router, {
      path: `${ADMIN}/${parent}s/:id/database-hosts`,
      kind: `${parent}_database_host`,
      key: 'database_host',
      event: `${parent}:database-host`,
      rows: (db) => db.databaseHosts,
    });
    linkRoutes(router, {
      path: `${ADMIN}/${parent}s/:id/database-agent-hosts`,
      kind: `${parent}_database_agent_host`,
      key: 'database_agent_host',
      event: `${parent}:database-agent-host`,
      rows: (db) => db.databaseAgentHosts,
      render: (db) => db.renderDatabaseAgentHost,
    });
  }
}

function attachableRoutes(router: Router) {
  for (const kind of ['mount', 'device'] as const) {
    const path = `${ADMIN}/${kind}s`;
    crud(router, { path, key: kind, event: kind, rows: (db) => db[`${kind}s`], duplicate: true });

    router.get(`${path}/:id/nodes`, (ctx) => {
      const { db, params } = ctx;
      const entries = db.linkedTo(`node_${kind}`, params.id).map(({ parent, created }) => ({
        node: db.renderNode(db.find(db.nodes, parent, 'node')),
        created,
      }));
      return { [`node_${kind}s`]: paginate(ctx, entries, undefined, searchable) };
    });
    router.get(`${path}/:id/servers`, (ctx) => {
      const { db, params } = ctx;
      const entries = db.linkedTo(`server_${kind}`, params.id).map(({ parent, created }) => ({
        server: db.renderAdminServer(db.find(db.servers, parent, 'server')),
        created,
      }));
      return { [`server_${kind}s`]: paginate(ctx, entries, undefined, searchable) };
    });
    router.get(`${path}/:id/nest-eggs`, (ctx) => {
      const { db, params } = ctx;
      const entries = db.linkedTo(`egg_${kind}`, params.id).map(({ parent, created }) => {
        const egg = db.find(db.eggs, parent, 'egg');
        return { nest: db.find(db.nests, egg.nest_uuid, 'nest'), nest_egg: db.renderEgg(egg), created };
      });
      return { [`nest_egg_${kind}s`]: paginate(ctx, entries, undefined, searchable) };
    });

    linkRoutes(router, {
      path: `${NODE}/${kind}s`,
      kind: `node_${kind}`,
      key: kind,
      event: `node:${kind}`,
      rows: (db) => db[`${kind}s`],
    });
    router.get(`${NODE}/${kind}s/:child/allowed`, () => ({ allowed: true }));
  }
}

const SECRETS: Record<string, string[]> = {
  s3: ['access_key', 'secret_key'],
  pbs: ['token_secret', 'encryption_key', 'encryption_password'],
  kopia: ['password'],
  restic: [],
};

/** Replaces every credential of the backup configurations by the marker that it is set. */
function maskBackupConfigs(configs: Row | null, existing: Row | null | undefined): Row | null {
  if (!configs) return null;
  return Object.fromEntries(
    Object.entries(SECRETS).map(([name, keys]) => {
      if (!configs[name]) return [name, null];
      const config = secrets(configs[name], existing?.[name], keys);
      if (name === 'restic') {
        const kept = Object.entries(config.environment as Row).filter(
          ([key, value]) => value || existing?.restic?.environment[key],
        );
        config.environment = Object.fromEntries(kept.map(([key]) => [key, true]));
      }
      return [name, config];
    }),
  );
}

function backupConfigurationRoutes(router: Router) {
  const path = `${ADMIN}/backup-configurations`;
  crud(router, {
    path,
    key: 'backup_configuration',
    event: 'backup-configuration',
    rows: (db) => db.backupConfigurations,
    defaults: () => ({ backup_configs: null }),
    prepare: (body, existing) =>
      body.backup_configs === undefined
        ? body
        : { ...body, backup_configs: maskBackupConfigs(body.backup_configs, existing?.backup_configs) },
    duplicate: true,
    onDelete: ({ uuid: id }, { db }) => {
      const backups = db.backups.filter((backup) => backup.backup_configuration_uuid === id);
      assertUnused(backups.length, 'backup configuration', 'backups');
      for (const list of [db.locations, db.nodes, db.servers, db.databaseAgentHosts, db.backupPolicies]) {
        for (const row of list) if (row.backup_configuration_uuid === id) row.backup_configuration_uuid = null;
      }
    },
  });

  const backups = (ctx: Context) =>
    ctx.db.backups.filter((backup) => backup.backup_configuration_uuid === ctx.params.id);
  backupRoutes(router, `${path}/:id/backups`, 'backup-configuration', (ctx) => detached(ctx, backups(ctx)));
  router.get(`${path}/:id/stats`, (ctx) => ctx.db.backupStats(backups(ctx)));

  for (const [route, list, key, render] of [
    ['locations', 'locations', 'locations', 'renderLocation'],
    ['nodes', 'nodes', 'nodes', 'renderNode'],
    ['servers', 'servers', 'servers', 'renderAdminServer'],
    ['database-agent-hosts', 'databaseAgentHosts', 'database_agent_hosts', 'renderDatabaseAgentHost'],
  ] as const) {
    router.get(`${path}/:id/${route}`, (ctx) => {
      const rows = ctx.db[list].filter((row) => row.backup_configuration_uuid === ctx.params.id);
      return { [key]: paginate(ctx, rows, ctx.db[render]) };
    });
  }

  const test = () => ({ successful: true, duration_ms: 184, error: null });
  router.post(`${path}/test`, test);
  router.post(`${path}/:id/test`, test);
}

function nodeRoutes(router: Router) {
  crud(router, {
    path: `${ADMIN}/nodes`,
    key: 'node',
    event: 'node',
    rows: (db) => db.nodes,
    render: (row, { db }) => db.renderNode(row),
    // the shown public url is filled in when there is none, saving the form must not store that one
    prepare: (body, _, { origin }) =>
      body.public_url?.startsWith(`${origin}/wings-proxy/`) ? { ...body, public_url: null } : body,
    defaults: () => ({ token: createNodeToken(), tunnel: null, version: WINGS_VERSION }),
    onCreate: (node) => {
      node.token = createNodeToken();
    },
    duplicate: true,
    onDelete: ({ uuid: id }, { db }) => {
      assertUnused(db.servers.filter((server) => server.node_uuid === id).length, 'node', 'servers');
      db.allocations = db.allocations.filter((allocation) => allocation.node_uuid !== id);
      db.backups = db.backups.filter((backup) => backup.node_uuid !== id);
    },
  });

  router.get(`${ADMIN}/nodes/capacities`, ({ db }) => ({
    allocated: Object.fromEntries(db.nodes.map((node) => [node.uuid, db.allocatedOnNode(node)])),
  }));
  router.get(`${NODE}/capacity`, (ctx) => {
    const node = nodeOf(ctx);
    return {
      limits: pick(node, ['memory', 'disk']),
      allocated: ctx.db.allocatedOnNode(node),
      servers: ctx.db.servers
        .filter((server) => server.node_uuid === node.uuid)
        .map((server) => ({
          ...pick(server, ['uuid', 'name', 'suspended']),
          ...pick(server.limits, ['cpu', 'memory', 'memory_overhead', 'disk']),
        })),
    };
  });
  router.get(`${NODE}/bandwidth`, () => ({ enabled: true, ready: true, reason: null }));

  router.get(`${NODE}/token`, (ctx) => nodeOf(ctx).token);
  router.post(`${NODE}/reset-token`, (ctx) => {
    const node = nodeOf(ctx);
    node.token = createNodeToken();
    adminLog(ctx, 'node:reset-token', pick(node, ['uuid', 'name']));
    return node.token;
  });
  router.post(`${NODE}/enrollment`, (ctx) => {
    adminLog(ctx, 'node:create-enrollment', { uuid: nodeOf(ctx).uuid });
    return { code: token(24), expires: new Date(Date.now() + HOUR).toISOString() };
  });
  router.post(`${NODE}/pair`, (ctx) => adminLog(ctx, 'node:pair', { uuid: nodeOf(ctx).uuid }));
  router.post(`${ADMIN}/nodes/probe`, () => ({
    probe: {
      version: WINGS_VERSION,
      container: true,
      architecture: platform.architecture,
      cpu_count: cpu.cpu_count,
      memory_bytes: 64 * GIB,
      disk_bytes: 960 * GIB,
      ips: ['10.0.0.30'],
      api_port: 8080,
      sftp_port: 2022,
      docker: { available: true, version: '28.5.1' },
    },
  }));

  router.get(`${NODE}/config`, (ctx) => hostConfig(ctx.db, 'node', nodeOf(ctx)));
  router.patch(`${NODE}/config`, (ctx) => {
    updateHostConfig(ctx.db, 'node', nodeOf(ctx), ctx.body);
    adminLog(ctx, 'node:update-config', { uuid: ctx.params.id });
    return { applied: true };
  });
  router.patch(`${ADMIN}/nodes/config`, (ctx) => {
    const { node_uuids: ids, config } = ctx.body;
    const nodes = ctx.db.nodes.filter((node) => ids.includes(node.uuid));
    const ignored = new Set(nodes.flatMap((node) => updateHostConfig(ctx.db, 'node', node, config)));
    for (const node of nodes) adminLog(ctx, 'node:update-config', { uuid: node.uuid });
    return { applied: nodes.length, ignored_paths: Array.from(ignored) };
  });

  router.get(`${NODE}/upgrade`, (ctx) => upgradeStatus(nodeOf(ctx), WINGS_VERSION));
  router.post(`${NODE}/upgrade`, (ctx) => {
    adminLog(ctx, 'node:upgrade', { uuid: ctx.params.id, version: ctx.body.version });
    return upgrade(nodeOf(ctx), ctx.body.version, WINGS_VERSION);
  });

  // system

  router.get(`${NODE}/system/ips`, () => ({ ips: ['10.0.0.10', '10.0.0.11', '127.0.0.1', '172.18.0.1'] }));
  router.get(`${NODE}/system/overview`, (ctx) => {
    const node = nodeOf(ctx);
    const runtimes = ctx.db.servers.filter((server) => server.node_uuid === node.uuid).map((s) => ctx.db.runtime(s));
    const online = runtimes.filter(({ state }) => state !== 'offline').length;
    return {
      version: node.version,
      container_type: 'official',
      cpu,
      memory: memory(node.memory * MIB),
      servers: { total: runtimes.length, online, offline: runtimes.length - online },
      ...platform,
      upgrade: null,
    };
  });
  router.get(`${NODE}/system/stats`, (ctx) => ({ stats: hostStatistics(nodeOf(ctx)) }));

  const LOGS = [
    { name: 'wings.log', age: 0 },
    { name: 'wings.log.1', age: DAY },
    { name: 'wings.log.2', age: 2 * DAY },
  ];
  const nodeLog = (ctx: Context) => {
    const file = LOGS.find(({ name }) => name === ctx.params.file);
    if (!file) throw new HttpError(404, 'log file not found');
    const lines = Array.from({ length: 240 }, (_, index) => {
      const time = ago(file.age + (240 - index) * 45_000);
      const messages = [
        'handled http request status=200',
        'server stats sampled',
        'sftp: session opened',
        'heartbeat ok',
      ];
      return `${time}  ${index % 37 === 0 ? 'WARN' : 'INFO'} wings: ${messages[index % messages.length]} node=${nodeOf(ctx).name}`;
    });
    return `${lines.slice(-(Number(ctx.query.get('lines')) || 100)).join('\n')}\n`;
  };
  router.get(`${NODE}/system/logs`, () => ({
    log_files: LOGS.map(({ name, age }) => ({ name, size: 18_944, last_modified: ago(age) })),
  }));
  router.get(`${NODE}/system/logs/:file`, (ctx) => text(nodeLog(ctx)));

  // private network

  const tunnel = (ctx: Context) => {
    const node = nodeOf(ctx);
    if (!node.tunnel) throw new HttpError(404, 'node is not on the private network');
    return node;
  };
  router.get(`${NODE}/tunnel`, (ctx) => {
    const { tunnel: current } = nodeOf(ctx);
    return { tunnel: current, status: { supported: true, connected: !!current, epoch: current ? 7 : null } };
  });
  router.post(`${NODE}/tunnel`, (ctx) => {
    const node = nodeOf(ctx);
    if (node.tunnel) throw new HttpError(409, 'node is already on the private network');
    node.tunnel = { ...pick(ctx.body, ['host', 'port']), cert_sha256: token(32), created: now() };
    adminLog(ctx, 'node:tunnel.create', { uuid: node.uuid });
  });
  router.patch(`${NODE}/tunnel`, (ctx) => {
    const { host, port } = ctx.body;
    assign(tunnel(ctx).tunnel, { host: host ?? undefined, port: port ?? undefined });
    adminLog(ctx, 'node:tunnel.update', { uuid: ctx.params.id });
  });
  router.delete(`${NODE}/tunnel`, (ctx) => {
    tunnel(ctx).tunnel = null;
    adminLog(ctx, 'node:tunnel.delete', { uuid: ctx.params.id });
  });
  router.post(`${NODE}/tunnel/rotate`, (ctx) => {
    tunnel(ctx).tunnel.cert_sha256 = token(32);
    adminLog(ctx, 'node:tunnel.rotate', { uuid: ctx.params.id });
  });
  router.get(`${NODE}/tunnel/metrics`, (ctx) => {
    const node = tunnel(ctx);
    const seconds = Math.floor(Date.now() / 1000) % 1_000_000;
    const peers = ctx.db.nodes.filter((entry) => entry.tunnel && entry !== node);
    return {
      node: {
        uptime_secs: seconds,
        epoch: 7,
        remote_link: 'up',
        frontends: ctx.db.servers.filter((server) => ctx.db.runtimes.get(server.uuid)?.tunnel).length,
        snapshots_applied: 42,
        local_flows_open: 3,
        local_drops: 0,
        frozen_flows: 0,
        peers_connected: peers.length,
      },
      peers: peers.map((peer, index) => ({
        uuid: peer.uuid,
        name: peer.name,
        role: index % 2 === 0 ? 'initiator' : 'acceptor',
        remote_addr: `${peer.tunnel.host}:${peer.tunnel.port}`,
        established_secs: seconds,
        path: { rtt_ms: 12.4, current_mtu: 1420, lost_packets: 3, congestion_events: 1 },
        relay: {
          stream_bytes_in: seconds * 1400,
          stream_bytes_out: seconds * 2200,
          datagram_bytes_in: seconds * 300,
          datagram_bytes_out: seconds * 260,
          streams_open: 2,
          streams_total: 318,
        },
        flows: { open: 2, opened_total: 318, tcp_open: 2 },
        drops: { send_buffer_full: 0, unknown_flow: 0, frag_timeout: 0, frag_limit: 0, oversize: 0, malformed: 0 },
      })),
    };
  });
}

/** Expands `25565` and `25565-25570`. */
const expandPorts = (ports: (string | number)[]): number[] =>
  ports.flatMap((entry) => {
    const [start, end = start] = String(entry).split('-').map(Number);
    if (!(start >= 1 && end <= 65535 && start <= end)) throw new HttpError(400, `invalid port ${entry}`);
    return Array.from({ length: end - start + 1 }, (_, index) => start + index);
  });

function allocationRoutes(router: Router) {
  const path = `${NODE}/allocations`;
  const onNode = (ctx: Context) => ctx.db.allocations.filter((entry) => entry.node_uuid === ctx.params.id);

  const filtered = (rows: Row[], filter: Row) =>
    rows.filter(
      (row) =>
        (!filter.search || `${row.ip}:${row.port} ${row.ip_alias ?? ''}`.includes(filter.search)) &&
        (!filter.ip || row.ip === filter.ip) &&
        (filter.port_from == null || row.port >= Number(filter.port_from)) &&
        (filter.port_to == null || row.port <= Number(filter.port_to)) &&
        (filter.assigned == null || String(filter.assigned) === String(row.server_uuid !== null)),
    );
  const selected = (ctx: Context) => {
    const { selector } = ctx.body;
    if (selector.type === 'uuids') return onNode(ctx).filter(({ uuid: id }) => selector.uuids.includes(id));
    return selector.type === 'filter' ? filtered(onNode(ctx), selector.filter) : onNode(ctx);
  };

  router.get(path, (ctx) => {
    const { search: _, ...filter } = Object.fromEntries(ctx.query);
    const rows = filtered(onNode(ctx), filter).sort((a, b) => a.port - b.port);
    const label = (row: Row) => `${row.ip}:${row.port} ${row.ip_alias ?? ''}`;
    return { allocations: paginate(ctx, rows, ctx.db.renderNodeAllocation, label) };
  });
  router.get(`${path}/available`, (ctx) => {
    const free = onNode(ctx).filter((entry) => entry.server_uuid === null);
    return { allocations: paginate(ctx, free, ctx.db.renderNodeAllocation) };
  });
  router.get(`${path}/ips`, (ctx) => ({ ips: Array.from(new Set(onNode(ctx).map(({ ip }) => ip))) }));
  router.post(path, (ctx) => {
    const { ip, ip_alias, ports } = ctx.body;
    const node = nodeOf(ctx);
    const existing = new Set(
      onNode(ctx)
        .filter((entry) => entry.ip === ip)
        .map(({ port }) => port),
    );
    const created = Array.from(new Set(expandPorts(ports))).filter((port) => !existing.has(port));
    for (const port of created) {
      const row = { uuid: uuid(), node_uuid: node.uuid, server_uuid: null, ip, ip_alias, port, notes: null };
      ctx.db.allocations.push({ ...row, created: now() });
    }
    adminLog(ctx, 'node:allocation.create', { uuid: node.uuid, ip, ip_alias, ports });
    return { created: created.length };
  });
  router.patch(path, (ctx) => {
    const rows = selected(ctx);
    let updated = 0;
    for (const row of rows) {
      const { ip, ip_alias } = ctx.body;
      if (onNode(ctx).some((entry) => entry !== row && entry.ip === ip && entry.port === row.port)) continue;
      assign(row, { ip, ip_alias });
      updated++;
    }
    adminLog(ctx, 'node:allocation.update', { uuid: ctx.params.id, updated });
    return { updated, skipped: rows.length - updated };
  });
  router.delete(path, (ctx) => {
    const { db, body } = ctx;
    const rows = selected(ctx);
    const deleted = rows.filter((row) => row.server_uuid === null || body.force);
    for (const row of deleted) {
      for (const server of db.servers) if (server.allocation_uuid === row.uuid) server.allocation_uuid = null;
      db.allocations.splice(db.allocations.indexOf(row), 1);
    }
    adminLog(ctx, 'node:allocation.delete', { uuid: ctx.params.id, deleted: deleted.length });
    return { deleted: deleted.length, skipped: rows.length - deleted.length };
  });
}

function nodeBackupRoutes(router: Router) {
  const path = `${NODE}/backups`;
  const onNode = (ctx: Context) => ctx.db.backups.filter((backup) => backup.node_uuid === ctx.params.id);
  const find = (ctx: Context) => ctx.db.find(onNode(ctx), ctx.params.backup, 'backup');
  const log = (ctx: Context, action: string) =>
    adminLog(ctx, `node:backup.${action}`, { uuid: ctx.params.id, backup_uuid: ctx.params.backup });
  const target = (ctx: Context): ServerRuntime => {
    const server = ctx.db.find(ctx.db.servers, ctx.body.server_uuid, 'server');
    if (server.node_uuid !== ctx.params.id) {
      throw new HttpError(400, 'server does not belong to the same node as the backup');
    }
    return ctx.db.runtime(server);
  };

  backupRoutes(router, path, 'node', (ctx) => detached(ctx, onNode(ctx)));
  router.delete(`${path}/:backup`, (ctx) => {
    ctx.db.deleteBackup(find(ctx), ctx.body.force);
    log(ctx, 'delete');
    return accepted();
  });
  router.post(`${path}/:backup/detach`, (ctx) => {
    Object.assign(find(ctx), { server_uuid: null, backup_group_uuid: null });
    log(ctx, 'detach');
  });
  router.post(`${path}/:backup/reattach`, (ctx) => {
    find(ctx).server_uuid = target(ctx).server.uuid;
    log(ctx, 'reattach');
  });
  router.post(`${path}/:backup/reassign`, (ctx) => {
    find(ctx).database_instance_uuid = ctx.body.database_instance_uuid;
    log(ctx, 'reassign');
  });
  router.get(`${path}/:backup/download`, (ctx) => {
    log(ctx, 'download');
    return downloadBackup(ctx, find(ctx));
  });
  router.get(`${path}/:backup/query`, (ctx) => backupQuery(find(ctx)));
  router.post(`${path}/:backup/export`, (ctx) => {
    exportBackup(target(ctx), find(ctx), ctx.body);
    log(ctx, 'export');
    return accepted();
  });
  router.post(`${path}/:backup/restore`, (ctx) => {
    const runtime = target(ctx);
    const backup = find(ctx);
    runtime.assertUsable();
    if (!backup.is_successful) throw new HttpError(417, 'backup has not completed successfully');
    background(runtime.restoreBackup(backup, ctx.body));
    log(ctx, 'restore');
    return accepted();
  });
}

/** Moves a server and its allocations, `mode` decides which ports it gets on the new node. */
export function transferServer(ctx: Context, server: Row, body: Row) {
  const { db } = ctx;
  const target = db.find(db.nodes, body.node_uuid, 'node');
  if (target.uuid === server.node_uuid) throw new HttpError(409, 'server is already on this node');
  const free = db.allocations.filter((entry) => entry.node_uuid === target.uuid && entry.server_uuid === null);
  const current = db.allocationsOf(server);
  const mode = body.allocation_mode;

  let next: Row[];
  if (mode === undefined) {
    const ids = [body.allocation_uuid, ...(body.allocation_uuids ?? [])];
    next = ids.flatMap((id) => free.filter((entry) => entry.uuid === id));
  } else if (mode === 'preserve_ports') {
    next = current.flatMap(({ port }) => free.filter((entry) => entry.port === port).slice(0, 1));
  } else {
    next = free.slice(0, mode === 'none' ? 0 : mode === 'random_primary' ? 1 : current.length);
  }
  for (const allocation of next) allocation.server_uuid = server.uuid;

  const finish = () => {
    for (const allocation of current) Object.assign(allocation, { server_uuid: null, notes: null });
    server.node_uuid = target.uuid;
    server.allocation_uuid = (mode === undefined ? body.allocation_uuid : next[0]?.uuid) ?? null;
    for (const backup of db.backups) {
      const moves = mode === undefined ? body.backups?.includes(backup.uuid) : body.transfer_backups;
      if (backup.server_uuid === server.uuid && moves) backup.node_uuid = target.uuid;
    }
  };
  const abort = () => {
    for (const allocation of next) if (allocation.server_uuid === server.uuid) allocation.server_uuid = null;
  };
  background(db.runtime(server).transfer(finish, abort));
}

function nodeServerRoutes(router: Router) {
  const onNode = (ctx: Context) => ctx.db.servers.filter((server) => server.node_uuid === ctx.params.id);
  const selected = (ctx: Context) => {
    const { servers } = ctx.body;
    return onNode(ctx).filter((server) => servers.type === 'all' || servers.uuids.includes(server.uuid));
  };

  router.get(`${NODE}/servers`, (ctx) => ({ servers: paginate(ctx, onNode(ctx), ctx.db.renderAdminServer) }));
  router.get(`${NODE}/servers/resources`, (ctx) => ({
    resources: Object.fromEntries(onNode(ctx).map((server) => [server.uuid, ctx.db.runtime(server).stats()])),
  }));
  router.post(`${NODE}/servers/power`, (ctx) => {
    let affected = 0;
    for (const server of selected(ctx)) {
      try {
        ctx.db.runtime(server).power(ctx.body.action);
        affected++;
      } catch {
        // servers that are already in the requested state are skipped
      }
    }
    adminLog(ctx, 'node:servers.power', { uuid: ctx.params.id, action: ctx.body.action });
    return { affected };
  });
  router.post(`${NODE}/servers/transfer`, (ctx) => {
    const servers = selected(ctx).filter((server) => !ctx.db.runtime(server).blocked);
    for (const server of servers) transferServer(ctx, server, ctx.body);
    adminLog(ctx, 'node:servers.transfer', { uuid: ctx.params.id, node_uuid: ctx.body.node_uuid });
    return { affected: servers.length };
  });
  router.get(`${NODE}/transfers`, (ctx) => ({
    transfers: Object.fromEntries(
      onNode(ctx).flatMap((server) => {
        const { transferProgress } = ctx.db.runtime(server);
        return transferProgress ? [[server.uuid, transferProgress]] : [];
      }),
    ),
  }));
  router.get(`${NODE}/transfers/servers`, (ctx) => {
    const moving = onNode(ctx).filter((server) => server.transferring);
    return { servers: paginate(ctx, moving, ctx.db.renderAdminServer) };
  });
}

function policyRoutes(router: Router) {
  const path = `${ADMIN}/system-backup-policies`;
  const children = [
    ['node', 'nodes', 'renderNode'],
    ['location', 'locations', 'renderLocation'],
    ['server', 'servers', 'renderAdminServer'],
    ['database_agent_host', 'databaseAgentHosts', 'renderDatabaseAgentHost'],
  ] as const;

  crud(router, {
    path,
    key: 'system_backup_policy',
    listKey: 'system_backup_policies',
    event: 'system-backup-policy',
    rows: (db) => db.backupPolicies,
    render: ({ backup_configuration_uuid, ...policy }, { db }) => ({
      ...policy,
      backup_configuration: db.renderBackupConfigurationRef(backup_configuration_uuid),
      total_nodes: db.linked('policy_node', policy.uuid).length,
      total_locations: db.linked('policy_location', policy.uuid).length,
      total_servers: db.linked('policy_server', policy.uuid).length,
      total_database_agent_hosts: db.linked('policy_database_agent_host', policy.uuid).length,
      total_backups: db.backups.filter((backup) => backup.system_backup_policy_uuid === policy.uuid).length,
    }),
    onDelete: ({ uuid: id }, { db, body }) => {
      for (const backup of db.backups.filter((entry) => entry.system_backup_policy_uuid === id)) {
        if (body.delete_backups) db.deleteBackup(backup, true);
        else backup.system_backup_policy_uuid = null;
      }
      db.backupPolicyRuns = db.backupPolicyRuns.filter((run) => run.policy_uuid !== id);
    },
  });

  for (const [key, list, render] of children) {
    linkRoutes(router, {
      path: `${path}/:id/${key.replaceAll('_', '-')}s`,
      kind: `policy_${key}`,
      key,
      event: `system-backup-policy:${key.replaceAll('_', '-')}`,
      rows: (db) => db[list],
      render: (db) => db[render],
    });
  }
  backupRoutes(router, `${path}/:id/backups`, 'system-backup-policy', ({ db, params }) =>
    db.backups.filter((backup) => backup.system_backup_policy_uuid === params.id),
  );

  const runs = ({ db, params }: Context) => db.backupPolicyRuns.filter((run) => run.policy_uuid === params.id);
  const backupOf = ({ db }: Context, target: Row) =>
    db.backups.find((backup) => backup.uuid === target.server_backup_uuid);
  const renderRun = (ctx: Context) => (run: Row) => {
    const targets = run.targets as Row[];
    const dispatched = targets.filter(({ status }) => status === 'dispatched').map((target) => backupOf(ctx, target));
    const count = (matches: (backup: Row | undefined) => unknown) => dispatched.filter(matches).length;
    const failed = targets.filter(({ status }) => status === 'failed').length;
    return {
      ...pick(run, ['uuid', 'manual', 'occurrence', 'cancelled', 'created']),
      completed: count((backup) => backup && !backup.completed) > 0 ? null : (run.completed ?? run.created),
      total_targets: targets.length,
      pending_targets: targets.filter(({ status }) => status === 'pending').length,
      running_targets: count((backup) => backup && !backup.completed),
      // backups that were deleted since then had to succeed before
      successful_targets: count((backup) => !backup || backup.is_successful),
      failed_targets: failed + count((backup) => backup?.completed && !backup.is_successful),
      skipped_targets: targets.filter(({ status }) => status === 'skipped').length,
    };
  };

  router.get(`${path}/latest-runs`, (ctx) => ({
    latest_runs: Object.fromEntries(
      ctx.db.backupPolicies.flatMap((policy) => {
        const run = ctx.db.backupPolicyRuns.find((entry) => entry.policy_uuid === policy.uuid);
        return run ? [[policy.uuid, renderRun(ctx)(run)]] : [];
      }),
    ),
  }));
  router.get(`${path}/:id/runs`, (ctx) => ({ runs: paginate(ctx, runs(ctx), renderRun(ctx)) }));
  router.get(`${path}/:id/runs/:run/targets`, (ctx) => {
    const { db, query } = ctx;
    const run = db.find(runs(ctx), ctx.params.run, 'run');
    const status = query.get('status');
    const targets = (run.targets as Row[])
      .filter((target) => !status || target.status === status)
      .map((target) => {
        const server = db.servers.find((entry) => entry.uuid === target.server_uuid);
        const instance = db.databaseInstances.find((entry) => entry.uuid === target.database_instance_uuid);
        const backup = backupOf(ctx, target);
        return {
          ...pick(target, ['uuid', 'server_backup_uuid', 'status', 'reason', 'updated']),
          server: server ? db.renderServerSummary(server) : null,
          database_instance_uuid: instance?.uuid ?? null,
          database_instance_name: instance?.name ?? null,
          server_backup_successful: backup?.is_successful ?? null,
          server_backup_completed: backup?.completed ?? null,
          not_before: null,
        };
      });
    return { targets: paginate(ctx, targets, undefined, searchable) };
  });
  router.post(`${path}/:id/runs/:run/cancel`, (ctx) => {
    const run = ctx.db.find(runs(ctx), ctx.params.run, 'run');
    for (const target of run.targets as Row[]) {
      const backup = backupOf(ctx, target);
      if (backup && !backup.completed) ctx.db.runtimes.get(backup.server_uuid)?.abortBackup(backup);
    }
    run.cancelled = now();
    adminLog(ctx, 'system-backup-policy:run.cancel', { uuid: ctx.params.id, run_uuid: run.uuid });
  });
  router.post(`${path}/:id/trigger`, (ctx) => {
    const { db } = ctx;
    const policy = db.find(db.backupPolicies, ctx.params.id, 'system backup policy');
    const linked = (kind: Parameters<typeof db.linked>[0]) => db.linked(kind, policy.uuid).map(({ child }) => child);
    const nodes = db.nodes.filter(
      (node) => linked('policy_node').includes(node.uuid) || linked('policy_location').includes(node.location_uuid),
    );
    const servers = db.servers.filter(
      (server) => linked('policy_server').includes(server.uuid) || nodes.some((node) => node.uuid === server.node_uuid),
    );
    const instances =
      policy.kind === 'database_instance'
        ? db.databaseInstances.filter(
            (instance) =>
              linked('policy_database_agent_host').includes(instance.database_agent_host_uuid) ||
              servers.some((server) => server.uuid === instance.server_uuid),
          )
        : null;

    const start = (server: Row, instance: Row | null): Row => {
      const target = {
        uuid: uuid(),
        server_uuid: server.uuid,
        database_instance_uuid: instance?.uuid ?? null,
        server_backup_uuid: null as string | null,
        status: 'dispatched',
        reason: null as string | null,
        updated: now(),
      };
      try {
        const { backup } = db.runtime(server).backup({
          name: policy.name,
          system_backup_policy_uuid: policy.uuid,
          database_instance_uuid: instance?.uuid,
        });
        target.server_backup_uuid = backup.uuid;
      } catch {
        Object.assign(target, { status: 'skipped', reason: 'server_busy' });
      }
      return target;
    };
    const targets = instances
      ? instances.map((instance) => start(db.find(db.servers, instance.server_uuid, 'server'), instance))
      : servers.map((server) => start(server, null));
    const run = { uuid: uuid(), policy_uuid: policy.uuid, manual: true, occurrence: now(), targets };
    db.backupPolicyRuns.unshift({ ...run, cancelled: null, completed: null, created: now() });
    adminLog(ctx, 'system-backup-policy:trigger', pick(policy, ['uuid', 'name']));
  });
}

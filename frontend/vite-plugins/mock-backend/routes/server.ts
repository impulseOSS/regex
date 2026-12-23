import type { ServerRuntime } from '../runtime.ts';
import { pack } from '../archive.ts';
import { cronMatches } from '../cron.ts';
import { assign } from '../crud.ts';
import { offerArchive } from '../downloads.ts';
import { type Context, HttpError, notFound, paginate, Reply, type Router, text } from '../http.ts';
import { assertServerPermission, POWER_PERMISSIONS } from '../permissions.ts';
import { background, clone, DAY, HOUR, now, omit, pick, type Row, SECOND, token, uuid } from '../util.ts';
import { copyNode, normalize, toArchiveEntries } from '../vfs.ts';
import { announcements } from './public.ts';

const SERVERS = '/api/client/servers';
const BASE = `${SERVERS}/:server`;

export const accepted = (body: Row = {}) =>
  new Reply(JSON.stringify(body), { 'Content-Type': 'application/json' }, 202);

/** The runtime of the addressed server, if the user is allowed to see it. Accepts the short id like the panel does. */
export function serverOf({ db, params, user }: Context): ServerRuntime {
  const server = db.servers.find((entry) => entry.uuid === params.server || entry.uuid_short === params.server);
  if (!server || db.access(server, user) === null) throw notFound('server');
  return db.runtime(server);
}

export const serverLog = (ctx: Context, event: string, data: Row = {}) =>
  ctx.db.log({ scope: 'server', target: serverOf(ctx).server.uuid }, ctx.user, `server:${event}`, data);

/** Synthetic but stable usage, so the same range always draws the same graph. */
export function usageHistory(limits: { memory: number; cpu: number }, query: URLSearchParams): Row {
  const start = new Date(query.get('start') ?? Date.now() - DAY).getTime();
  const end = new Date(query.get('end') ?? Date.now()).getTime();
  const points = Math.min(500, Math.max(2, Number(query.get('points')) || 60));
  const resolution = Math.max(10, Math.ceil((end - start) / points / SECOND));
  const wave = (time: number, period: number) => (Math.sin(time / period) + 1) / 2;

  const values = [];
  for (let time = start; time < end; time += resolution * SECOND) {
    if (time > Date.now()) break;
    const cpu = limits.cpu * (0.12 + wave(time, 2.7 * HOUR) * 0.24 + wave(time, 0.21 * HOUR) * 0.08);
    const memory = limits.memory * (0.44 + wave(time, 5.3 * HOUR) * 0.16);
    const traffic = resolution * (24_000 + wave(time, 1.9 * HOUR) * 90_000);
    // a nightly restart
    const offline = new Date(time).getUTCHours() === 4 && new Date(time).getUTCMinutes() < 10;
    values.push({
      start: new Date(time).toISOString(),
      states: {
        offline: offline ? resolution : 0,
        starting: 0,
        stopping: 0,
        running: offline ? 0 : resolution,
      },
      sampled_seconds: resolution,
      cpu_average: offline ? 0 : Number(cpu.toFixed(2)),
      cpu_max: offline ? 0 : Number((cpu * 1.35).toFixed(2)),
      memory_average_bytes: offline ? 0 : Math.round(memory),
      memory_max_bytes: offline ? 0 : Math.round(memory * 1.08),
      disk_bytes: 842 * 1024 * 1024,
      network_rx_bytes: offline ? 0 : Math.round(traffic),
      network_tx_bytes: offline ? 0 : Math.round(traffic * 2.6),
      disk_read_bytes: offline ? 0 : Math.round(traffic * 0.4),
      disk_write_bytes: offline ? 0 : Math.round(traffic * 0.9),
    });
  }
  return {
    resolution,
    points: values,
    limits: [
      { since: new Date(start).toISOString(), memory_limit_bytes: Math.round(limits.memory), cpu_limit: limits.cpu },
    ],
  };
}

export function serverRoutes(router: Router) {
  router.get(SERVERS, (ctx) => {
    const { db, user, query } = ctx;
    const other = query.get('other') === 'true' && user.admin;
    const own = (server: Row) =>
      server.owner_uuid === user.uuid ||
      db.subusers.some((entry) => entry.server_uuid === server.uuid && entry.user_uuid === user.uuid) ||
      db.teamMembers.some(
        (entry) =>
          server.team_uuid && entry.accepted && entry.team_uuid === server.team_uuid && entry.user_uuid === user.uuid,
      ) ||
      db.teams.some((team) => team.uuid === server.team_uuid && team.owner_uuid === user.uuid);
    const servers = db.servers.filter((server) => own(server) !== other);
    return { servers: paginate(ctx, servers, (server) => db.renderServer(server, user)) };
  });
  router.get(`${SERVERS}/nodes/:node/resources`, ({ db, user, params }) => ({
    resources: Object.fromEntries(
      db.servers
        .filter((server) => server.node_uuid === params.node && db.access(server, user))
        .map((server) => [server.uuid, db.runtime(server).stats()]),
    ),
  }));
  router.get(`${SERVERS}/eggs`, (ctx) => {
    const { db, user } = ctx;
    const used = new Set(db.servers.filter((server) => db.access(server, user)).map((server) => server.egg_uuid));
    return {
      nest_eggs: paginate(
        ctx,
        db.eggs.filter((egg) => used.has(egg.uuid)),
        db.renderServerEgg,
      ),
    };
  });
  router.get(`${SERVERS}/eggs/:egg/command-snippets`, ({ db, user, params }) => {
    const egg = db.find(db.eggs, params.egg, 'egg');
    const matches = (matcher: Row): boolean => {
      switch (matcher.type) {
        case 'and':
          return matcher.matchers.every(matches);
        case 'or':
          return matcher.matchers.some(matches);
        case 'not':
          return !matches(matcher.matcher);
        case 'eggs':
          return matcher.eggs.includes(egg.uuid);
        case 'nests':
          return matcher.nests.includes(egg.nest_uuid);
        default:
          return true;
      }
    };
    return {
      command_snippets: db.commandSnippets
        .filter((snippet) => snippet.user_uuid === user.uuid && matches(snippet.matcher))
        .map((snippet) => omit(snippet, ['user_uuid'])),
    };
  });

  router.get(BASE, (ctx) => ({ server: ctx.db.renderServer(serverOf(ctx).server, ctx.user) }));
  router.get(`${BASE}/activity`, (ctx) => {
    const { db, query } = ctx;
    const user = query.get('user');
    const entries = db.activity('server', serverOf(ctx).server.uuid).filter((e) => !user || e.user_uuid === user);
    return { activities: paginate(ctx, entries, db.renderActivity) };
  });
  router.get(`${BASE}/announcements`, (ctx) => ({ announcements: announcements(ctx.db, serverOf(ctx).server) }));
  router.get(`${BASE}/websocket`, (ctx) => {
    const { server } = serverOf(ctx);
    return {
      token: token(),
      url: `${ctx.origin.replace(/^http/, 'ws')}/wings-proxy/${server.node_uuid}/api/servers/${server.uuid}/ws`,
    };
  });
  router.get(`${BASE}/resources`, (ctx) => ({ resources: serverOf(ctx).stats() }));
  router.get(`${BASE}/resources/history`, (ctx) => {
    const { memory_limit_bytes: memory, cpu_limit_absolute: cpu } = serverOf(ctx).stats();
    return { history: usageHistory({ memory, cpu }, ctx.query) };
  });
  router.post(`${BASE}/power`, (ctx) => {
    const runtime = serverOf(ctx);
    const permission = POWER_PERMISSIONS[ctx.body.action];
    if (!permission) throw new HttpError(400, 'invalid power action');
    assertServerPermission(ctx.db, runtime.server, ctx.user, permission);
    runtime.power(ctx.body.action);
    serverLog(ctx, 'power.action', { action: ctx.body.action });
  });
  router.post(`${BASE}/command`, (ctx) => {
    serverOf(ctx).command(ctx.body.command);
    serverLog(ctx, 'console.command', { command: ctx.body.command });
  });

  router.get(`${BASE}/logs/crashes`, (ctx) => ({
    crashes: serverOf(ctx).crashes.map((crash) => omit(crash, ['content'])),
  }));
  const crash = (ctx: Context) => {
    const entry = serverOf(ctx).crashes.find(({ id }) => id === Number(ctx.params.id));
    if (!entry) throw notFound('crash');
    return entry;
  };
  router.get(`${BASE}/logs/crashes/:id`, (ctx) => text(crash(ctx).content));
  router.delete(`${BASE}/logs/crashes/:id`, (ctx) => {
    const { crashes } = serverOf(ctx);
    crashes.splice(crashes.indexOf(crash(ctx)), 1);
  });

  settingsRoutes(router);
  networkRoutes(router);
  attachmentRoutes(router);
  subuserRoutes(router);
  backupRoutes(router);
  scheduleRoutes(router);
}

function settingsRoutes(router: Router) {
  router.post(`${BASE}/settings/rename`, (ctx) => {
    assign(serverOf(ctx).server, pick(ctx.body, ['name', 'description']));
    serverLog(ctx, 'settings.rename', ctx.body);
  });
  router.put(`${BASE}/settings/auto-kill`, (ctx) => {
    serverOf(ctx).server.auto_kill = ctx.body;
    serverLog(ctx, 'settings.auto-kill', ctx.body);
  });
  router.put(`${BASE}/settings/auto-start`, (ctx) => {
    serverOf(ctx).server.auto_start_behavior = ctx.body.behavior;
    serverLog(ctx, 'settings.auto-start', ctx.body);
  });
  router.get(`${BASE}/settings/timezone`, () => ({ default_timezone: 'UTC' }));
  router.put(`${BASE}/settings/timezone`, (ctx) => {
    const runtime = serverOf(ctx);
    runtime.server.timezone = ctx.body.timezone;
    runtime.setPendingRestart();
    serverLog(ctx, 'settings.timezone', ctx.body);
  });
  router.put(`${BASE}/settings/trash`, (ctx) => {
    serverOf(ctx).server.trash = ctx.body.custom;
    serverLog(ctx, 'settings.trash', ctx.body);
  });
  router.post(`${BASE}/settings/install`, (ctx) => {
    const runtime = serverOf(ctx);
    runtime.assertUsable();
    serverLog(ctx, 'settings.install', ctx.body);
    background(runtime.install(ctx.body));
  });
  router.post(`${BASE}/settings/install/cancel`, (ctx) => {
    const runtime = serverOf(ctx);
    // a failed installation is only acknowledged, there is nothing left to stop
    if (runtime.server.status === 'install_failed') {
      runtime.server.status = null;
      return {};
    }
    if (!runtime.cancelInstall()) throw new HttpError(409, 'server is not installing');
    serverLog(ctx, 'settings.abort-install');
    return accepted();
  });

  router.get(`${BASE}/startup/variables`, (ctx) => ({ variables: ctx.db.serverVariables(serverOf(ctx).server) }));
  router.put(`${BASE}/startup/variables`, (ctx) => {
    const runtime = serverOf(ctx);
    const known = ctx.db.serverVariables(runtime.server);
    for (const { env_variable: name, value } of ctx.body.variables) {
      if (!known.some((variable) => variable.env_variable === name && variable.is_editable)) {
        throw new HttpError(400, `variable ${name} is not editable`);
      }
      runtime.server.variables[name] = value;
    }
    runtime.setPendingRestart();
    serverLog(ctx, 'startup.variables', ctx.body);
  });
  router.put(`${BASE}/startup/command`, (ctx) => {
    const runtime = serverOf(ctx);
    runtime.server.startup = ctx.body.command;
    runtime.setPendingRestart();
    serverLog(ctx, 'startup.command', ctx.body);
  });
  router.put(`${BASE}/startup/docker-image`, (ctx) => {
    const runtime = serverOf(ctx);
    if (!Object.values(runtime.egg.docker_images).includes(ctx.body.image)) {
      throw new HttpError(400, 'image is not allowed for this egg');
    }
    runtime.server.image = ctx.body.image;
    runtime.setPendingRestart();
    serverLog(ctx, 'startup.docker-image', ctx.body);
  });
}

/** Takes a free allocation of the node or creates the next free port of the range. */
export function assignFreeAllocation(ctx: Context, server: Row, range: number[]): Row {
  const { db } = ctx;
  const onNode = db.allocations.filter((entry) => entry.node_uuid === server.node_uuid);
  const inRange = ({ port }: Row) => port >= range[0] && port <= range[1];
  let allocation = onNode.find((entry) => entry.server_uuid === null && inRange(entry));
  if (!allocation) {
    const ip = onNode.find((entry) => entry.server_uuid === server.uuid)?.ip ?? onNode[0]?.ip ?? '10.0.0.10';
    let port = range[0];
    while (onNode.some((entry) => entry.port === port && entry.ip === ip)) port++;
    if (port > range[1]) throw new HttpError(417, 'no allocations available');
    allocation = { uuid: uuid(), node_uuid: server.node_uuid, ip, ip_alias: null, port, notes: null, created: now() };
    db.allocations.push(allocation);
  }
  Object.assign(allocation, { server_uuid: server.uuid, notes: null });
  server.allocation_uuid ??= allocation.uuid;
  return allocation;
}

/** `10.13.x.y` addresses, derived from the server so that they never change. */
const tunnelAddress = (server: Row) =>
  `10.13.${Number.parseInt(server.uuid.slice(0, 2), 16)}.${Number.parseInt(server.uuid.slice(2, 4), 16)}`;

function networkRoutes(router: Router) {
  const ALLOCATIONS = `${BASE}/allocations`;
  const allocationsOf = (ctx: Context) => {
    const { server } = serverOf(ctx);
    return ctx.db.allocations.filter((entry) => entry.server_uuid === server.uuid);
  };

  router.get(ALLOCATIONS, (ctx) => {
    const { server } = serverOf(ctx);
    const sorted = allocationsOf(ctx).sort(
      (a, b) => Number(b.uuid === server.allocation_uuid) - Number(a.uuid === server.allocation_uuid),
    );
    return { allocations: paginate(ctx, sorted, ctx.db.renderAllocation) };
  });
  router.post(ALLOCATIONS, (ctx) => {
    const { db } = ctx;
    const { server } = serverOf(ctx);
    const configuration = db.eggConfiguration(server);
    if (!configuration.allocation_self_assign_enabled) {
      throw new HttpError(417, 'self-assigning allocations is not enabled');
    }
    if (allocationsOf(ctx).length >= server.feature_limits.allocations) {
      throw new HttpError(417, 'maximum number of allocations reached');
    }
    const allocation = assignFreeAllocation(ctx, server, configuration.self_assign_range);
    serverLog(ctx, 'allocation.create', pick(allocation, ['ip', 'ip_alias', 'port']));
    return { allocation: db.renderAllocation(allocation) };
  });
  router.patch(`${ALLOCATIONS}/:id`, (ctx) => {
    const runtime = serverOf(ctx);
    const allocation = ctx.db.find(allocationsOf(ctx), ctx.params.id, 'allocation');
    assign(allocation, pick(ctx.body, ['notes']));
    if (ctx.body.primary !== undefined) {
      runtime.server.allocation_uuid = ctx.body.primary ? allocation.uuid : null;
      runtime.setPendingRestart();
    }
    serverLog(ctx, 'allocation.update', { ...pick(allocation, ['ip', 'port']), ...ctx.body });
  });
  router.delete(`${ALLOCATIONS}/:id`, (ctx) => {
    const { server } = serverOf(ctx);
    const allocation = ctx.db.find(allocationsOf(ctx), ctx.params.id, 'allocation');
    if (allocation.uuid === server.allocation_uuid) throw new HttpError(417, 'cannot delete primary allocation');
    Object.assign(allocation, { server_uuid: null, notes: null });
    serverLog(ctx, 'allocation.delete', pick(allocation, ['ip', 'port']));
  });

  const ports = (ctx: Context) => allocationsOf(ctx).map(({ port }) => port);
  router.get(`${BASE}/firewall`, (ctx) => ({
    rules: serverOf(ctx).firewall,
    allocation_ports: ports(ctx),
    supported: true,
  }));
  router.put(`${BASE}/firewall`, (ctx) => {
    serverOf(ctx).firewall = ctx.body.rules;
    serverLog(ctx, 'firewall.update', ctx.body);
  });

  // private network

  const TUNNEL = `${BASE}/tunnel`;
  const joined = (ctx: Context) => {
    const runtime = serverOf(ctx);
    if (!runtime.tunnel) throw new HttpError(404, 'this server is not on the private network');
    return runtime;
  };
  const peers = (ctx: Context, incoming: boolean): Row[] => {
    const { db } = ctx;
    const { server } = serverOf(ctx);
    return db.tunnelConnections
      .filter((entry) => entry[incoming ? 'to' : 'from'] === server.uuid)
      .flatMap((entry) => {
        const peer = db.servers.find(({ uuid: id }) => id === entry[incoming ? 'from' : 'to']);
        const runtime = peer && db.runtimes.get(peer.uuid);
        if (!runtime?.tunnel) return [];
        return [
          {
            server_uuid: peer!.uuid,
            server_name: peer!.name,
            name: runtime.tunnel.name,
            alias: peer!.uuid_short,
            address: tunnelAddress(peer!),
            ports: runtime.tunnelPorts,
            created: entry.created,
          },
        ];
      });
  };

  router.get(TUNNEL, (ctx) => {
    const { server, tunnel, tunnelPorts } = serverOf(ctx);
    const node = ctx.db.find(ctx.db.nodes, server.node_uuid, 'node');
    return {
      supported: !!node.tunnel,
      tunnel: tunnel && { ...tunnel, alias: server.uuid_short, address: tunnelAddress(server) },
      ports: tunnelPorts,
      allocation_ports: ports(ctx),
      outgoing: peers(ctx, false),
      incoming: peers(ctx, true),
    };
  });
  router.post(TUNNEL, (ctx) => {
    const runtime = serverOf(ctx);
    const { server } = runtime;
    if (!ctx.db.find(ctx.db.nodes, server.node_uuid, 'node').tunnel) {
      throw new HttpError(417, "this server's node is not on the private network");
    }
    if (runtime.tunnel) throw new HttpError(409, 'this server is already on the private network');
    const suggested = server.name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 58);
    runtime.tunnel = { name: ctx.body.name || suggested || 'server', created: now() };
    serverLog(ctx, 'tunnel.create', { name: runtime.tunnel.name });
    return { tunnel: { ...runtime.tunnel, alias: server.uuid_short, address: tunnelAddress(server) } };
  });
  router.patch(TUNNEL, (ctx) => {
    joined(ctx).tunnel!.name = ctx.body.name;
    serverLog(ctx, 'tunnel.update', ctx.body);
  });
  router.delete(TUNNEL, (ctx) => {
    const runtime = joined(ctx);
    const id = runtime.server.uuid;
    runtime.tunnel = null;
    runtime.tunnelPorts = [];
    ctx.db.tunnelConnections = ctx.db.tunnelConnections.filter(({ from, to }) => from !== id && to !== id);
    serverLog(ctx, 'tunnel.delete');
  });
  router.put(`${TUNNEL}/ports`, (ctx) => {
    const runtime = joined(ctx);
    runtime.tunnelPorts = (ctx.body.ports as Row[]).map((port) => ({
      created: runtime.tunnelPorts.find((entry) => entry.port === port.port)?.created ?? now(),
      ...port,
    }));
    serverLog(ctx, 'tunnel.ports.update', ctx.body);
  });
  router.get(`${TUNNEL}/connections/available`, (ctx) => {
    const { db, user, query } = ctx;
    const { server } = joined(ctx);
    const other = query.get('other') === 'true' && user.admin;
    const available = db.servers.filter(
      (entry) =>
        entry.uuid !== server.uuid &&
        db.access(entry, user) !== null &&
        (entry.owner_uuid === user.uuid) !== other &&
        db.runtimes.get(entry.uuid)?.tunnel &&
        !db.tunnelConnections.some(({ from, to }) => from === server.uuid && to === entry.uuid),
    );
    return { servers: paginate(ctx, available, (entry) => db.renderServer(entry, user)) };
  });
  router.post(`${TUNNEL}/connections`, (ctx) => {
    const { db } = ctx;
    const { server } = joined(ctx);
    const target = db.find(db.servers, ctx.body.server, 'server');
    if (db.tunnelConnections.some(({ from, to }) => from === server.uuid && to === target.uuid)) {
      throw new HttpError(409, 'servers are already connected');
    }
    db.tunnelConnections.push({ from: server.uuid, to: target.uuid, created: now() });
    serverLog(ctx, 'tunnel.connections.create', { server: target.uuid });
  });
  router.delete(`${TUNNEL}/connections/:connection`, (ctx) => {
    const { db, params, query } = ctx;
    const { server } = joined(ctx);
    const [from, to] =
      query.get('incoming') === 'true' ? [params.connection, server.uuid] : [server.uuid, params.connection];
    const index = db.tunnelConnections.findIndex((entry) => entry.from === from && entry.to === to);
    if (index === -1) throw notFound('connection');
    db.tunnelConnections.splice(index, 1);
    serverLog(ctx, 'tunnel.connections.delete', { server: params.connection });
  });
}

function attachmentRoutes(router: Router) {
  /** Mounts and devices that both the node and the egg allow, plus what is already attached. */
  for (const kind of ['mount', 'device'] as const) {
    const path = `${BASE}/${kind}s`;
    router.get(path, (ctx) => {
      const { db } = ctx;
      const { server } = serverOf(ctx);
      const attached = db.linked(`server_${kind}`, server.uuid);
      const available = db[`${kind}s`].filter(
        (row) =>
          attached.some(({ child }) => child === row.uuid) ||
          (row.user_mountable !== false &&
            row.user_attachable !== false &&
            db.linked(`node_${kind}`, server.node_uuid).some(({ child }) => child === row.uuid) &&
            db.linked(`egg_${kind}`, server.egg_uuid).some(({ child }) => child === row.uuid)),
      );
      const keys = ['uuid', 'name', 'description', 'target', kind === 'mount' ? 'read_only' : 'permissions'];
      return {
        [`${kind}s`]: paginate(ctx, available, (row) => ({
          ...pick(row, keys),
          created: attached.find(({ child }) => child === row.uuid)?.created ?? null,
        })),
      };
    });
    router.post(path, (ctx) => {
      const runtime = serverOf(ctx);
      const row = ctx.db.find(ctx.db[`${kind}s`], ctx.body[`${kind}_uuid`], kind);
      ctx.db.link(`server_${kind}`, runtime.server.uuid, row.uuid);
      runtime.setPendingRestart();
      serverLog(ctx, `${kind}.attach`, pick(row, ['uuid', 'name']));
    });
    router.delete(`${path}/:id`, (ctx) => {
      const runtime = serverOf(ctx);
      ctx.db.unlink(`server_${kind}`, runtime.server.uuid, ctx.params.id);
      runtime.setPendingRestart();
      serverLog(ctx, `${kind}.detach`, { uuid: ctx.params.id });
    });
  }
}

function subuserRoutes(router: Router) {
  const PATH = `${BASE}/subusers`;
  const render =
    ({ db }: Context) =>
    (subuser: Row) => ({
      ...omit(subuser, ['user_uuid', 'server_uuid']),
      user: db.renderUser(db.find(db.users, subuser.user_uuid, 'user')),
    });
  const list = (ctx: Context) => {
    const { server } = serverOf(ctx);
    return ctx.db.subusers.filter((entry) => entry.server_uuid === server.uuid);
  };
  const find = (ctx: Context) => {
    const subuser = list(ctx).find((entry) => entry.user_uuid === ctx.params.user);
    if (!subuser) throw notFound('subuser');
    return subuser;
  };

  router.get(PATH, (ctx) => ({
    subusers: paginate(ctx, list(ctx), render(ctx), (entry) => JSON.stringify(render(ctx)(entry))),
  }));
  router.get(`${PATH}/team`, (ctx) => {
    const { db } = ctx;
    const { server } = serverOf(ctx);
    const members = db.teamMembers.filter((entry) => server.team_uuid && entry.team_uuid === server.team_uuid);
    return { members: paginate(ctx, members, db.renderMember) };
  });
  router.post(PATH, (ctx) => {
    const { db, body } = ctx;
    const { server } = serverOf(ctx);
    const email = String(body.email).toLowerCase();
    // inviting an unknown address creates the account, like the panel does
    const user =
      db.users.find((entry) => entry.email.toLowerCase() === email) ??
      db.createUser({ email, username: `${email.split('@')[0].replace(/\W/g, '_')}_${token(3).replace(/\W/g, 'x')}` });
    if (user.uuid === server.owner_uuid) throw new HttpError(409, 'the owner cannot be a subuser');
    if (list(ctx).some((entry) => entry.user_uuid === user.uuid)) {
      throw new HttpError(409, 'subuser with email already exists');
    }
    const subuser = {
      server_uuid: server.uuid,
      user_uuid: user.uuid,
      permissions: body.permissions,
      ignored_files: body.ignored_files,
      created: now(),
    };
    db.subusers.push(subuser);
    serverLog(ctx, 'subuser.create', { username: user.username, permissions: body.permissions });
    return { subuser: render(ctx)(subuser) };
  });
  router.patch(`${PATH}/:user`, (ctx) => {
    assign(find(ctx), pick(ctx.body, ['permissions', 'ignored_files']));
    serverLog(ctx, 'subuser.update', ctx.body);
  });
  router.delete(`${PATH}/:user`, (ctx) => {
    ctx.db.subusers.splice(ctx.db.subusers.indexOf(find(ctx)), 1);
    serverLog(ctx, 'subuser.delete', { user_uuid: ctx.params.user });
  });
}

/** Offers the content of a backup, which is kept as files and packed on demand. */
export function downloadBackup(ctx: Context, backup: Row): { url: string } {
  const content = ctx.db.backupContents.get(backup.uuid);
  if (!content || !backup.is_successful) throw new HttpError(417, 'backup has not completed successfully');
  const format = ctx.query.get('archive_format') ?? 'tar_gz';
  return offerArchive(ctx, backup.node_uuid, `backup-${backup.uuid}`, format, () => toArchiveEntries('', content));
}

export function exportBackup(runtime: ServerRuntime, backup: Row, body: Row): string {
  const content = runtime.db.backupContents.get(backup.uuid);
  if (!content || !backup.is_successful) throw new HttpError(417, 'backup has not completed successfully');
  const path = normalize(body.path);
  runtime.fs.assertWritable(path);
  const data = { type: 'export_backup', backup: backup.uuid, destination_path: path };
  return runtime.operation(data, backup.bytes, backup.files, () => {
    runtime.fs.write(path, pack(body.archive_format, toArchiveEntries('', copyNode(content))));
  }).id;
}

export const backupQuery = (backup: Row) => ({
  archive_format: backup.is_successful ? 'tar_gz' : null,
  size: backup.is_successful ? backup.bytes : null,
});

function backupRoutes(router: Router) {
  const PATH = `${BASE}/backups`;
  const all = (ctx: Context) => {
    const { server } = serverOf(ctx);
    return ctx.db.backups.filter((backup) => backup.server_uuid === server.uuid);
  };
  const own = (ctx: Context) => all(ctx).filter((backup) => !backup.system_backup_policy_uuid);
  const find = (ctx: Context) => ctx.db.find(all(ctx), ctx.params.id, 'backup');
  const prefix = (backup: Row) => (backup.kind === 'server' ? 'backup' : 'database-backup');
  const describe = (backup: Row) => pick(backup, ['uuid', 'name']);

  router.get(PATH, (ctx) => {
    const { query } = ctx;
    const filter = (key: string, value: unknown) => !query.get(key) || query.get(key) === value;
    const backups = own(ctx)
      .filter((backup) => query.get('ungrouped') !== 'true' || backup.backup_group_uuid === null)
      .filter((backup) => filter('kind', backup.kind))
      .filter((backup) => filter('database_instance_uuid', backup.database_instance_uuid))
      .filter((backup) => filter('database_type', ctx.db.renderBackup(backup).database_type));
    return { backups: paginate(ctx, backups, ctx.db.renderBackup) };
  });
  router.post(PATH, (ctx) => {
    const runtime = serverOf(ctx);
    const count = own(ctx).filter((backup) => backup.kind === 'server').length;
    if (!ctx.body.database_instance_uuid && count >= runtime.server.feature_limits.backups) {
      throw new HttpError(417, 'maximum number of backups reached');
    }
    const { backup } = runtime.backup(ctx.body);
    serverLog(ctx, `${prefix(backup)}.create`, describe(backup));
    return { backup: ctx.db.renderBackup(backup) };
  });

  const selected = (ctx: Context) => {
    const { uuids } = ctx.body.selector;
    return own(ctx).filter((backup) => uuids.includes(backup.uuid));
  };
  router.patch(PATH, (ctx) => {
    const backups = selected(ctx);
    for (const backup of backups) {
      if (ctx.body.backup_group_uuid !== undefined) backup.backup_group_uuid = ctx.body.backup_group_uuid;
      if (ctx.body.locked !== undefined) backup.is_locked = ctx.body.locked;
      serverLog(ctx, `${prefix(backup)}.update`, describe(backup));
    }
    return { updated: backups.length, skipped: ctx.body.selector.uuids.length - backups.length };
  });
  router.delete(PATH, (ctx) => {
    const runtime = serverOf(ctx);
    const backups = selected(ctx).filter((backup) => !backup.is_locked);
    for (const backup of backups) {
      runtime.deleteBackup(backup);
      serverLog(ctx, `${prefix(backup)}.delete`, describe(backup));
    }
    return { queued: backups.length, skipped: ctx.body.selector.uuids.length - backups.length };
  });

  router.get(`${PATH}/system`, (ctx) => ({
    backups: paginate(
      ctx,
      all(ctx).filter((backup) => backup.system_backup_policy_uuid),
      ctx.db.renderBackup,
    ),
  }));
  router.get(`${PATH}/usage`, (ctx) => {
    const count = (kind: string) => own(ctx).filter((backup) => backup.kind === kind).length;
    return { usage: { server: count('server'), database_instance: count('database_instance') } };
  });
  router.delete(`${PATH}/restore`, (ctx) => {
    if (!serverOf(ctx).cancelRestore()) throw new HttpError(409, 'server is not restoring a backup');
    serverLog(ctx, 'backup.abort-restore');
    return accepted();
  });
  router.post(`${PATH}/unlock`, (ctx) => {
    const { server } = serverOf(ctx);
    if (server.status !== 'backup_restore_failed') throw new HttpError(409, 'server has not failed a restore');
    server.status = null;
    serverLog(ctx, 'backup.unlock-restore');
  });

  router.get(`${PATH}/:id`, (ctx) => ({ backup: ctx.db.renderBackup(find(ctx)) }));
  router.patch(`${PATH}/:id`, (ctx) => {
    const backup = find(ctx);
    const { name, locked, backup_group_uuid: group } = ctx.body;
    assign(backup, { name, is_locked: locked, backup_group_uuid: group });
    serverLog(ctx, `${prefix(backup)}.update`, describe(backup));
  });
  router.delete(`${PATH}/:id`, (ctx) => {
    const backup = find(ctx);
    serverOf(ctx).deleteBackup(backup);
    serverLog(ctx, `${prefix(backup)}.delete`, describe(backup));
    return accepted();
  });
  router.post(`${PATH}/:id/abort`, (ctx) => {
    const backup = find(ctx);
    serverOf(ctx).abortBackup(backup);
    serverLog(ctx, `${prefix(backup)}.abort`, describe(backup));
    return accepted();
  });
  router.get(`${PATH}/:id/download`, (ctx) => downloadBackup(ctx, find(ctx)));
  router.get(`${PATH}/:id/query`, (ctx) => backupQuery(find(ctx)));
  router.post(`${PATH}/:id/export`, (ctx) => {
    const backup = find(ctx);
    const identifier = exportBackup(serverOf(ctx), backup, ctx.body);
    serverLog(ctx, `${prefix(backup)}.export`, { ...describe(backup), path: ctx.body.path });
    return accepted({ identifier });
  });
  router.post(`${PATH}/:id/restore`, (ctx) => {
    const backup = find(ctx);
    const runtime = serverOf(ctx);
    runtime.assertUsable();
    if (!backup.is_successful) throw new HttpError(417, 'backup has not completed successfully');
    serverLog(ctx, `${prefix(backup)}.restore`, describe(backup));
    background(runtime.restoreBackup(backup, ctx.body));
    return accepted();
  });

  // groups

  const GROUPS = `${PATH}/groups`;
  const groups = (ctx: Context) => {
    const { server } = serverOf(ctx);
    return ctx.db.backupGroups.filter((group) => group.server_uuid === server.uuid).sort((a, b) => a.order - b.order);
  };
  const members = (ctx: Context, group: Row) => own(ctx).filter((backup) => backup.backup_group_uuid === group.uuid);
  const renderGroup = (ctx: Context) => (group: Row) => {
    const backups = members(ctx, group);
    const usable = backups.filter((backup) => backup.is_successful);
    return {
      ...omit(group, ['server_uuid']),
      total_backups: backups.length,
      usable_backups: usable.length,
      usable_unlocked_backups: usable.filter((backup) => !backup.is_locked).length,
    };
  };

  router.get(GROUPS, (ctx) => ({ backup_groups: groups(ctx).map(renderGroup(ctx)) }));
  router.post(GROUPS, (ctx) => {
    const group = {
      ...ctx.body,
      uuid: uuid(),
      server_uuid: serverOf(ctx).server.uuid,
      order: groups(ctx).length + 1,
      created: now(),
    };
    ctx.db.backupGroups.push(group);
    serverLog(ctx, 'backup-group.create', { name: ctx.body.name });
    return { backup_group: renderGroup(ctx)(group) };
  });
  router.put(`${GROUPS}/order`, (ctx) => {
    const order = ctx.body.backup_group_order as string[];
    for (const group of groups(ctx)) group.order = order.indexOf(group.uuid) + 1 || group.order + order.length;
    serverLog(ctx, 'backup-group.update-order', { backup_group_order: order });
  });
  router.get(`${GROUPS}/:id`, (ctx) => {
    const group = ctx.db.find(groups(ctx), ctx.params.id, 'backup group');
    return { backups: paginate(ctx, members(ctx, group), ctx.db.renderBackup) };
  });
  router.patch(`${GROUPS}/:id`, (ctx) => {
    assign(ctx.db.find(groups(ctx), ctx.params.id, 'backup group'), ctx.body);
    serverLog(ctx, 'backup-group.update', { name: ctx.body.name });
  });
  router.delete(`${GROUPS}/:id`, (ctx) => {
    const group = ctx.db.find(groups(ctx), ctx.params.id, 'backup group');
    for (const backup of members(ctx, group)) {
      backup.backup_group_uuid = null;
      if (ctx.body.lock_backups) backup.is_locked = true;
    }
    ctx.db.backupGroups.splice(ctx.db.backupGroups.indexOf(group), 1);
    serverLog(ctx, 'backup-group.delete', { name: group.name });
  });
}

function scheduleRoutes(router: Router) {
  const PATH = `${BASE}/schedules`;
  const list = (ctx: Context) => {
    const { server } = serverOf(ctx);
    return ctx.db.schedules.filter((schedule) => schedule.server_uuid === server.uuid);
  };
  const find = (ctx: Context) => ctx.db.find(list(ctx), ctx.params.id, 'schedule');
  const render = (schedule: Row) => omit(schedule, ['server_uuid']);
  const steps = (ctx: Context) => {
    const schedule = find(ctx);
    return ctx.db.scheduleSteps
      .filter((step) => step.schedule_uuid === schedule.uuid)
      .sort((a, b) => a.order - b.order);
  };
  const renderStep = (step: Row) => omit(step, ['schedule_uuid']);

  const create = (ctx: Context, body: Row, newSteps: Row[] = []) => {
    const { server } = serverOf(ctx);
    if (list(ctx).length >= server.feature_limits.schedules) {
      throw new HttpError(417, 'maximum number of schedules reached');
    }
    if (list(ctx).some((entry) => entry.name === body.name)) {
      throw new HttpError(409, 'schedule with name already exists');
    }
    for (const trigger of body.triggers as Row[])
      if (trigger.type === 'cron') cronMatches(trigger.schedule, new Date());
    const schedule = {
      ...pick(body, ['name', 'enabled', 'triggers', 'condition']),
      uuid: uuid(),
      server_uuid: server.uuid,
      last_run: null,
      last_failure: null,
      created: now(),
    };
    ctx.db.schedules.push(schedule);
    ctx.db.scheduleSteps.push(
      ...newSteps.map((step, index) => ({
        uuid: uuid(),
        schedule_uuid: schedule.uuid,
        action: clone(step.action),
        order: step.order ?? index + 1,
        error: null,
        created: now(),
      })),
    );
    return { schedule: render(schedule) };
  };

  router.get(PATH, (ctx) => ({ schedules: paginate(ctx, list(ctx), render) }));
  router.post(PATH, (ctx) => {
    const result = create(ctx, ctx.body);
    serverLog(ctx, 'schedule.create', pick(result.schedule, ['uuid', 'name']));
    return result;
  });
  router.post(`${PATH}/import`, (ctx) => {
    const { body } = ctx;
    if (typeof body.name !== 'string' || !Array.isArray(body.triggers) || !Array.isArray(body.steps)) {
      throw new HttpError(400, 'invalid schedule file');
    }
    const result = create(ctx, { enabled: false, condition: { type: 'none' }, ...body }, body.steps);
    serverLog(ctx, 'schedule.import', pick(result.schedule, ['uuid', 'name']));
    return result;
  });
  router.get(`${PATH}/:id`, (ctx) => ({ schedule: render(find(ctx)) }));
  router.patch(`${PATH}/:id`, (ctx) => {
    const schedule = find(ctx);
    assign(schedule, pick(ctx.body, ['name', 'enabled', 'triggers', 'condition']));
    serverLog(ctx, 'schedule.update', pick(schedule, ['uuid', 'name']));
  });
  router.delete(`${PATH}/:id`, (ctx) => {
    const { db } = ctx;
    const { schedules: runner } = serverOf(ctx);
    const schedule = find(ctx);
    if (runner.runs.has(schedule.uuid)) runner.abort(schedule);
    db.schedules.splice(db.schedules.indexOf(schedule), 1);
    db.scheduleSteps = db.scheduleSteps.filter((step) => step.schedule_uuid !== schedule.uuid);
    serverLog(ctx, 'schedule.delete', pick(schedule, ['uuid', 'name']));
  });
  router.post(`${PATH}/:id/duplicate`, (ctx) => {
    const result = create(ctx, { ...clone(find(ctx)), name: ctx.body.name }, steps(ctx));
    serverLog(ctx, 'schedule.duplicate', pick(result.schedule, ['uuid', 'name']));
    return result;
  });
  router.get(`${PATH}/:id/export`, (ctx) => ({
    ...pick(find(ctx), ['uuid', 'name', 'enabled', 'triggers', 'condition']),
    steps: steps(ctx).map((step) => pick(step, ['action', 'order'])),
  }));
  router.get(`${PATH}/:id/status`, (ctx) => ({ status: serverOf(ctx).schedules.status(find(ctx)) }));
  router.post(`${PATH}/:id/abort`, (ctx) => {
    serverOf(ctx).schedules.abort(find(ctx));
    serverLog(ctx, 'schedule.abort', { uuid: ctx.params.id });
  });
  router.post(`${PATH}/:id/trigger`, (ctx) => {
    const { schedules: runner } = serverOf(ctx);
    const schedule = find(ctx);
    if (runner.runs.has(schedule.uuid)) throw new HttpError(409, 'schedule is already running');
    runner.start(schedule, ctx.body.skip_condition);
    serverLog(ctx, 'schedule.trigger', pick(schedule, ['uuid', 'name']));
  });

  const STEPS = `${PATH}/:id/steps`;
  const findStep = (ctx: Context) => ctx.db.find(steps(ctx), ctx.params.step, 'schedule step');
  const addStep = (ctx: Context, action: Row, order: number) => {
    const existing = steps(ctx);
    if (existing.length >= ctx.db.settings.server.max_schedule_step_count) {
      throw new HttpError(417, 'maximum number of schedule steps reached');
    }
    const step = { uuid: uuid(), schedule_uuid: find(ctx).uuid, action, order, error: null, created: now() };
    ctx.db.scheduleSteps.push(step);
    return { schedule_step: renderStep(step) };
  };
  router.get(STEPS, (ctx) => ({ schedule_steps: steps(ctx).map(renderStep) }));
  router.post(STEPS, (ctx) => {
    serverLog(ctx, 'schedule.step.create', { schedule_uuid: ctx.params.id });
    return addStep(ctx, ctx.body.action, ctx.body.order);
  });
  router.put(`${STEPS}/order`, (ctx) => {
    const order = ctx.body.schedule_step_order as string[];
    for (const step of steps(ctx)) step.order = order.indexOf(step.uuid) + 1 || step.order + order.length;
    serverLog(ctx, 'schedule.step.update-order', { schedule_uuid: ctx.params.id });
  });
  router.patch(`${STEPS}/:step`, (ctx) => {
    assign(findStep(ctx), pick(ctx.body, ['action', 'order']));
    serverLog(ctx, 'schedule.step.update', { schedule_uuid: ctx.params.id });
  });
  router.delete(`${STEPS}/:step`, (ctx) => {
    ctx.db.scheduleSteps.splice(ctx.db.scheduleSteps.indexOf(findStep(ctx)), 1);
    serverLog(ctx, 'schedule.step.delete', { schedule_uuid: ctx.params.id });
  });
  router.post(`${STEPS}/:step/duplicate`, (ctx) => {
    const source = findStep(ctx);
    for (const step of steps(ctx)) if (step.order > source.order) step.order++;
    serverLog(ctx, 'schedule.step.duplicate', { schedule_uuid: ctx.params.id });
    return addStep(ctx, clone(source.action), source.order + 1);
  });
}

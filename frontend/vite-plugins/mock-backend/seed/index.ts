import { MOCK_PASSWORD } from '../auth.ts';
import { Database } from '../db.ts';
import { createEgg, exportEgg } from '../eggs.ts';
import { AGENT_VERSION, WINGS_VERSION } from '../host.ts';
import { InstanceRuntime } from '../instance.ts';
import { ServerRuntime } from '../runtime.ts';
import { openDatabase } from '../sql.ts';
import { ago, DAY, HOUR, MINUTE, type Row, seedUuid, token } from '../util.ts';
import { copyNode, createDirectory, createFile } from '../vfs.ts';
import { NODE_BOT, PAPER, VALHEIM, VANILLA } from './eggs.ts';
import { ageFiles, installFiles } from './files.ts';
import { defaultSettings } from './settings.ts';

const NO_RETENTION = { count: 0, days: 0, daily: 0, weekly: 0, monthly: 0, yearly: 0 };

/**
 * Everything the panel shows right after the dev server starts. Uuids are derived from names, so a link to a
 * server keeps working after a restart.
 */
export function createDatabase(origin: string): Database {
  const db = new Database();
  db.origin = origin;
  db.settings = defaultSettings(origin);
  db.seedFiles = installFiles;

  seedUsers(db);
  seedInfrastructure(db);
  seedEggs(db);
  seedServers(db);
  seedDatabases(db);
  seedServerContents(db);
  seedAccount(db);
  seedPanel(db);
  return db;
}

const id = seedUuid;

function seedUsers(db: Database) {
  db.roles.push(
    {
      uuid: id('role support'),
      name: 'Support',
      description: 'Helps users with their servers.',
      require_two_factor: false,
      admin_permissions: ['users.read', 'servers.read', 'nodes.read', 'locations.read', 'activity.read'],
      server_permissions: ['control.read-console', 'files.read', 'files.read-content'],
      created: ago(200 * DAY),
    },
    {
      uuid: id('role billing'),
      name: 'Billing',
      description: null,
      require_two_factor: false,
      admin_permissions: ['users.read', 'users.update'],
      server_permissions: [],
      created: ago(120 * DAY),
    },
  );

  const add = (username: string, options: Row = {}) =>
    db.createUser({
      uuid: id(`user ${username}`),
      username,
      email: `${username}@example.com`,
      password: MOCK_PASSWORD,
      created: ago(300 * DAY),
      ...options,
    });
  add('admin', { admin: true, name_first: 'Ada', name_last: 'Admin' });
  add('alex', { name_first: 'Alex', name_last: 'Miller', created: ago(180 * DAY) });
  add('support', { role_uuid: id('role support'), name_first: 'Sam', created: ago(90 * DAY) });
  add('newcomer', { email_verified: false, created: ago(2 * DAY) });
  add('banned', { suspended: true, created: ago(60 * DAY) });
  for (let index = 1; index <= 24; index++)
    add(`player${String(index).padStart(2, '0')}`, { created: ago(index * DAY) });

  const user = (name: string) => id(`user ${name}`);
  db.teams.push({
    uuid: id('team builders'),
    owner_uuid: user('admin'),
    name: 'Builders',
    description: 'Everyone who works on the creative world.',
    created: ago(80 * DAY),
  });
  const preset = (name: string, weight: number, permissions: string[]) => {
    const row = {
      uuid: id(`preset ${name}`),
      team_uuid: id('team builders'),
      name,
      description: null,
      weight,
      permissions,
      ignored_files: [],
      created: ago(80 * DAY),
    };
    db.teamPresets.push(row);
    return row;
  };
  const viewer = preset('Viewer', 0, ['control.read-console', 'files.read']);
  const operator = preset('Operator', 10, [
    'control.read-console',
    'control.console',
    'control.start',
    'control.stop',
    'control.restart',
    'files.read',
    'files.read-content',
    'files.create',
    'files.update',
  ]);
  const member = (name: string, options: Row) =>
    db.teamMembers.push({
      team_uuid: id('team builders'),
      user_uuid: user(name),
      preset_uuid: viewer.uuid,
      management: [],
      inviter_uuid: user('admin'),
      accepted: ago(70 * DAY),
      created: ago(71 * DAY),
      ...options,
    });
  member('alex', { preset_uuid: operator.uuid, management: ['members'] });
  member('player01', {});
  member('player02', { accepted: null, created: ago(DAY) });
}

function seedInfrastructure(db: Database) {
  db.backupConfigurations.push(
    {
      uuid: id('backups local'),
      name: 'Local disk',
      description: 'Keeps backups on the node itself.',
      maintenance_enabled: false,
      shared: false,
      backup_disk: 'local',
      backup_configs: null,
      created: ago(300 * DAY),
    },
    {
      uuid: id('backups s3'),
      name: 'Object storage',
      description: null,
      maintenance_enabled: false,
      shared: true,
      backup_disk: 's3',
      backup_configs: {
        s3: {
          access_key: true,
          secret_key: true,
          bucket: 'panel-backups',
          region: 'eu-central-1',
          endpoint: 'https://s3.example.com',
          path_style: true,
          compression_type: 'gz',
          part_size: 1_073_741_824,
        },
        restic: null,
        pbs: null,
        kopia: null,
      },
      created: ago(120 * DAY),
    },
  );

  const location = (name: string, flag: string, description: string | null, backups: string) =>
    db.locations.push({
      uuid: id(`location ${name}`),
      name,
      description,
      flag,
      backup_configuration_uuid: id(backups),
      created: ago(299 * DAY),
    });
  location('Frankfurt', 'de', 'Low latency for most of Europe.', 'backups local');
  location('Ashburn', 'us', null, 'backups s3');

  const node = (name: string, place: string, options: Row = {}) => {
    const row: Row = {
      uuid: id(`node ${name}`),
      location_uuid: id(`location ${place}`),
      backup_configuration_uuid: null,
      name,
      deployment_enabled: true,
      maintenance_enabled: false,
      description: null,
      public_url: null,
      url: `https://${name}.example.com:8080`,
      sftp_host: null,
      sftp_port: 2022,
      memory: 65_536,
      disk: 1_024_000,
      token: { token_id: id(`token ${name}`).slice(0, 16), token: token(48) },
      tunnel: null,
      version: WINGS_VERSION,
      created: ago(298 * DAY),
      ...options,
    };
    db.nodes.push(row);
    const ip = `203.0.113.${10 + db.nodes.length}`;
    for (let port = 25_565; port < 25_595; port++) {
      db.allocations.push({
        uuid: id(`allocation ${name} ${port}`),
        node_uuid: row.uuid,
        server_uuid: null,
        ip,
        ip_alias: port % 5 === 0 ? `${name}.example.com` : null,
        port,
        notes: null,
        created: ago(297 * DAY),
      });
    }
  };
  const tunnel = (host: string) => ({ host, port: 7777, cert_sha256: token(32), created: ago(50 * DAY) });
  node('fra-1', 'Frankfurt', { tunnel: tunnel('203.0.113.11') });
  node('fra-2', 'Frankfurt', { version: '1.2.0', tunnel: tunnel('203.0.113.12') });
  node('iad-1', 'Ashburn', { maintenance_enabled: true, description: 'Memory gets replaced this week.' });

  db.mounts.push({
    uuid: id('mount maps'),
    name: 'Shared maps',
    description: 'Prebuilt worlds, read-only.',
    source: '/srv/maps',
    target: '/home/container/maps',
    read_only: true,
    user_mountable: true,
    created: ago(100 * DAY),
  });
  db.devices.push({
    uuid: id('device gpu'),
    name: 'Render node',
    description: null,
    source: '/dev/dri/renderD128',
    target: '/dev/dri/renderD128',
    permissions: 'rw',
    user_attachable: true,
    created: ago(40 * DAY),
  });
  for (const { uuid: child } of db.nodes) {
    db.link('node_mount', child, id('mount maps'));
    db.link('node_device', child, id('device gpu'));
  }
}

function seedEggs(db: Database) {
  const nest = (name: string, description: string) => {
    const row = { uuid: id(`nest ${name}`), author: 'eggs@example.com', name, description, created: ago(290 * DAY) };
    db.nests.push(row);
    return row.uuid;
  };
  const minecraft = nest('Minecraft', 'Minecraft servers of every flavor.');
  const applications = nest('Applications', 'Bots and other long running programs.');
  const games = nest('Steam Games', 'Dedicated servers that are installed through SteamCMD.');

  db.eggRepositories.push({
    uuid: id('repository community'),
    name: 'Community Eggs',
    description: 'A few eggs to install, nothing is cloned.',
    git_repository: 'https://github.com/example/eggs.git',
    credentials: { type: 'none' },
    ssh_host_key: null,
    default_nest_uuid: minecraft,
    auto_sync: true,
    last_synced: ago(5 * HOUR),
    created: ago(100 * DAY),
  });

  const paper = createEgg(db, minecraft, PAPER, null, id('egg paper'));
  const vanilla = createEgg(db, minecraft, VANILLA, null, id('egg vanilla'));
  createEgg(db, applications, NODE_BOT, null, id('egg node'));
  const valheim = createEgg(db, games, VALHEIM, null, id('egg valheim'));

  const sources: [string, Row, string][] = [
    ['minecraft/java/paper/egg-paper.json', exportEgg(db, paper), 'a1f4c0'],
    ['minecraft/java/vanilla/egg-vanilla.json', exportEgg(db, vanilla), 'b27e91'],
    ['games/valheim/egg-valheim.json', exportEgg(db, valheim), 'c93d55'],
    ['minecraft/java/purpur/egg-purpur.json', { ...exportEgg(db, paper), name: 'Purpur' }, 'd08812'],
  ];
  for (const [path, exported, hash] of sources) {
    db.eggRepositoryEggs.push({
      uuid: id(`repository egg ${path}`),
      egg_repository_uuid: id('repository community'),
      path,
      readme: `# ${exported.name}\n\n${exported.description}\n`,
      banner: null,
      exported_egg: exported,
      hash: hash.repeat(10).slice(0, 40),
      updated: ago(9 * DAY),
    });
  }
  Object.assign(paper, {
    egg_repository_egg_uuid: id('repository egg minecraft/java/paper/egg-paper.json'),
    egg_repository_egg_hash: 'a1f4c0'.repeat(10).slice(0, 40),
  });
  for (const egg of db.eggs) {
    egg.created = ago(280 * DAY);
    db.link('egg_mount', egg.uuid, id('mount maps'));
    db.link('egg_device', egg.uuid, id('device gpu'));
  }

  db.eggConfigurations.push({
    uuid: id('egg configuration default'),
    name: 'Default',
    description: 'Applies to every server.',
    order: 0,
    matcher: { type: 'all' },
    config_allocations: {
      deployment: { additional: [], dedicated: false, primary: null },
      user_self_assign: {
        enabled: true,
        require_primary_allocation: false,
        start_port: 25_565,
        end_port: 25_594,
      },
    },
    config_startup: { allow_custom_startup_command: true },
    config_routes: null,
    config_backups: { ignored_files: ['*.log'] },
    config_features: { firewall: true, private_network: true },
    created: ago(270 * DAY),
  });
}

function seedServers(db: Database) {
  const add = (name: string, owner: string, node: string, egg: string, ports: number[], options: Row = {}) => {
    const uuid = id(`server ${name}`);
    const image = db.find(db.eggs, id(egg), 'egg');
    const allocations = ports.map((port) => id(`allocation ${node} ${port}`));
    const server: Row = {
      uuid,
      uuid_short: uuid.slice(0, 8),
      external_id: null,
      node_uuid: id(`node ${node}`),
      owner_uuid: id(`user ${owner}`),
      team_uuid: null,
      egg_uuid: image.uuid,
      backup_configuration_uuid: null,
      allocation_uuid: allocations[0] ?? null,
      status: null,
      suspended: false,
      transferring: false,
      name,
      description: null,
      pinned_cpus: [],
      startup: Object.values(image.startup_commands)[0],
      image: Object.values(image.docker_images)[0],
      labels: {},
      auto_kill: { enabled: false, seconds: 30 },
      auto_start_behavior: 'unless_stopped',
      timezone: null,
      trash: null,
      hugepages_passthrough_enabled: false,
      kvm_passthrough_enabled: false,
      variables: {},
      created: ago(100 * DAY),
      ...options,
      limits: {
        cpu: 200,
        memory: 4096,
        memory_overhead: 0,
        swap: 0,
        disk: 20_480,
        io_weight: null,
        bandwidth: { upload: 0, download: 0 },
        ...options.limits,
      },
      feature_limits: { allocations: 5, databases: 5, backups: 10, schedules: 10, database_instances: 3 },
    };
    db.servers.push(server);
    for (const allocation of allocations) db.find(db.allocations, allocation, 'allocation').server_uuid = uuid;
    const runtime = new ServerRuntime(db, server);
    db.runtimes.set(uuid, runtime);
    if (server.status !== 'install_failed') {
      installFiles(runtime);
      ageFiles(runtime);
    }
    return runtime;
  };

  const survival = add('Survival SMP', 'admin', 'fra-1', 'egg paper', [25_565, 25_566], {
    description: 'The main world, open for everyone.',
    external_id: 'smp-1',
    limits: { memory: 8192, cpu: 400, disk: 51_200 },
  });
  survival.fs.write('/eula.txt', 'eula=true\n');
  survival.resume(3 * DAY + 4 * HOUR);

  // starting this one asks to accept the EULA
  add('Creative Build', 'admin', 'fra-1', 'egg paper', [25_567], { team_uuid: id('team builders') });
  add('Discord Bot', 'admin', 'fra-2', 'egg node', [25_565], {
    limits: { memory: 512, cpu: 50, disk: 2048 },
    variables: { BOT_TOKEN: 'not-a-real-token' },
  }).resume(11 * HOUR);
  add('Valheim', 'alex', 'fra-2', 'egg valheim', [25_570, 25_571]).resume(26 * HOUR);
  add('Old Lobby', 'alex', 'fra-1', 'egg vanilla', [25_580], { suspended: true, created: ago(170 * DAY) });
  add('Broken Install', 'admin', 'fra-1', 'egg vanilla', [25_581], { status: 'install_failed', created: ago(DAY) });
  add('US Hub', 'admin', 'iad-1', 'egg vanilla', [25_565]);

  db.subusers.push(
    {
      server_uuid: id('server Survival SMP'),
      user_uuid: id('user alex'),
      permissions: ['control.read-console', 'control.console', 'control.start', 'files.read', 'files.read-content'],
      ignored_files: ['server.properties'],
      created: ago(60 * DAY),
    },
    {
      server_uuid: id('server Valheim'),
      user_uuid: id('user admin'),
      permissions: ['control.read-console', 'control.start', 'control.stop'],
      ignored_files: [],
      created: ago(20 * DAY),
    },
  );
}

const PLAYERS_SQL = `
CREATE TABLE players (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  username VARCHAR(16) NOT NULL,
  playtime INTEGER NOT NULL DEFAULT 0,
  last_seen DATETIME,
  is_op BOOLEAN NOT NULL DEFAULT 0
);
CREATE TABLE homes (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  player_id INTEGER NOT NULL,
  name VARCHAR(32) NOT NULL,
  x DOUBLE NOT NULL,
  y DOUBLE NOT NULL,
  z DOUBLE NOT NULL,
  note TEXT
);
WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i + 1 FROM n WHERE i < 180)
INSERT INTO players (username, playtime, last_seen, is_op)
  SELECT 'Player' || i, (i * 7919) % 100000, datetime('2026-01-01', '+' || i || ' hours'), i <= 3 FROM n;
WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i + 1 FROM n WHERE i < 60)
INSERT INTO homes (player_id, name, x, y, z, note)
  SELECT i, 'home', i * 12.5, 64, i * -8.25, CASE WHEN i % 4 = 0 THEN 'near spawn' END FROM n;
CREATE VIEW operators AS SELECT id, username FROM players WHERE is_op = 1;
`;

function seedDatabases(db: Database) {
  const server = db.find(db.servers, id('server Survival SMP'), 'server');
  const hosts: [string, string, number][] = [
    ['mysql', 'MariaDB', 3306],
    ['postgres', 'PostgreSQL', 5432],
  ];
  for (const [type, name, port] of hosts) {
    db.databaseHosts.push({
      uuid: id(`database host ${type}`),
      name,
      type,
      deployment_enabled: true,
      maintenance_enabled: false,
      public_host: `${type}.example.com`,
      public_port: null,
      credentials: { type: 'details', username: 'panel', password: true, host: '10.0.0.5', port },
      created: ago(250 * DAY),
    });
    for (const { uuid: location } of db.locations) {
      db.link('location_database_host', location, id(`database host ${type}`));
    }
    const database = {
      uuid: id(`database ${type}`),
      server_uuid: server.uuid,
      database_host_uuid: id(`database host ${type}`),
      name: `s${server.uuid_short}_${type === 'mysql' ? 'survival' : 'stats'}`,
      username: `u${server.uuid_short}_k3xq9a`,
      password: 'mock-database-password',
      is_locked: type === 'postgres',
      created: ago(90 * DAY),
    };
    db.databases.push(database);
    db.sql.set(database.uuid, openDatabase(PLAYERS_SQL));
  }

  const types = ['postgres', 'mariadb', 'mongodb', 'redis', 'clickhouse'];
  db.databaseAgentHosts.push({
    uuid: id('agent host'),
    backup_configuration_uuid: null,
    name: 'db-1',
    description: 'Dedicated database containers.',
    deployment_enabled: true,
    maintenance_enabled: false,
    url: 'https://db-1.example.com:8090',
    memory: 32_768,
    disk: 512_000,
    types: Object.fromEntries(types.map((type) => [type, { enabled: true, public_host: null, public_port: null }])),
    token: token(48),
    version: AGENT_VERSION,
    created: ago(80 * DAY),
  });
  for (const { uuid: location } of db.locations) db.link('location_database_agent_host', location, id('agent host'));

  const template = (type: string, name: string, image: string, volume: string, options: Row = {}) => {
    const row: Row = {
      uuid: id(`template ${type}`),
      name,
      description: null,
      type,
      deployment_enabled: true,
      docker_images: { [`${name} (latest)`]: image },
      env: {},
      image_uid: 999,
      image_gid: 999,
      cmd: null,
      volumes: { data: volume },
      socket_path: `/run/${type}`,
      control_socket_path: null,
      memory: 1024,
      swap: 0,
      disk: 10_240,
      io_weight: null,
      cpu: 100,
      version: 1,
      created: ago(79 * DAY),
      ...options,
    };
    db.databaseAgentTemplates.push(row);
    return row;
  };
  const postgres = template('postgres', 'PostgreSQL 17', 'postgres:17-alpine', '/var/lib/postgresql/data', {
    version: 2,
  });
  template('mariadb', 'MariaDB 11', 'mariadb:11', '/var/lib/mysql');
  const redis = template('redis', 'Redis 8', 'redis:8-alpine', '/data', { memory: 256, disk: 1024 });

  const instance = (name: string, from: Row, port: number, options: Row = {}) => {
    const row: Row = {
      uuid: id(`instance ${name}`),
      server_uuid: server.uuid,
      database_agent_host_uuid: id('agent host'),
      template_uuid: from.uuid,
      template_version: 1,
      type: from.type,
      name,
      image: Object.values(from.docker_images)[0],
      env: from.env,
      memory: from.memory,
      swap: from.swap,
      disk: from.disk,
      io_weight: from.io_weight,
      cpu: from.cpu,
      overrides: {},
      port,
      is_locked: false,
      status: null,
      databases: [],
      users: [],
      created: ago(50 * DAY),
      ...options,
    };
    db.databaseInstances.push(row);
    const runtime = new InstanceRuntime(db, row);
    db.instanceRuntimes.set(row.uuid, runtime);
    return { row, runtime };
  };
  const analytics = instance('analytics', postgres, 30_100);
  const database = analytics.runtime.createDatabase('analytics', PLAYERS_SQL);
  analytics.row.users.push({
    uuid: id('instance user'),
    username: 'grafana',
    password: 'mock-instance-password',
    databases: [{ database_uuid: database.uuid, permission: 'read_only', created: ago(40 * DAY) }],
  });
  analytics.runtime.resume(5 * DAY);
  instance('cache', redis, 30_101);
}

function seedServerContents(db: Database) {
  const server = db.find(db.servers, id('server Survival SMP'), 'server');
  const runtime = db.runtime(server);
  const admin = db.find(db.users, id('user admin'), 'user');

  db.backupGroups.push({
    uuid: id('backup group nightly'),
    server_uuid: server.uuid,
    name: 'Nightly',
    order: 1,
    retention: { ...NO_RETENTION, daily: 7, weekly: 4 },
    created: ago(60 * DAY),
  });
  const backup = (name: string, age: number, options: Row = {}) => {
    const row: Row = {
      uuid: id(`backup ${name}`),
      server_uuid: server.uuid,
      node_uuid: server.node_uuid,
      backup_configuration_uuid: null,
      system_backup_policy_uuid: null,
      backup_group_uuid: null,
      database_instance_uuid: null,
      kind: 'server',
      name,
      ignored_files: [],
      is_successful: false,
      is_locked: false,
      is_browsable: false,
      is_streaming: false,
      is_abortable: false,
      checksum: null,
      bytes: 0,
      files: 0,
      metadata: {},
      deletion_status: null,
      retention_status: null,
      completed: null,
      created: ago(age),
      ...options,
    };
    db.backups.push(row);
    return row;
  };
  const complete = (row: Row, content = copyNode(runtime.fs.root), successful = true) =>
    runtime.completeBackup(row, content, successful, new Date(Date.parse(row.created) + 4 * MINUTE).toISOString());
  complete(backup('Before the 1.21.4 update', 9 * DAY, { is_locked: true }));
  for (const days of [3, 2, 1]) {
    complete(
      backup(`Nightly ${ago(days * DAY).slice(0, 10)}`, days * DAY, { backup_group_uuid: id('backup group nightly') }),
    );
  }
  complete(backup('Interrupted', 4 * DAY), createDirectory(), false);
  const dump = createDirectory();
  dump.children.set(
    'analytics.sql',
    createFile("CREATE TABLE notes (id INTEGER PRIMARY KEY, body TEXT);\nINSERT INTO notes VALUES (1, 'restored');\n"),
  );
  complete(
    backup('Analytics', 6 * DAY, { kind: 'database_instance', database_instance_uuid: id('instance analytics') }),
    dump,
  );
  db.backups.sort((a, b) => (a.created < b.created ? 1 : -1));

  db.backupPolicies.push({
    uuid: id('policy weekly'),
    backup_configuration_uuid: id('backups s3'),
    name: 'Weekly off-site',
    description: 'Everything in Frankfurt.',
    enabled: true,
    kind: 'server',
    cron: '0 0 3 * * 1',
    retention: { ...NO_RETENTION, weekly: 8 },
    parallelism: 2,
    created: ago(70 * DAY),
  });
  db.link('policy_location', id('policy weekly'), id('location Frankfurt'));

  const schedule = (name: string, options: Row, actions: Row[]) => {
    const row = {
      uuid: id(`schedule ${name}`),
      server_uuid: server.uuid,
      name,
      enabled: true,
      condition: { type: 'none' },
      last_run: null,
      last_failure: null,
      created: ago(50 * DAY),
      triggers: [],
      ...options,
    };
    db.schedules.push(row);
    db.scheduleSteps.push(
      ...actions.map((action, index) => ({
        uuid: id(`step ${name} ${index}`),
        schedule_uuid: row.uuid,
        action,
        order: index + 1,
        error: null,
        created: row.created,
      })),
    );
  };
  const say = (command: string) => ({ type: 'send_command', ignore_failure: true, command });
  schedule(
    'Nightly backup',
    {
      triggers: [{ type: 'cron', schedule: '0 0 4 * * *', week_interval: 1, week_anchor: null }],
      last_run: ago(9 * HOUR),
    },
    [
      say('say Backing up the world'),
      say('save-all'),
      { type: 'sleep', duration: 3000 },
      {
        type: 'create_backup',
        ignore_failure: false,
        foreground: true,
        name: null,
        backup_group_uuid: id('backup group nightly'),
        ignored_files: ['*.log'],
        output_into: null,
      },
    ],
  );
  schedule(
    'Restart after a crash',
    { triggers: [{ type: 'crash' }], condition: { type: 'server_state', state: 'offline' } },
    [
      { type: 'sleep', duration: 2000 },
      { type: 'send_power', ignore_failure: false, action: 'start' },
    ],
  );

  runtime.addCrash(137, `${runtime.logs.join('\n')}\njava.lang.OutOfMemoryError: Java heap space`, ago(6 * DAY));
  runtime.addCrash(1, `${runtime.logs.join('\n')}\njava.lang.IllegalStateException: Ticking entity`, ago(2 * DAY));
  runtime.installLog = ['Starting installation process', 'Downloading Paper', 'Installation finished'];
  runtime.firewall = [];

  // the running servers have to look like something happened, oldest first
  const history: [number, string, Row][] = [
    [20 * DAY, 'server:startup.image', { image: 'ghcr.io/pterodactyl/yolks:java_21' }],
    [9 * DAY, 'server:backup.create', { name: 'Before the 1.21.4 update' }],
    [8 * DAY, 'server:console.command', { command: 'whitelist off' }],
    [6 * DAY, 'server:subuser.update', { username: 'alex' }],
    [2 * DAY, 'server:power.action', { action: 'restart' }],
    [5 * HOUR, 'server:console.command', { command: 'time set day' }],
  ];
  for (const [age, event, data] of history) {
    db.log({ scope: 'server', target: server.uuid }, admin, event, data, { created: ago(age) });
  }
}

function seedAccount(db: Database) {
  const admin = db.find(db.users, id('user admin'), 'user');
  const own = { user_uuid: admin.uuid, created: ago(30 * DAY) };
  db.apiKeys.push({
    uuid: id('api key'),
    name: 'Status page',
    key_start: 'c7su_4f0Ta9QxLmZ',
    allowed_ips: [],
    enabled: true,
    user_permissions: ['servers.read'],
    server_permissions: ['control.read-console'],
    admin_permissions: [],
    unrestricted_admin: false,
    expires: null,
    last_used: ago(3 * HOUR),
    ...own,
  });
  db.adminApiKeys.push({
    uuid: id('admin api key'),
    creator_uuid: admin.uuid,
    name: 'Billing sync',
    key_start: 'cala_adm_8Zr2kPw',
    allowed_ips: ['10.0.0.0/8'],
    enabled: true,
    admin_permissions: ['users.read', 'servers.read'],
    server_permissions: [],
    unrestricted_admin: false,
    expires: null,
    last_used: ago(DAY),
    created: ago(90 * DAY),
  });
  db.sshKeys.push({
    uuid: id('ssh key'),
    name: 'Laptop',
    fingerprint: 'SHA256:uNiVztksCsDhcc0u9e8BrRXPgVk9Yq8mWQvB0m3nAbc',
    ...own,
  });
  db.commandSnippets.push({
    uuid: id('snippet'),
    name: 'Clear weather',
    matcher: { type: 'eggs', eggs: [id('egg paper'), id('egg vanilla')] },
    command: 'weather clear',
    ...own,
  });
  db.serverGroups.push({
    uuid: id('server group'),
    name: 'Minecraft',
    order: 1,
    server_order: [id('server Survival SMP'), id('server Creative Build')],
    ...own,
  });

  db.oauthProviders.push({
    uuid: id('oauth github'),
    name: 'GitHub',
    description: 'Signs in without leaving the mock.',
    icon: 'fontawesome:brands:github',
    client_id: 'mock-client',
    client_secret: true,
    auth_url: 'https://github.com/login/oauth/authorize',
    token_url: 'https://github.com/login/oauth/access_token',
    info_url: 'https://api.github.com/user',
    info_urls: {},
    scopes: ['read:user', 'user:email'],
    identifier_path: '$.id',
    email_path: '$.email',
    email_verified_path: null,
    username_path: '$.login',
    name_first_path: null,
    name_last_path: null,
    avatar_url_template: null,
    avatar_overwrite: false,
    enabled: true,
    login_viewable: true,
    login_only: false,
    registration_require_verified_email: false,
    login_bypass_two_factor: false,
    link_viewable: true,
    api_linkable: false,
    user_manageable: true,
    basic_auth: false,
    pkce: true,
    created: ago(150 * DAY),
  });
  db.oauthLinks.push({
    uuid: id('oauth link'),
    user_uuid: admin.uuid,
    oauth_provider_uuid: id('oauth github'),
    identifier: '583231',
    last_used: ago(12 * DAY),
    created: ago(140 * DAY),
  });

  db.log({ scope: 'user' }, admin, 'auth:success', { using: 'password' }, { created: ago(4 * DAY) });
  db.log({ scope: 'user' }, admin, 'user:ssh-key.create', { name: 'Laptop' }, { created: ago(30 * DAY) });
}

function seedPanel(db: Database) {
  const admin = db.find(db.users, id('user admin'), 'user');
  db.announcements.push(
    {
      uuid: id('announcement mock'),
      type: 'info',
      enabled: true,
      enabled_start: null,
      enabled_end: null,
      dismissible: true,
      dismissible_end: null,
      title: 'Mock backend',
      title_translations: {},
      content: 'Nothing here is real. Changes are kept until the dev server restarts.',
      content_translations: {},
      locations: [],
      nodes: [],
      backup_configurations: [],
      eggs: [],
      created: ago(DAY),
    },
    {
      uuid: id('announcement maintenance'),
      type: 'warning',
      enabled: true,
      enabled_start: null,
      enabled_end: null,
      dismissible: false,
      dismissible_end: null,
      title: 'Maintenance',
      title_translations: {},
      content: 'Servers on **iad-1** are moved to other hardware this week.',
      content_translations: {},
      locations: [],
      nodes: [id('node iad-1')],
      backup_configurations: [],
      eggs: [],
      created: ago(2 * DAY),
    },
  );
  db.assets.push(
    {
      name: 'branding/badge.svg',
      content: Buffer.from(
        '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="14" fill="#4c6ef5"/><circle cx="32" cy="32" r="14" fill="#fff"/></svg>',
      ),
      created: ago(33 * DAY),
    },
    { name: 'robots.txt', content: Buffer.from('User-agent: *\nDisallow: /\n'), created: ago(34 * DAY) },
  );

  const admins: [number, string, Row][] = [
    [40 * DAY, 'node:create', { name: 'iad-1' }],
    [12 * DAY, 'settings:update', { sections: ['app'] }],
    [3 * DAY, 'node:update', { name: 'iad-1', maintenance_enabled: true }],
    [DAY, 'server:create', { name: 'Broken Install' }],
  ];
  for (const [age, event, data] of admins) db.log({ scope: 'admin' }, admin, event, data, { created: ago(age) });
  db.activities.sort((a, b) => (a.created < b.created ? 1 : -1));
}

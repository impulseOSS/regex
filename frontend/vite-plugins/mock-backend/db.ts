import type { DatabaseSync } from 'node:sqlite';
import type { InstanceRuntime } from './instance.ts';
import type { ServerRuntime } from './runtime.ts';
import type { FsNode } from './vfs.ts';
import { HttpError, notFound } from './http.ts';
import { flattenPermissions, readEmailTemplates, readPermissions } from './sources.ts';
import { ago, now, omit, pick, type Row, sum, uuid } from './util.ts';

type LinkKind =
  | 'node_mount'
  | 'egg_mount'
  | 'server_mount'
  | 'node_device'
  | 'egg_device'
  | 'server_device'
  | 'node_database_host'
  | 'location_database_host'
  | 'node_database_agent_host'
  | 'location_database_agent_host'
  | 'policy_node'
  | 'policy_location'
  | 'policy_server'
  | 'policy_database_agent_host';

interface Link {
  kind: LinkKind;
  parent: string;
  child: string;
  created: string;
}

interface ActivityTarget {
  scope: 'user' | 'admin' | 'server' | 'team';
  target?: string;
}

/**
 * All state of the mock panel. Rows are kept in the wire format with relations stored as `<name>_uuid`,
 * which is also what create and update bodies carry, and the `render*` methods resolve them for responses.
 */
export class Database {
  /** The last origin the browser used, urls that point back at the mock are built from it. */
  origin = 'http://localhost:5173';

  users: Row[] = [];
  roles: Row[] = [];
  sessions: Row[] = [];
  activities: Row[] = [];
  apiKeys: Row[] = [];
  adminApiKeys: Row[] = [];
  securityKeys: Row[] = [];
  sshKeys: Row[] = [];
  oauthProviders: Row[] = [];
  oauthMappings: Row[] = [];
  oauthLinks: Row[] = [];
  commandSnippets: Row[] = [];
  serverGroups: Row[] = [];
  userSettings = new Map<string, Row>();
  avatars = new Map<string, { type: string; body: Buffer }>();

  teams: Row[] = [];
  teamPresets: Row[] = [];
  teamMembers: Row[] = [];

  locations: Row[] = [];
  nodes: Row[] = [];
  allocations: Row[] = [];
  mounts: Row[] = [];
  devices: Row[] = [];
  links: Link[] = [];

  nests: Row[] = [];
  eggs: Row[] = [];
  eggVariables: Row[] = [];
  eggConfigurations: Row[] = [];
  eggRepositories: Row[] = [];
  eggRepositoryEggs: Row[] = [];

  servers: Row[] = [];
  subusers: Row[] = [];
  schedules: Row[] = [];
  scheduleSteps: Row[] = [];
  backups: Row[] = [];
  backupGroups: Row[] = [];
  backupContents = new Map<string, FsNode>();
  backupConfigurations: Row[] = [];
  backupPolicies: Row[] = [];
  backupPolicyRuns: Row[] = [];
  runtimes = new Map<string, ServerRuntime>();
  tunnelConnections: { from: string; to: string; created: string }[] = [];

  databaseHosts: Row[] = [];
  databases: Row[] = [];
  databaseAgentHosts: Row[] = [];
  databaseAgentTemplates: Row[] = [];
  databaseInstances: Row[] = [];
  instanceRuntimes = new Map<string, InstanceRuntime>();
  sql = new Map<string, DatabaseSync>();

  announcements: Row[] = [];
  assets: Row[] = [];
  settings: Row = {};
  debug = true;
  disabledExtensions: string[] = [];
  nodeConfigs = new Map<string, Row>();

  readonly permissions = readPermissions();
  readonly email = readEmailTemplates();

  readonly allAdminPermissions = flattenPermissions(this.permissions.admin_permissions);
  readonly allServerPermissions = flattenPermissions(this.permissions.server_permissions);

  find(list: Row[], id: string | null | undefined, what: string): Row {
    const row = list.find((entry) => entry.uuid === id);
    if (!row) throw notFound(what);
    return row;
  }

  linked = (kind: LinkKind, parent: string) =>
    this.links.filter((link) => link.kind === kind && link.parent === parent);
  linkedTo = (kind: LinkKind, child: string) => this.links.filter((link) => link.kind === kind && link.child === child);

  link(kind: LinkKind, parent: string, child: string) {
    if (this.linked(kind, parent).some((link) => link.child === child)) {
      throw new HttpError(409, `${kind.replaceAll('_', ' ')} already exists`);
    }
    this.links.push({ kind, parent, child, created: now() });
  }

  unlink(kind: LinkKind, parent: string, child: string) {
    const index = this.links.findIndex((link) => link.kind === kind && link.parent === parent && link.child === child);
    if (index === -1) throw notFound(kind.replaceAll('_', ' '));
    this.links.splice(index, 1);
  }

  /** Deletes a backup, also one that has outlived its server. */
  deleteBackup(backup: Row, force = false) {
    if (force) backup.is_locked = false;
    const runtime = this.runtimes.get(backup.server_uuid);
    if (runtime) {
      runtime.deleteBackup(backup);
      return;
    }
    if (backup.is_locked) throw new HttpError(409, 'backup is locked');
    this.backups.splice(this.backups.indexOf(backup), 1);
    this.backupContents.delete(backup.uuid);
  }

  /** Drops every link that mentions a deleted record. */
  unlinkAll(id: string) {
    this.links = this.links.filter(({ parent, child }) => parent !== id && child !== id);
  }

  log({ scope, target }: ActivityTarget, user: Row | null, event: string, data: Row = {}, options: Row = {}) {
    this.activities.unshift({
      scope,
      target: target ?? user?.uuid ?? null,
      user_uuid: user?.uuid ?? null,
      impersonator_uuid: null,
      event,
      ip: '127.0.0.1',
      data,
      is_schedule: false,
      created: now(),
      ...options,
    });
    // a long running dev server should not collect these forever
    if (this.activities.length > 5000) this.activities.length = 5000;
  }

  activity(scope: ActivityTarget['scope'], target?: string): Row[] {
    return this.activities.filter(
      (entry) => entry.scope === scope && (target === undefined || entry.target === target),
    );
  }

  renderActivity = (entry: Row): Row => ({
    user: this.renderOptionalUser(entry.user_uuid),
    impersonator: this.renderOptionalUser(entry.impersonator_uuid),
    api_key: null,
    admin_api_key: null,
    event: entry.event,
    ip: entry.ip,
    data: entry.data,
    is_schedule: entry.is_schedule,
    created: entry.created,
  });

  // users

  renderUser = (user: Row): Row => ({
    ...pick(user, ['uuid', 'username', 'avatar', 'created']),
    totp_enabled: user.totp_secret !== null,
  });

  renderOptionalUser(id: string | null): Row | null {
    const user = this.users.find((entry) => entry.uuid === id);
    return user ? this.renderUser(user) : null;
  }

  twoFactorMethods(user: Row): string[] {
    return [
      ...(user.totp_secret !== null ? ['totp'] : []),
      ...(this.securityKeys.some((key) => key.user_uuid === user.uuid && key.credential_id) ? ['security_key'] : []),
      ...(user.email_two_factor_enabled ? ['email'] : []),
    ];
  }

  roleOf = (user: Row): Row | null => this.roles.find((role) => role.uuid === user.role_uuid) ?? null;

  renderFullUser = (user: Row): Row => {
    const role = this.roleOf(user);
    const { app } = this.settings;
    const methods = this.twoFactorMethods(user);
    const required =
      app.two_factor_requirement === 'all_users' ||
      (app.two_factor_requirement === 'admins' && (user.admin || !!role?.admin_permissions.length)) ||
      !!role?.require_two_factor;

    return {
      ...omit(user, ['password', 'role_uuid', 'totp_secret', 'recovery_codes', 'pending_totp_secret']),
      role,
      totp_enabled: user.totp_secret !== null,
      two_factor_methods: methods,
      require_two_factor: required,
      two_factor_satisfied: !required || methods.some((method) => app.two_factor_accepted_methods.includes(method)),
      require_email_verification: app.email_verification_required && !user.email_verified,
      require_email_verification_for_credentials:
        app.email_verification_required_for_credentials && !user.email_verified,
      has_password: user.password !== null,
    };
  };

  createUser(body: Row): Row {
    const clash = this.users.find(
      (user) =>
        user.username.toLowerCase() === body.username?.toLowerCase() ||
        user.email.toLowerCase() === body.email?.toLowerCase(),
    );
    if (clash) throw new HttpError(409, 'user with username/email already exists');

    const user: Row = {
      uuid: uuid(),
      external_id: null,
      username: '',
      email: '',
      name_first: null,
      name_last: null,
      password: null,
      admin: false,
      frozen: false,
      suspended: false,
      language: this.settings.app.language,
      role_uuid: null,
      avatar: null,
      totp_secret: null,
      totp_last_used: null,
      recovery_codes: [],
      email_two_factor_enabled: false,
      email_verified: true,
      password_login_disabled: false,
      created: now(),
      ...body,
    };
    this.users.push(user);
    return user;
  }

  deleteUser(user: Row) {
    if (this.servers.some((server) => server.owner_uuid === user.uuid)) {
      throw new HttpError(409, 'user has servers, cannot be deleted');
    }
    for (const team of this.teams.filter((entry) => entry.owner_uuid === user.uuid)) this.deleteTeam(team);
    this.users.splice(this.users.indexOf(user), 1);

    const others = (row: Row) => row.user_uuid !== user.uuid;
    this.sessions = this.sessions.filter(others);
    this.apiKeys = this.apiKeys.filter(others);
    this.securityKeys = this.securityKeys.filter(others);
    this.sshKeys = this.sshKeys.filter(others);
    this.oauthLinks = this.oauthLinks.filter(others);
    this.commandSnippets = this.commandSnippets.filter(others);
    this.serverGroups = this.serverGroups.filter(others);
    this.subusers = this.subusers.filter(others);
    this.teamMembers = this.teamMembers.filter(others);
  }

  renderOAuthProvider = (provider: Row): Row =>
    pick(provider, ['uuid', 'name', 'icon', 'link_viewable', 'user_manageable']);

  // teams

  renderTeam = (team: Row, viewer: Row | null = null): Row => {
    const member = this.teamMembers.find((entry) => entry.team_uuid === team.uuid && entry.user_uuid === viewer?.uuid);
    return {
      ...pick(team, ['uuid', 'name', 'description', 'created']),
      owner: this.renderFullUser(this.find(this.users, team.owner_uuid, 'user')),
      membership: member
        ? {
            preset: this.renderPreset(this.find(this.teamPresets, member.preset_uuid, 'preset')),
            management: member.management,
            accepted: member.accepted,
          }
        : null,
    };
  };

  renderPreset = (preset: Row): Row => omit(preset, ['team_uuid']);

  renderMember = (member: Row): Row => ({
    user: this.renderFullUser(this.find(this.users, member.user_uuid, 'user')),
    preset: this.renderPreset(this.find(this.teamPresets, member.preset_uuid, 'preset')),
    management: member.management,
    inviter: member.inviter_uuid ? this.renderFullUser(this.find(this.users, member.inviter_uuid, 'user')) : null,
    accepted: member.accepted,
    created: member.created,
  });

  teamCounts = (teams: Row[]): Row =>
    Object.fromEntries(
      teams.map(({ uuid: id }) => [
        id,
        {
          team_servers: this.servers.filter((server) => server.team_uuid === id).length,
          team_members: this.teamMembers.filter((member) => member.team_uuid === id).length,
        },
      ]),
    );

  createTeam(body: Row, owner: Row): Row {
    const team = {
      uuid: uuid(),
      owner_uuid: owner.uuid,
      name: body.name,
      description: body.description ?? null,
      created: now(),
    };
    this.teams.push(team);
    // a member needs a preset, so every team starts out with one
    this.teamPresets.push({
      uuid: uuid(),
      team_uuid: team.uuid,
      name: 'Default',
      description: null,
      weight: 0,
      permissions: ['control.read-console'],
      ignored_files: [],
      created: now(),
    });
    return team;
  }

  addTeamMember(team: Row, user: Row, body: Row, inviter: Row | null): Row {
    const exists = this.teamMembers.some((entry) => entry.team_uuid === team.uuid && entry.user_uuid === user.uuid);
    if (exists || team.owner_uuid === user.uuid) throw new HttpError(409, 'user is already a member of this team');
    const member = {
      team_uuid: team.uuid,
      user_uuid: user.uuid,
      preset_uuid: body.preset_uuid,
      management: body.management ?? [],
      inviter_uuid: inviter?.uuid ?? null,
      accepted: null,
      created: now(),
    };
    this.teamMembers.push(member);
    return member;
  }

  deleteTeam(team: Row) {
    this.teams.splice(this.teams.indexOf(team), 1);
    this.teamMembers = this.teamMembers.filter((member) => member.team_uuid !== team.uuid);
    this.teamPresets = this.teamPresets.filter((preset) => preset.team_uuid !== team.uuid);
    for (const server of this.servers) if (server.team_uuid === team.uuid) server.team_uuid = null;
  }

  // infrastructure

  renderBackupConfigurationRef(id: string | null): Row | null {
    const configuration = this.backupConfigurations.find((entry) => entry.uuid === id);
    return configuration ? pick(configuration, ['uuid', 'name']) : null;
  }

  renderLocation = (location: Row): Row => ({
    ...omit(location, ['backup_configuration_uuid']),
    backup_configuration: this.renderBackupConfigurationRef(location.backup_configuration_uuid),
  });

  renderNode = (node: Row): Row => ({
    ...omit(node, ['location_uuid', 'backup_configuration_uuid', 'token', 'tunnel', 'version']),
    location: pick(this.find(this.locations, node.location_uuid, 'location'), ['uuid', 'name', 'flag']),
    backup_configuration: this.renderBackupConfigurationRef(node.backup_configuration_uuid),
    // the browser talks to some node endpoints directly, without an own public url those go to the mock
    public_url: node.public_url ?? `${this.origin}/wings-proxy/${node.uuid}`,
  });

  renderDatabaseAgentHost = (host: Row): Row => ({
    ...omit(host, ['backup_configuration_uuid', 'token', 'version']),
    backup_configuration: this.renderBackupConfigurationRef(host.backup_configuration_uuid),
  });

  renderAllocation = (allocation: Row): Row => ({
    ...pick(allocation, ['uuid', 'ip', 'ip_alias', 'port', 'notes', 'created']),
    is_primary: this.servers.some((server) => server.allocation_uuid === allocation.uuid),
  });

  renderNodeAllocation = (allocation: Row): Row => {
    const server = this.servers.find((entry) => entry.uuid === allocation.server_uuid);
    return {
      ...pick(allocation, ['uuid', 'ip', 'ip_alias', 'port', 'created']),
      server: server ? this.renderServerSummary(server) : null,
    };
  };

  allocatedOnNode(node: Row): Row {
    const servers = this.servers.filter((server) => server.node_uuid === node.uuid);
    const total = (key: string) => sum(servers.map((server) => server.limits[key]));
    return {
      servers: servers.length,
      cpu: total('cpu'),
      memory: total('memory'),
      memory_overhead: total('memory_overhead'),
      disk: total('disk'),
    };
  }

  allocatedOnAgentHost(host: Row): Row {
    const instances = this.databaseInstances.filter((instance) => instance.database_agent_host_uuid === host.uuid);
    const total = (key: string) => sum(instances.map((instance) => instance[key]));
    return { instances: instances.length, cpu: total('cpu'), memory: total('memory'), disk: total('disk') };
  }

  // eggs

  renderEgg = (egg: Row): Row => {
    const source = this.eggRepositoryEggs.find((entry) => entry.uuid === egg.egg_repository_egg_uuid);
    const repository = this.eggRepositories.find((entry) => entry.uuid === source?.egg_repository_uuid);
    return {
      ...omit(egg, ['nest_uuid', 'egg_repository_egg_uuid']),
      egg_repository_egg:
        source && repository
          ? {
              uuid: source.uuid,
              egg_repository: pick(repository, ['uuid', 'name']),
              name: source.exported_egg.name,
              hash: source.hash,
            }
          : null,
    };
  };

  renderServerEgg = (egg: Row): Row =>
    pick(egg, [
      'uuid',
      'name',
      'description',
      'startup_commands',
      'separate_port',
      'features',
      'docker_images',
      'created',
    ]);

  renderEggRepository = (repository: Row): Row => ({
    ...omit(repository, ['default_nest_uuid']),
    default_nest: this.nests.find((nest) => nest.uuid === repository.default_nest_uuid) ?? null,
  });

  renderRepositoryEgg = (egg: Row): Row => omit(egg, ['egg_repository_uuid']);

  matches(matcher: Row, server: Row): boolean {
    const egg = this.find(this.eggs, server.egg_uuid, 'egg');
    const node = this.find(this.nodes, server.node_uuid, 'node');
    switch (matcher.type) {
      case 'all':
        return true;
      case 'and':
        return matcher.matchers.every((entry: Row) => this.matches(entry, server));
      case 'or':
        return matcher.matchers.some((entry: Row) => this.matches(entry, server));
      case 'not':
        return !this.matches(matcher.matcher, server);
      case 'eggs':
        return matcher.eggs.includes(egg.uuid);
      case 'nests':
        return matcher.nests.includes(egg.nest_uuid);
      case 'nodes':
        return matcher.nodes.includes(node.uuid);
      case 'locations':
        return matcher.locations.includes(node.location_uuid);
      default:
        return false;
    }
  }

  /** Later configurations override earlier ones, section by section. */
  eggConfiguration(server: Row): Row {
    const matching = this.eggConfigurations
      .filter((configuration) => this.matches(configuration.matcher, server))
      .sort((a, b) => a.order - b.order);
    const section = (name: string) => matching.findLast((configuration) => configuration[name])?.[name] ?? null;
    const selfAssign = section('config_allocations')?.user_self_assign;

    return {
      allocation_self_assign_enabled: selfAssign?.enabled ?? false,
      allocation_self_assign_require_primary: selfAssign?.require_primary_allocation ?? false,
      startup_allow_custom_command: section('config_startup')?.allow_custom_startup_command ?? false,
      firewall_enabled: section('config_features')?.firewall ?? true,
      private_network_enabled: section('config_features')?.private_network ?? true,
      route_order: section('config_routes')?.order ?? null,
      backup_ignored_files: section('config_backups')?.ignored_files ?? [],
      self_assign_range: selfAssign ? [selfAssign.start_port, selfAssign.end_port] : [25565, 25999],
    };
  }

  // servers

  allocationsOf = (server: Row): Row[] =>
    this.allocations.filter((allocation) => allocation.server_uuid === server.uuid);

  runtime(server: Row): ServerRuntime {
    const runtime = this.runtimes.get(server.uuid);
    if (!runtime) throw notFound('server runtime');
    return runtime;
  }

  runtimeOfInstance(instance: Row): InstanceRuntime {
    const runtime = this.instanceRuntimes.get(instance.uuid);
    if (!runtime) throw notFound('database instance runtime');
    return runtime;
  }

  /** Writes the files an installation leaves behind. Set by the seed, which knows the file templates. */
  seedFiles: (runtime: ServerRuntime) => void = () => undefined;

  renderServerSummary = (server: Row): Row => ({
    uuid: server.uuid,
    name: server.name,
    node: pick(this.find(this.nodes, server.node_uuid, 'node'), ['uuid', 'name']),
    owner: pick(this.find(this.users, server.owner_uuid, 'user'), ['uuid', 'username']),
  });

  private renderServerAllocation(server: Row): Row | null {
    const allocation = this.allocations.find((entry) => entry.uuid === server.allocation_uuid);
    return allocation ? this.renderAllocation(allocation) : null;
  }

  private renderTeamRef(server: Row): Row | null {
    const team = this.teams.find((entry) => entry.uuid === server.team_uuid);
    return team ? pick(team, ['uuid', 'name']) : null;
  }

  renderAdminServer = (server: Row): Row => {
    const egg = this.find(this.eggs, server.egg_uuid, 'egg');
    const node = this.renderNode(this.find(this.nodes, server.node_uuid, 'node'));
    return {
      ...pick(server, [
        'uuid',
        'uuid_short',
        'external_id',
        'status',
        'name',
        'description',
        'limits',
        'pinned_cpus',
        'feature_limits',
        'startup',
        'image',
        'labels',
        'auto_kill',
        'auto_start_behavior',
        'timezone',
        'trash',
        'hugepages_passthrough_enabled',
        'kvm_passthrough_enabled',
        'created',
      ]),
      is_suspended: server.suspended,
      is_transferring: server.transferring,
      allocation: this.renderServerAllocation(server),
      node: pick(node, ['uuid', 'location', 'name', 'url', 'public_url', 'sftp_host', 'sftp_port', 'memory', 'disk']),
      owner: this.renderFullUser(this.find(this.users, server.owner_uuid, 'user')),
      team: this.renderTeamRef(server),
      egg: pick(egg, ['uuid', 'name']),
      nest: pick(this.find(this.nests, egg.nest_uuid, 'nest'), ['uuid', 'name']),
      backup_configuration: this.renderBackupConfigurationRef(server.backup_configuration_uuid),
      trash_defaults: this.settings.server.trash,
    };
  };

  /** The permissions and hidden files a user has on a server, or null when the server is not theirs to see. */
  access(server: Row, user: Row): { permissions: string[]; ignored_files: string[] } | null {
    if (server.owner_uuid === user.uuid || user.admin) return { permissions: ['*'], ignored_files: [] };

    const subuser = this.subusers.find((entry) => entry.server_uuid === server.uuid && entry.user_uuid === user.uuid);
    const member = this.teamMembers.find(
      (entry) => server.team_uuid && entry.team_uuid === server.team_uuid && entry.user_uuid === user.uuid,
    );
    const preset = member?.accepted ? this.teamPresets.find((entry) => entry.uuid === member.preset_uuid) : null;
    const team = this.teams.find((entry) => entry.uuid === server.team_uuid);
    if (team?.owner_uuid === user.uuid) return { permissions: ['*'], ignored_files: [] };

    const role = this.roleOf(user)?.server_permissions ?? [];
    if (!subuser && !preset && role.length === 0) return null;

    return {
      permissions: Array.from(new Set([...(subuser?.permissions ?? []), ...(preset?.permissions ?? []), ...role])),
      ignored_files: subuser?.ignored_files ?? preset?.ignored_files ?? [],
    };
  }

  renderServer = (server: Row, viewer: Row): Row => {
    const node = this.find(this.nodes, server.node_uuid, 'node');
    const location = this.find(this.locations, node.location_uuid, 'location');
    const access = this.access(server, viewer);
    const trash = server.trash ?? this.settings.server.trash;

    return {
      ...pick(server, [
        'uuid',
        'uuid_short',
        'status',
        'name',
        'description',
        'limits',
        'feature_limits',
        'startup',
        'image',
        'auto_kill',
        'auto_start_behavior',
        'timezone',
        'created',
      ]),
      allocation: this.renderServerAllocation(server),
      egg: this.renderServerEgg(this.find(this.eggs, server.egg_uuid, 'egg')),
      egg_configuration: omit(this.eggConfiguration(server), ['self_assign_range']),
      is_suspended: server.suspended,
      is_owner: server.owner_uuid === viewer.uuid,
      is_transferring: server.transferring,
      permissions: access?.permissions ?? [],
      ignored_files: access?.ignored_files ?? [],
      team: this.renderTeamRef(server),
      location_uuid: location.uuid,
      location_name: location.name,
      location_flag: location.flag,
      node_uuid: node.uuid,
      node_name: node.name,
      node_maintenance_enabled: node.maintenance_enabled,
      sftp_host: node.sftp_host ?? new URL(node.url).hostname,
      sftp_port: node.sftp_port,
      trash: { ...trash, custom: server.trash !== null, defaults: this.settings.server.trash },
    };
  };

  serverVariables = (server: Row, includeHidden = false): Row[] =>
    this.eggVariables
      .filter((variable) => variable.egg_uuid === server.egg_uuid && (includeHidden || variable.user_viewable))
      .sort((a, b) => a.order - b.order)
      .map((variable) => ({
        ...pick(variable, [
          'name',
          'name_translations',
          'description',
          'description_translations',
          'env_variable',
          'default_value',
          'is_secret',
          'rules',
          'created',
        ]),
        value: server.variables[variable.env_variable] ?? variable.default_value ?? '',
        is_editable: variable.user_editable,
      }));

  // backups and databases

  renderBackup = (backup: Row): Row => ({
    ...omit(backup, ['server_uuid', 'node_uuid', 'backup_configuration_uuid', 'system_backup_policy_uuid']),
    database_type: this.databaseInstances.find(({ uuid: id }) => id === backup.database_instance_uuid)?.type ?? null,
    is_shared: false,
  });

  renderAdminBackup = (backup: Row): Row => {
    const server = this.servers.find((entry) => entry.uuid === backup.server_uuid);
    return {
      ...this.renderBackup(backup),
      server: server ? this.renderServerSummary(server) : null,
      node: pick(this.find(this.nodes, backup.node_uuid, 'node'), ['uuid', 'name']),
      system_backup_policy_uuid: backup.system_backup_policy_uuid,
    };
  };

  databaseHostAddress = (host: Row) => ({
    host: host.public_host ?? host.credentials.host ?? '127.0.0.1',
    port: host.public_port ?? host.credentials.port ?? 3306,
  });

  renderDatabase = (database: Row): Row => {
    const host = this.find(this.databaseHosts, database.database_host_uuid, 'database host');
    return { ...omit(database, ['server_uuid']), ...this.databaseHostAddress(host), type: host.type };
  };

  renderAdminDatabase = (database: Row): Row => ({
    ...omit(this.renderDatabase(database), ['password', 'database_host_uuid']),
    server: this.renderServerSummary(this.find(this.servers, database.server_uuid, 'server')),
    database_host: this.find(this.databaseHosts, database.database_host_uuid, 'database host'),
  });

  renderInstance = (instance: Row): Row => {
    const template = this.databaseAgentTemplates.find((entry) => entry.uuid === instance.template_uuid);
    const host = this.find(this.databaseAgentHosts, instance.database_agent_host_uuid, 'database agent host');
    return {
      ...pick(instance, ['uuid', 'type', 'name', 'port', 'is_locked', 'status', 'created']),
      ...this.instanceLimits(instance),
      host: host.types[instance.type].public_host ?? new URL(host.url).hostname,
      update_available: !!template && template.version > instance.template_version,
    };
  };

  private instanceLimits = (instance: Row): Row =>
    Object.fromEntries(
      ['memory', 'swap', 'disk', 'io_weight', 'cpu'].map((key) => [key, instance.overrides[key] ?? instance[key]]),
    );

  renderAdminInstance = (instance: Row): Row => ({
    ...omit(this.renderInstance(instance), ['status']),
    database_agent_template: this.databaseAgentTemplates.find((entry) => entry.uuid === instance.template_uuid) ?? null,
    template_version: instance.template_version,
    database_agent_host: this.renderDatabaseAgentHost(
      this.find(this.databaseAgentHosts, instance.database_agent_host_uuid, 'database agent host'),
    ),
    server: this.renderServerSummary(this.find(this.servers, instance.server_uuid, 'server')),
    image: instance.overrides.image ?? instance.image,
    image_override: instance.overrides.image ?? null,
    env: { ...instance.env, ...instance.overrides.env },
    env_overrides: instance.overrides.env ?? null,
    memory_override: instance.overrides.memory ?? null,
    swap_override: instance.overrides.swap ?? null,
    disk_override: instance.overrides.disk ?? null,
    io_weight_override: instance.overrides.io_weight ?? null,
    cpu_override: instance.overrides.cpu ?? null,
  });

  backupStats(backups: Row[]): Row {
    const stats = (since: number) => {
      const recent = backups.filter((backup) => backup.created >= ago(since));
      const successful = recent.filter((backup) => backup.is_successful);
      return {
        total: recent.length,
        successful: successful.length,
        successful_bytes: sum(successful.map((backup) => backup.bytes)),
        failed: recent.filter((backup) => backup.completed && !backup.is_successful).length,
        deleted: 0,
        deleted_bytes: 0,
      };
    };
    const day = 86_400_000;
    return { all_time: stats(day * 36_500), today: stats(day), week: stats(day * 7), month: stats(day * 30) };
  }
}

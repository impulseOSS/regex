import type { Database } from '../db.ts';
import { unpack } from '../archive.ts';
import { assign, secrets } from '../crud.ts';
import { AGENT_VERSION, cpu, platform, upgradeStatus, WINGS_VERSION } from '../host.ts';
import { type Context, HttpError, notFound, paginate, readFiles, Reply, type Router } from '../http.ts';
import { PANEL_VERSION } from '../sources.ts';
import { ago, DAY, GIB, HOUR, MIB, now, omit, pick, type Row, seedUuid } from '../util.ts';
import { mimeOf, createFile } from '../vfs.ts';
import { ADMIN, adminLog } from './admin-common.ts';
import { sendMail } from './auth.ts';

export function panelRoutes(router: Router) {
  settingsRoutes(router);
  statsRoutes(router);
  systemRoutes(router);
  emailRoutes(router);
  assetRoutes(router);
  extensionRoutes(router);
}

/** Which fields of a settings section only ever read back as set. */
const SECRETS: Record<string, string[]> = {
  smtp: ['username', 'password'],
  s3: ['access_key', 'secret_key'],
  turnstile: ['secret_key'],
  recaptcha: ['secret_key'],
  hcaptcha: ['secret_key'],
  friendly_captcha: ['api_key'],
  cap: ['secret_key'],
  updates: ['wings_release_token', 'db_agent_release_token'],
};

function settingsRoutes(router: Router) {
  router.get(`${ADMIN}/settings`, ({ db }) => ({ settings: db.settings }));
  router.put(`${ADMIN}/settings`, (ctx) => {
    const { settings } = ctx.db;
    for (const [section, value] of Object.entries(ctx.body)) {
      if (!(section in settings)) throw new HttpError(400, `unknown settings section ${section}`);
      if (value === null || typeof value !== 'object') {
        settings[section] = value;
        continue;
      }
      // sections with a type are replaced as a whole when that changes
      const previous = settings[section]?.type === value.type ? settings[section] : null;
      settings[section] = { ...previous, ...secrets(value, previous, SECRETS[value.type ?? section] ?? []) };
    }
    adminLog(ctx, 'settings:update', { sections: Object.keys(ctx.body) });
  });
}

function statsRoutes(router: Router) {
  router.get(`${ADMIN}/stats/general`, ({ db }) => ({
    stats: {
      users: db.users.length,
      servers: db.servers.length,
      locations: db.locations.length,
      nodes: db.nodes.length,
      nest_eggs: db.eggs.length,
      database_hosts: db.databaseHosts.length,
      backup_configurations: db.backupConfigurations.length,
      roles: db.roles.length,
    },
  }));
  router.get(`${ADMIN}/stats/backups`, ({ db }) => db.backupStats(db.backups));
}

const started = Date.now();

function systemRoutes(router: Router) {
  const SYSTEM = `${ADMIN}/system`;

  router.get(`${SYSTEM}/debug`, ({ db }) => ({ enabled: db.debug, default: true }));
  router.post(`${SYSTEM}/debug`, ({ db, body }) => {
    db.debug = body.enabled;
  });

  router.get(`${SYSTEM}/overview`, () => {
    const calls = 48_000 + Math.floor((Date.now() - started) / 100);
    const misses = Math.floor(calls * 0.07);
    const used = 6.2 * GIB;
    return {
      version: PANEL_VERSION,
      container_type: 'official',
      cpu,
      memory: {
        total_bytes: 16 * GIB,
        free_bytes: 16 * GIB - used,
        used_bytes: used,
        used_bytes_process: 164 * MIB,
      },
      cache: {
        version: '8.1.0',
        total_calls: calls,
        total_hits: calls - misses,
        total_misses: misses,
        average_hit_latency_ns: 4_200,
        average_miss_latency_ns: 912_000,
        max_call_latency_ns: 18_400_000,
        local_hits: { calls: Math.floor(calls * 0.81), average_latency_ns: 1_100 },
        remote_hits: { calls: Math.floor(calls * 0.11), average_latency_ns: 241_000 },
        coalesced_waits: { calls: Math.floor(calls * 0.01), average_latency_ns: 380_000 },
      },
      database: {
        version: '18.1',
        size_bytes: 212 * MIB,
        total_read_connections: 10,
        idle_read_connections: 8,
        total_write_connections: 10,
        idle_write_connections: 9,
      },
      ...platform,
    };
  });

  router.get(`${SYSTEM}/telemetry`, ({ db }) => {
    const count = (values: string[]) => {
      const counts: Record<string, number> = {};
      for (const value of values) counts[value] = (counts[value] ?? 0) + 1;
      return counts;
    };
    const host = (row: Row) => ({
      version: row.version,
      container_type: 'official',
      memory: { total_bytes: row.memory * MIB, free_bytes: (row.memory * MIB) / 2, used_bytes: (row.memory * MIB) / 2 },
      ...platform,
    });
    return {
      telemetry: {
        uuid: seedUuid('telemetry'),
        panel: {
          version: PANEL_VERSION,
          container_type: 'official',
          database_version: '18.1',
          cache_version: '8.1.0',
          ...platform,
        },
        resources: {
          users: { total: db.users.length, languages: count(db.users.map((user) => user.language)) },
          backups: { total: db.backups.length, disks: count(db.backups.map((backup) => backup.disk ?? 'local')) },
          servers: { total: db.servers.length },
        },
        extensions: installed,
        nodes: db.nodes.map(host),
        database_agent_hosts: db.databaseAgentHosts.map(host),
      },
    };
  });

  router.get(`${SYSTEM}/health/general`, () => ({
    local_time: now(),
    ntp_offsets: { 'pool.ntp.org': { offset_micros: 812 }, 'time.cloudflare.com': { offset_micros: -431 } },
    migrations: { total: 60, applied: 60, extensions: {} },
  }));
  router.get(`${SYSTEM}/health/nodes`, (ctx) => ({ desync_nodes: paginate(ctx, []), failed_nodes: 0 }));
  router.get(`${SYSTEM}/health/proxies`, ({ db }) => ({
    active_users: new Set(db.sessions.map((session) => session.user_uuid)).size,
    suspicious_ips: [],
  }));

  const information = () => ({
    panel_version: PANEL_VERSION,
    latest_panel_version: PANEL_VERSION,
    latest_wings_version: WINGS_VERSION,
    latest_db_agent_version: AGENT_VERSION,
    extensions: Object.fromEntries(installed.map((entry) => [entry.package_name, { type: 'no_update' }])),
  });
  router.get(`${SYSTEM}/updates`, () => ({ update_information: information() }));
  router.post(`${SYSTEM}/updates/recheck`, () => ({ update_information: information() }));
  router.get(`${SYSTEM}/updates/history`, () => ({
    version_history: { panel: [{ version: PANEL_VERSION, timestamp: ago(12 * DAY + 3 * HOUR) }], extensions: {} },
  }));
  router.get(`${SYSTEM}/updates/nodes`, (ctx) => {
    const { db } = ctx;
    const outdated = db.nodes
      .map((node) => ({ node: db.renderNode(node), ...upgradeStatus(node, WINGS_VERSION) }))
      .filter((entry) => entry.update_available);
    return { outdated_nodes: paginate(ctx, outdated), failed_nodes: 0 };
  });
  router.get(`${SYSTEM}/updates/database-agent-hosts`, (ctx) => {
    const { db } = ctx;
    const outdated = db.databaseAgentHosts
      .map((host) => ({
        database_agent_host: db.renderDatabaseAgentHost(host),
        ...upgradeStatus(host, AGENT_VERSION),
      }))
      .filter((entry) => entry.update_available);
    return { outdated_database_agent_hosts: paginate(ctx, outdated), failed_database_agent_hosts: 0 };
  });
}

// emails

const SAMPLE_TOKEN = 'b4c2d7e9f1a3';

/** What the panel fills into the preview of any template. */
const previewContext = ({ settings }: Database, language: string): Row => ({
  settings,
  language,
  user: { username: 'johndoe', email: 'johndoe@example.com', name_first: 'John', name_last: 'Doe' },
  server: { name: 'My Server', uuid_short: '1a2b3c4d' },
  team: { name: 'My Team' },
  email: 'johndoe@example.com',
  code: '428613',
  ip: '203.0.113.42',
  user_agent: 'Mozilla/5.0 (X11; Linux x86_64; rv:145.0) Gecko/20100101 Firefox/145.0',
  reset_link: `${settings.app.url}/auth/reset-password?token=${SAMPLE_TOKEN}`,
  verification_link: `${settings.app.url}/auth/verify-email?token=${SAMPLE_TOKEN}`,
  server_link: `${settings.app.url}/server/1a2b3c4d`,
  teams_link: `${settings.app.url}/account/teams`,
  sessions_link: `${settings.app.url}/account/sessions`,
});

/** Fills in `{{ path.to.value }}`, anything more of the template language is left as it is. */
const fill = (template: string, context: Row): string =>
  template.replace(/\{\{-?\s*([\w.]+)\s*-?\}\}/g, (_, path: string) => {
    const value = path.split('.').reduce<any>((parent, key) => parent?.[key], context);
    return value == null || typeof value === 'object' ? '' : String(value);
  });

function emailRoutes(router: Router) {
  const EMAIL = `${ADMIN}/system/email`;
  const TEMPLATES = `${EMAIL}/templates`;

  const templateOf = ({ db, params }: Context): Row => {
    const template = db.email.templates.find((entry) => entry.identifier === params.identifier);
    if (!template) throw notFound('email template');
    return template;
  };

  router.post(`${EMAIL}/test`, (ctx) => {
    sendMail(ctx.body.email, 'this is a test email');
    adminLog(ctx, 'email:connection-test', { email: ctx.body.email });
  });
  router.get(TEMPLATES, ({ db }) => ({
    email_templates: db.email.templates.map((template) => pick(template, ['identifier', 'available_variables'])),
  }));
  router.get(`${TEMPLATES}/:identifier`, (ctx) => ({ email_template: omit(templateOf(ctx), ['identifier']) }));
  router.put(`${TEMPLATES}/:identifier`, (ctx) => {
    assign(templateOf(ctx), pick(ctx.body, ['subject', 'content', 'enabled']));
    adminLog(ctx, 'email:templates.update', { identifier: ctx.params.identifier });
  });
  router.post(`${TEMPLATES}/:identifier/preview`, (ctx) => {
    const { db, body } = ctx;
    const template = templateOf(ctx);
    const context = previewContext(db, body.language);
    const vars: Row = {};
    for (const variable of db.email.variables) {
      if (variable.template_identifier !== null && variable.template_identifier !== template.identifier) continue;
      const translation = variable.value_translations[body.language] ?? variable.value;
      const fallback = variable.default_translations[body.language] ?? variable.default_value;
      vars[variable.name] = fill(translation ?? fallback ?? '', context);
    }
    const subject = fill(body.subject ?? template.subject ?? template.default_subject, { ...context, vars });
    const content = body.content ?? template.content ?? template.default_content;
    return { subject, body: fill(content, { ...context, vars, subject }) };
  });

  // variables are either shared by all templates or belong to one of them
  for (const path of [`${EMAIL}/variables`, `${TEMPLATES}/:identifier/variables`]) {
    const list = (ctx: Context) => {
      const identifier = ctx.params.identifier ? templateOf(ctx).identifier : null;
      return ctx.db.email.variables.filter((variable) => variable.template_identifier === identifier);
    };
    const find = (ctx: Context) => {
      const variable = list(ctx).find((entry) => entry.name === ctx.params.name);
      if (!variable) throw notFound('email variable');
      return variable;
    };
    const log = (ctx: Context, action: string, name: string) =>
      adminLog(ctx, `email:variables.${action}`, { template_identifier: ctx.params.identifier ?? null, name });

    router.get(path, (ctx) => ({ email_variables: list(ctx) }));
    router.post(path, (ctx) => {
      if (list(ctx).some((entry) => entry.name === ctx.body.name)) {
        throw new HttpError(409, 'email variable with name already exists');
      }
      ctx.db.email.variables.push({
        template_identifier: ctx.params.identifier ?? null,
        system: false,
        default_value: null,
        default_translations: {},
        value_translations: {},
        ...ctx.body,
      });
      log(ctx, 'create', ctx.body.name);
    });
    router.put(`${path}/:name`, (ctx) => {
      const variable = find(ctx);
      if (!variable.system && ctx.body.value === null) {
        throw new HttpError(400, 'custom email variables must have a value');
      }
      assign(variable, pick(ctx.body, ['value', 'value_translations']));
      log(ctx, 'update', variable.name);
    });
    router.delete(`${path}/:name`, (ctx) => {
      const variable = find(ctx);
      // a system variable goes back to its default instead
      if (variable.system) Object.assign(variable, { value: null, value_translations: {} });
      else ctx.db.email.variables.splice(ctx.db.email.variables.indexOf(variable), 1);
      log(ctx, 'delete', variable.name);
    });
  }
}

// assets

function assetRoutes(router: Router) {
  const directoryOf = (value: string | null | undefined): string => {
    const directory = (value ?? '').replace(/^\/+|\/+$/g, '');
    if (directory.includes('..')) throw new HttpError(400, 'invalid directory path');
    return directory;
  };
  const inside = (directory: string) => (asset: Row) => !directory || asset.name.startsWith(`${directory}/`);
  const render = (ctx: Context) => (asset: Row) => ({
    ...pick(asset, ['name', 'created']),
    url: `${ctx.origin}/assets/${asset.name.split('/').map(encodeURIComponent).join('/')}`,
    size: asset.content.length,
    is_directory: false,
  });

  router.get(`${ADMIN}/assets`, (ctx) => {
    const directory = directoryOf(ctx.query.get('directory'));
    const files: Row[] = [];
    const directories = new Map<string, Row>();
    for (const asset of ctx.db.assets.filter(inside(directory))) {
      const [name, ...rest] = asset.name.slice(directory ? directory.length + 1 : 0).split('/');
      if (rest.length === 0) {
        files.push(render(ctx)(asset));
        continue;
      }
      const path = directory ? `${directory}/${name}` : name;
      directories.set(path, { name: path, url: '', size: 0, is_directory: true, created: asset.created });
    }
    const byName = (a: Row, b: Row) => a.name.localeCompare(b.name);
    return { assets: paginate(ctx, [...Array.from(directories.values()).sort(byName), ...files.sort(byName)]) };
  });
  router.put(`${ADMIN}/assets`, async (ctx) => {
    const directory = directoryOf(ctx.query.get('directory'));
    const assets = (await readFiles(ctx)).map((file): Row => {
      const base = file.name.split(/[/\\]/).pop();
      if (!base || base.includes('..')) throw new HttpError(400, 'invalid file name');
      return { name: directory ? `${directory}/${base}` : base, content: file.content, created: now() };
    });
    for (const asset of assets) {
      ctx.db.assets = ctx.db.assets.filter((entry) => entry.name !== asset.name);
      ctx.db.assets.push(asset);
      adminLog(ctx, 'asset:upload', { name: asset.name, size: asset.content.length });
    }
    return { assets: assets.map(render(ctx)) };
  });
  router.post(`${ADMIN}/assets/search`, (ctx) => {
    const search = ctx.body.search.toLowerCase();
    const matching = ctx.db.assets
      .filter(inside(directoryOf(ctx.body.directory)))
      .filter((asset) => asset.name.toLowerCase().includes(search));
    return { assets: matching.slice(0, ctx.body.per_page ?? 25).map(render(ctx)) };
  });
  router.post(`${ADMIN}/assets/delete`, (ctx) => {
    const names = (ctx.body.names as string[]).map(directoryOf).filter(Boolean);
    ctx.db.assets = ctx.db.assets.filter((asset) =>
      names.every((name) => asset.name !== name && !asset.name.startsWith(`${name}/`)),
    );
    adminLog(ctx, 'assets:delete', { names });
    return { deleted: names.length };
  });

  router.get(
    '/assets/*path',
    ({ db, params }) => {
      const asset = db.assets.find((entry) => entry.name === params.path);
      if (!asset) return new Reply(null, {}, 404);
      return new Reply(asset.content, { 'Content-Type': mimeOf(asset.name, createFile(asset.content)) });
    },
    { guest: true },
  );
}

// extensions

const installed: Row[] = [];
let pending: Row[] = [];
let removed: Row[] = [];

/** Runs no build at all, it only walks through the phases one would have. */
class Build {
  id = 0;
  phases: Row[] = [];
  log = '';
  startedAt: string | null = null;
  finishedAt: string | null = null;
  state: Row = { type: 'idle' };
  timer: NodeJS.Timeout | undefined;

  start(): number {
    if (this.running) throw new HttpError(409, 'a build is already running');
    const total = pending.length;
    this.id++;
    this.log = '';
    this.startedAt = now();
    this.finishedAt = null;
    this.phases = [
      { type: 'preparing' },
      { type: 'clearing' },
      ...pending.map((_, index) => ({ type: 'adding', done: index + 1, total })),
      { type: 'resync' },
      { type: 'staging_translations' },
      { type: 'building' },
      { type: 'verifying' },
      { type: 'installing' },
    ];
    this.state = { type: 'queued' };
    this.schedule();
    return this.id;
  }

  get running() {
    return this.state.type === 'queued' || this.state.type === 'building';
  }

  cancel(): number {
    if (!this.running) throw new HttpError(409, 'no build is running');
    this.write('build cancelled');
    this.finish('failed');
    return this.id;
  }

  private write(line: string) {
    this.log += `${line}\n`;
  }

  private finish(type: 'succeeded' | 'failed') {
    clearTimeout(this.timer);
    this.state = { type };
    this.finishedAt = now();
  }

  private schedule() {
    this.timer = setTimeout(() => {
      const phase = this.phases.shift();
      if (phase) {
        this.state = { type: 'building', phase };
        this.write(`==> ${phase.type.replaceAll('_', ' ')}`);
        if (phase.type === 'building') this.write('mock backend: nothing is compiled, the panel stays as it is');
        this.schedule();
        return;
      }
      for (const extension of [...removed, ...pending]) {
        const index = installed.findIndex((entry) => entry.package_name === extension.package_name);
        if (index !== -1) installed.splice(index, 1);
      }
      installed.push(...pending);
      pending = [];
      removed = [];
      this.write('build finished');
      this.finish('succeeded');
    }, 1200);
    this.timer.unref();
  }
}

/** Reads the few values the panel shows, which does not take a complete toml parser. */
function readExtension(archive: Buffer): Row {
  let files: Map<string, string>;
  try {
    files = new Map(unpack(archive, 'extension.zip').map((entry) => [entry.path, entry.content.toString()]));
  } catch {
    throw new HttpError(400, 'failed to process extension archive: not a zip file');
  }
  const metadata = files.get('Metadata.toml');
  const cargo = files.get('backend/Cargo.toml');
  if (!metadata || !cargo) {
    throw new HttpError(400, 'failed to process extension archive: unable to find `Metadata.toml`');
  }

  const value = (source: string, key: string): string | null => {
    const match = new RegExp(
      `^${key}\\s*=\\s*(?:"""([\\s\\S]*?)"""|'''([\\s\\S]*?)'''|"((?:[^"\\\\]|\\\\.)*)"|'([^']*)')`,
      'm',
    ).exec(source);
    return match ? (match[1] ?? match[2] ?? match[3]?.replace(/\\(.)/g, '$1') ?? match[4]).trim() : null;
  };
  const name = value(metadata, 'package_name');
  if (!name) throw new HttpError(400, 'failed to process extension archive: `package_name` is missing');
  const authors = /^authors\s*=\s*\[([^\]]*)\]/m.exec(cargo)?.[1] ?? '';

  return {
    package_name: name,
    metadata_toml: {
      package_name: name,
      name: value(metadata, 'name') ?? name,
      panel_version: value(metadata, 'panel_version') ?? '*',
      license_text: value(metadata, 'license_text'),
    },
    description: value(cargo, 'description') ?? '',
    authors: Array.from(authors.matchAll(/"([^"]*)"/g), ([, author]) => author),
    version: value(cargo, 'version') ?? '0.0.0',
  };
}

function extensionRoutes(router: Router) {
  const EXTENSIONS = `${ADMIN}/extensions`;
  const MANAGE = `${EXTENSIONS}/manage`;
  const build = new Build();
  // disabling an extension only takes effect once the panel restarts
  let disabled: string[] = [];

  router.get(EXTENSIONS, ({ db }) => ({
    extensions: installed,
    disabled,
    pending_disabled: db.disabledExtensions,
    failed: {},
    management_disabled: false,
  }));
  router.patch(`${EXTENSIONS}/:name`, (ctx) => {
    const { db, params, body } = ctx;
    if (!installed.some((extension) => extension.package_name === params.name)) throw notFound('extension');
    db.disabledExtensions = db.disabledExtensions.filter((name) => name !== params.name);
    if (!body.enabled) db.disabledExtensions.push(params.name);
    adminLog(ctx, 'extension:toggle', { package_name: params.name, enabled: body.enabled });
    return { pending_restart: disabled.includes(params.name) === body.enabled };
  });

  router.get(`${MANAGE}/status`, () => ({
    is_building: build.running,
    running_panel_version: PANEL_VERSION,
    supervisor: {
      state: build.state,
      panel_version: PANEL_VERSION,
      cache_key: 'mock',
      bin_name: 'panel-rs',
      build_id: build.id || null,
      started_at: build.startedAt,
      finished_at: build.finishedAt,
      exit_code: build.state.type === 'succeeded' ? 0 : null,
      failure_reason: build.state.type === 'failed' ? 'cancelled' : null,
      failed_extensions: [],
      log_len: build.log.length,
    },
    pending_extensions: pending,
    removed_extensions: removed,
  }));
  router.put(`${MANAGE}/add`, (ctx) => {
    const extension = readExtension(ctx.raw);
    if (extension.metadata_toml.license_text && ctx.query.get('accept_license') !== 'true') {
      return { extension, needs_license_acceptance: true };
    }
    const others = (entry: Row) => entry.package_name !== extension.package_name;
    pending = [...pending.filter(others), extension];
    removed = removed.filter(others);
    adminLog(ctx, 'extension:upload', pick(extension, ['package_name', 'version', 'authors']));
    return { extension, needs_license_acceptance: false };
  });
  router.delete(`${MANAGE}/:name`, (ctx) => {
    const { name } = ctx.params;
    const current = installed.find((extension) => extension.package_name === name);
    const uploaded = pending.some((extension) => extension.package_name === name);
    if (!current && !uploaded) throw notFound('extension');
    pending = pending.filter((extension) => extension.package_name !== name);
    if (current && !removed.includes(current)) removed.push(current);
    adminLog(ctx, 'extension:delete', { package_name: name });
  });
  router.post(`${MANAGE}/rebuild`, (ctx) => {
    adminLog(ctx, 'extension:rebuild');
    return { build_id: build.start() };
  });
  router.post(`${MANAGE}/rebuild/cancel`, (ctx) => {
    adminLog(ctx, 'extension:rebuild.cancel');
    return { build_id: build.cancel() };
  });
  router.get(`${MANAGE}/logs`, ({ query }) => {
    if (build.id === 0) throw notFound('build');
    const offset = Number(query.get('from_offset')) || 0;
    // the end of what there is so far, the panel polls again for more
    return { offset: build.log.length, data: build.log.slice(offset), eof: true };
  });
  router.post(`${MANAGE}/restart`, ({ db }) => {
    disabled = [...db.disabledExtensions];
  });
}

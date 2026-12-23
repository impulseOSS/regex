import { createHash } from 'node:crypto';
import {
  checkTotp,
  createRecoveryCodes,
  createTotpSecret,
  creationOptions,
  logout,
  requireReauthentication,
} from '../auth.ts';
import { assign } from '../crud.ts';
import { type Context, HttpError, notFound, paginate, type Router } from '../http.ts';
import { ago, clone, DAY, now, omit, pick, type Row, removeWhere, reorder, token, uuid } from '../util.ts';

const BASE = '/api/client/account';

/** Finds one of the user's own rows. */
function own(list: Row[], { user, params }: Context, what: string): Row {
  const row = list.find((entry) => entry.uuid === params.id && entry.user_uuid === user.uuid);
  if (!row) throw notFound(what);
  return row;
}

const mine = (list: Row[], { user }: Context) => list.filter((entry) => entry.user_uuid === user.uuid);
const render = (row: Row) => omit(row, ['user_uuid', 'key']);

/** `<prefix>_` and 16 characters are shown, the rest is only revealed once. */
export function createKey(prefix: string): Row {
  const key = `${prefix}_${token(36).replace(/[^\w]/g, 'x')}`;
  return { key, key_start: key.slice(0, 16) };
}

const fingerprint = (key: string) => `SHA256:${createHash('sha256').update(key).digest('base64').replace(/=+$/, '')}`;

export function accountRoutes(router: Router) {
  router.get('/api/client/permissions', ({ db }) => db.permissions);

  router.get(BASE, ({ db, user }) => ({ user: db.renderFullUser(user) }));
  router.patch(BASE, ({ db, user, body }) => {
    if (body.username && db.users.some((entry) => entry !== user && entry.username === body.username)) {
      throw new HttpError(409, 'user with username already exists');
    }
    assign(user, pick(body, ['username', 'name_first', 'name_last', 'language']));
    db.log({ scope: 'user' }, user, 'user:account.update', body);
  });
  router.delete(BASE, (ctx) => {
    requireReauthentication(ctx, 'full');
    ctx.db.deleteUser(ctx.user);
    logout(ctx);
  });
  router.get(`${BASE}/activity`, (ctx) => ({
    activities: paginate(ctx, ctx.db.activity('user', ctx.user.uuid), ctx.db.renderActivity),
  }));

  router.put(`${BASE}/avatar`, ({ db, user, raw, headers }) => {
    const type = headers['content-type'] ?? 'application/octet-stream';
    if (!type.startsWith('image/')) throw new HttpError(400, 'the avatar must be an image');
    const file = `${uuid()}.webp`;
    db.avatars.set(file, { type, body: raw });
    user.avatar = `/avatars/${file}`;
    return { avatar: user.avatar };
  });
  router.delete(`${BASE}/avatar`, ({ db, user }) => {
    db.avatars.delete(user.avatar?.split('/').pop());
    user.avatar = null;
  });

  router.put(`${BASE}/password`, (ctx) => {
    requireReauthentication(ctx, 'full');
    ctx.user.password = ctx.body.new_password;
    ctx.db.log({ scope: 'user' }, ctx.user, 'user:account.password-changed');
  });
  router.put(`${BASE}/password-login`, (ctx) => {
    requireReauthentication(ctx, 'full');
    ctx.user.password_login_disabled = ctx.body.disabled;
  });

  // two factor

  router.get(`${BASE}/two-factor`, ({ db, user }) => {
    if (user.totp_secret !== null) throw new HttpError(409, 'two-factor authentication is already enabled');
    user.pending_totp_secret = createTotpSecret();
    const issuer = encodeURIComponent(db.settings.app.name);
    return {
      secret: user.pending_totp_secret,
      otp_url: `otpauth://totp/${issuer}:${encodeURIComponent(user.username)}?secret=${user.pending_totp_secret}&issuer=${issuer}`,
    };
  });
  router.post(`${BASE}/two-factor`, (ctx) => {
    requireReauthentication(ctx, 'full');
    const { user, body } = ctx;
    if (!checkTotp(user.pending_totp_secret ?? null, body.code)) throw new HttpError(400, 'invalid confirmation code');
    user.totp_secret = user.pending_totp_secret;
    delete user.pending_totp_secret;
    user.recovery_codes = createRecoveryCodes();
    return { recovery_codes: user.recovery_codes };
  });
  router.delete(`${BASE}/two-factor`, (ctx) => {
    requireReauthentication(ctx, 'full');
    ctx.user.totp_secret = null;
    if (!ctx.user.email_two_factor_enabled) ctx.user.recovery_codes = [];
  });
  router.post(`${BASE}/two-factor/email`, (ctx) => {
    requireReauthentication(ctx, 'full');
    const { user } = ctx;
    user.email_two_factor_enabled = true;
    const created = user.recovery_codes.length === 0;
    if (created) user.recovery_codes = createRecoveryCodes();
    return { recovery_codes: created ? user.recovery_codes : [] };
  });
  router.delete(`${BASE}/two-factor/email`, (ctx) => {
    requireReauthentication(ctx, 'full');
    ctx.user.email_two_factor_enabled = false;
    if (ctx.user.totp_secret === null) ctx.user.recovery_codes = [];
  });

  // api keys

  const KEYS = `${BASE}/api-keys`;
  router.get(KEYS, (ctx) => ({ api_keys: paginate(ctx, mine(ctx.db.apiKeys, ctx), render) }));
  router.get(`${KEYS}/identifier/:identifier`, (ctx) => {
    const key = mine(ctx.db.apiKeys, ctx).find((entry) => entry.key_start === ctx.params.identifier);
    if (!key) throw notFound('api key');
    return { api_key: render(key) };
  });
  const createApiKey = ({ db, user }: Context, body: Row): Row => {
    const key: Row = {
      uuid: uuid(),
      user_uuid: user.uuid,
      ...createKey('c7u'),
      allowed_ips: [],
      enabled: true,
      user_permissions: [],
      server_permissions: [],
      admin_permissions: [],
      unrestricted_admin: false,
      expires: null,
      last_used: null,
      ...body,
      created: now(),
    };
    db.apiKeys.unshift(key);
    db.log({ scope: 'user' }, user, 'user:api-key.create', pick(key, ['uuid', 'name']));
    return { api_key: render(key), key: key.key };
  };
  router.post(KEYS, (ctx) => {
    requireReauthentication(ctx, 'any');
    return createApiKey(ctx, ctx.body);
  });
  router.post(`${KEYS}/:id/duplicate`, (ctx) => {
    requireReauthentication(ctx, 'any');
    const source = own(ctx.db.apiKeys, ctx, 'api key');
    return createApiKey(ctx, {
      ...omit(clone(source), ['uuid', 'key', 'key_start', 'created', 'last_used']),
      name: ctx.body.name,
    });
  });
  router.post(`${KEYS}/:id/recreate`, (ctx) => {
    requireReauthentication(ctx, 'any');
    const key = own(ctx.db.apiKeys, ctx, 'api key');
    Object.assign(key, createKey('c7u'));
    return { key: key.key };
  });
  router.patch(`${KEYS}/:id`, (ctx) => assign(own(ctx.db.apiKeys, ctx, 'api key'), ctx.body));
  router.delete(`${KEYS}/:id`, (ctx) => {
    const key = own(ctx.db.apiKeys, ctx, 'api key');
    ctx.db.apiKeys.splice(ctx.db.apiKeys.indexOf(key), 1);
    ctx.db.log({ scope: 'user' }, ctx.user, 'user:api-key.delete', pick(key, ['uuid', 'name']));
  });

  // command snippets

  const SNIPPETS = `${BASE}/command-snippets`;
  router.get(SNIPPETS, (ctx) => ({ command_snippets: paginate(ctx, mine(ctx.db.commandSnippets, ctx), render) }));
  const createSnippet = ({ db, user }: Context, body: Row): Row => {
    const snippet = { ...body, uuid: uuid(), user_uuid: user.uuid, created: now() };
    db.commandSnippets.push(snippet);
    return { command_snippet: render(snippet) };
  };
  router.post(SNIPPETS, (ctx) => createSnippet(ctx, ctx.body));
  router.post(`${SNIPPETS}/:id/duplicate`, (ctx) =>
    createSnippet(ctx, { ...clone(own(ctx.db.commandSnippets, ctx, 'command snippet')), name: ctx.body.name }),
  );
  router.patch(`${SNIPPETS}/:id`, (ctx) => assign(own(ctx.db.commandSnippets, ctx, 'command snippet'), ctx.body));
  router.delete(`${SNIPPETS}/:id`, (ctx) => {
    const snippet = own(ctx.db.commandSnippets, ctx, 'command snippet');
    ctx.db.commandSnippets.splice(ctx.db.commandSnippets.indexOf(snippet), 1);
  });

  // oauth links

  router.get(`${BASE}/oauth-links`, (ctx) => ({
    oauth_links: paginate(ctx, mine(ctx.db.oauthLinks, ctx), (link) => ({
      ...pick(link, ['uuid', 'identifier', 'last_used', 'created']),
      oauth_provider: ctx.db.renderOAuthProvider(
        ctx.db.find(ctx.db.oauthProviders, link.oauth_provider_uuid, 'oauth provider'),
      ),
    })),
  }));
  router.get(`${BASE}/oauth-links/providers`, ({ db }) => ({
    oauth_providers: db.oauthProviders
      .filter((provider) => provider.enabled && provider.link_viewable && !provider.login_only)
      .map(db.renderOAuthProvider),
  }));
  router.delete(`${BASE}/oauth-links/:id`, (ctx) => {
    requireReauthentication(ctx, 'full');
    const link = own(ctx.db.oauthLinks, ctx, 'oauth link');
    ctx.db.oauthLinks.splice(ctx.db.oauthLinks.indexOf(link), 1);
  });

  // security keys

  const SECURITY = `${BASE}/security-keys`;
  router.get(SECURITY, (ctx) => ({
    security_keys: paginate(
      ctx,
      mine(ctx.db.securityKeys, ctx).filter((key) => key.credential_id),
      render,
    ),
  }));
  router.post(SECURITY, (ctx) => {
    requireReauthentication(ctx, 'full');
    const { db, user, body } = ctx;
    // a key without a credential is an abandoned attempt
    removeWhere(db.securityKeys, (key) => key.user_uuid === user.uuid && !key.credential_id);
    const key = {
      uuid: uuid(),
      user_uuid: user.uuid,
      name: body.name,
      credential_id: '',
      last_used: null,
      created: now(),
    };
    db.securityKeys.push(key);
    return { security_key: render(key), options: creationOptions(ctx, body.allow_usernameless_login) };
  });
  router.post(`${SECURITY}/:id/challenge`, (ctx) => {
    const key = own(ctx.db.securityKeys, ctx, 'security key');
    key.credential_id = ctx.body.public_key_credential.id;
    return { credential_id: key.credential_id };
  });
  router.patch(`${SECURITY}/:id`, (ctx) => assign(own(ctx.db.securityKeys, ctx, 'security key'), ctx.body));
  router.delete(`${SECURITY}/:id`, (ctx) => {
    requireReauthentication(ctx, 'full');
    const key = own(ctx.db.securityKeys, ctx, 'security key');
    ctx.db.securityKeys.splice(ctx.db.securityKeys.indexOf(key), 1);
  });

  // sessions and settings

  router.get(`${BASE}/sessions`, (ctx) => ({
    sessions: paginate(ctx, mine(ctx.db.sessions, ctx), (session) => ({
      ...render(session),
      is_using: session.uuid === ctx.session?.uuid,
    })),
  }));
  router.delete(`${BASE}/sessions`, (ctx) => ({
    deleted: removeWhere(
      ctx.db.sessions,
      (session) => session.user_uuid === ctx.user.uuid && session.uuid !== ctx.session?.uuid,
    ).length,
  }));
  router.delete(`${BASE}/sessions/:id`, (ctx) => {
    const session = own(ctx.db.sessions, ctx, 'session');
    ctx.db.sessions.splice(ctx.db.sessions.indexOf(session), 1);
  });

  router.get(`${BASE}/settings`, ({ db, user }) => ({ settings: db.userSettings.get(user.uuid) ?? {} }));
  router.patch(`${BASE}/settings`, ({ db, user, body }) => {
    const settings = { ...db.userSettings.get(user.uuid), ...body.settings };
    // null removes a setting
    db.userSettings.set(user.uuid, Object.fromEntries(Object.entries(settings).filter(([, value]) => value !== null)));
  });

  // ssh keys

  const SSH = `${BASE}/ssh-keys`;
  const createSshKey = ({ db, user }: Context, name: string, publicKey: string): Row => {
    if (!/^(ssh-(rsa|ed25519|dss)|ecdsa-sha2-\S+|sk-\S+) [\w+/=]+/.test(publicKey)) {
      throw new HttpError(400, 'invalid public key');
    }
    const key = {
      uuid: uuid(),
      user_uuid: user.uuid,
      name,
      fingerprint: fingerprint(publicKey.split(' ')[1]),
      created: now(),
    };
    if (db.sshKeys.some((entry) => entry.user_uuid === user.uuid && entry.fingerprint === key.fingerprint)) {
      throw new HttpError(409, 'ssh key already exists');
    }
    db.sshKeys.push(key);
    return render(key);
  };
  router.get(SSH, (ctx) => ({ ssh_keys: paginate(ctx, mine(ctx.db.sshKeys, ctx), render) }));
  router.post(SSH, (ctx) => {
    requireReauthentication(ctx, 'any');
    return { ssh_key: createSshKey(ctx, ctx.body.name, ctx.body.public_key) };
  });
  router.post(`${SSH}/import`, (ctx) => {
    requireReauthentication(ctx, 'any');
    const { provider, username } = ctx.body;
    const content = Buffer.from(`${provider}:${username}`).toString('base64');
    return { ssh_keys: [createSshKey(ctx, `${username} (${provider})`, `ssh-ed25519 ${content}`)] };
  });
  router.patch(`${SSH}/:id`, (ctx) => assign(own(ctx.db.sshKeys, ctx, 'ssh key'), ctx.body));
  router.delete(`${SSH}/:id`, (ctx) => {
    const key = own(ctx.db.sshKeys, ctx, 'ssh key');
    ctx.db.sshKeys.splice(ctx.db.sshKeys.indexOf(key), 1);
  });

  // server groups

  const GROUPS = '/api/client/servers/groups';
  router.get(GROUPS, (ctx) => ({
    server_groups: mine(ctx.db.serverGroups, ctx)
      .sort((a, b) => a.order - b.order)
      .map(render),
  }));
  router.post(GROUPS, (ctx) => {
    const { db, user, body } = ctx;
    const group = {
      uuid: uuid(),
      user_uuid: user.uuid,
      name: body.name,
      order: mine(db.serverGroups, ctx).length + 1,
      server_order: body.server_order ?? [],
      created: now(),
    };
    db.serverGroups.push(group);
    return { server_group: render(group) };
  });
  router.put(`${GROUPS}/order`, (ctx) => reorder(mine(ctx.db.serverGroups, ctx), ctx.body.server_group_order));
  router.get(`${GROUPS}/:id`, (ctx) => {
    const { db, user } = ctx;
    const group = own(db.serverGroups, ctx, 'server group');
    const servers = (group.server_order as string[])
      .map((id) => db.servers.find((server) => server.uuid === id))
      .filter((server): server is Row => !!server && db.access(server, user) !== null);
    return { servers: paginate(ctx, servers, (server) => db.renderServer(server, user)) };
  });
  router.patch(`${GROUPS}/:id`, (ctx) => assign(own(ctx.db.serverGroups, ctx, 'server group'), ctx.body));
  router.delete(`${GROUPS}/:id`, (ctx) => {
    const group = own(ctx.db.serverGroups, ctx, 'server group');
    ctx.db.serverGroups.splice(ctx.db.serverGroups.indexOf(group), 1);
  });
}

const EXPIRED = 7 * DAY;

/** Team invitations nobody accepted are not shown forever. */
const isCurrentMember = (member: Row) => member.accepted !== null || member.created > ago(EXPIRED);

export function teamRoutes(router: Router) {
  const TEAMS = '/api/client/teams';

  const membership = ({ db, user, params }: Context) =>
    db.teamMembers.find((member) => member.team_uuid === params.team && member.user_uuid === user.uuid);
  /** A team the user belongs to. `manage` names what they have to be allowed to change. */
  const team = (ctx: Context, manage?: 'owner' | 'members' | 'presets'): Row => {
    const { db, user, params } = ctx;
    const row = db.find(db.teams, params.team, 'team');
    const member = membership(ctx);
    const owner = row.owner_uuid === user.uuid || user.admin;
    if (!owner && !member) throw notFound('team');
    if (manage && !owner && !(manage !== 'owner' && member?.management.includes(manage))) {
      throw new HttpError(403, 'you are not allowed to manage this team');
    }
    return row;
  };
  const log = ({ db, user, params }: Context, event: string, data: Row = {}) =>
    db.log({ scope: 'team', target: params.team }, user, `team:${event}`, data);

  router.get(TEAMS, (ctx) => {
    const { db, user } = ctx;
    const teams = db.teams.filter(
      ({ uuid: id, owner_uuid }) =>
        owner_uuid === user.uuid ||
        db.teamMembers.some((member) => member.team_uuid === id && member.user_uuid === user.uuid),
    );
    return { teams: paginate(ctx, teams, (row) => db.renderTeam(row, user)) };
  });
  router.get(`${TEAMS}/counts`, ({ db }) => ({ teams: db.teamCounts(db.teams) }));
  router.post(TEAMS, (ctx) => {
    const { db, user, body } = ctx;
    const row = db.createTeam(body, user);
    return { team: db.renderTeam(row, user) };
  });
  router.get(`${TEAMS}/:team`, (ctx) => ({ team: ctx.db.renderTeam(team(ctx), ctx.user) }));
  router.patch(`${TEAMS}/:team`, (ctx) => {
    assign(team(ctx, 'owner'), pick(ctx.body, ['name', 'description']));
    log(ctx, 'update', ctx.body);
  });
  router.delete(`${TEAMS}/:team`, (ctx) => {
    const row = team(ctx, 'owner');
    if (!ctx.body.force && ctx.db.servers.some((server) => server.team_uuid === row.uuid)) {
      throw new HttpError(409, 'team has servers, cannot be deleted');
    }
    ctx.db.deleteTeam(row);
  });
  router.get(`${TEAMS}/:team/activity`, (ctx) => ({
    activities: paginate(ctx, ctx.db.activity('team', team(ctx).uuid), ctx.db.renderActivity),
  }));

  router.post(`${TEAMS}/:team/membership/accept`, (ctx) => {
    const member = membership(ctx);
    if (!member) throw notFound('invite');
    member.accepted ??= now();
  });
  router.delete(`${TEAMS}/:team/membership`, (ctx) => {
    const { db } = ctx;
    const member = membership(ctx);
    if (!member) throw notFound('membership');
    db.teamMembers.splice(db.teamMembers.indexOf(member), 1);
  });

  router.get(`${TEAMS}/:team/members`, (ctx) => {
    const { db } = ctx;
    const row = team(ctx);
    const members = db.teamMembers.filter((member) => member.team_uuid === row.uuid && isCurrentMember(member));
    return { members: paginate(ctx, members, db.renderMember, (member) => JSON.stringify(db.renderMember(member))) };
  });
  router.post(`${TEAMS}/:team/members`, (ctx) => {
    const { db, body, user } = ctx;
    const row = team(ctx, 'members');
    const invited = db.users.find((entry) => entry.email.toLowerCase() === body.email.toLowerCase());
    if (!invited) throw notFound('user');
    const member = db.addTeamMember(row, invited, body, user);
    log(ctx, 'member.create', { email: body.email });
    return { member: db.renderMember(member) };
  });
  const teamMember = ({ db, params }: Context) => {
    const member = db.teamMembers.find((entry) => entry.team_uuid === params.team && entry.user_uuid === params.user);
    if (!member) throw notFound('member');
    return member;
  };
  router.patch(`${TEAMS}/:team/members/:user`, (ctx) => {
    team(ctx, 'members');
    assign(teamMember(ctx), pick(ctx.body, ['preset_uuid', 'management']));
    log(ctx, 'member.update');
  });
  router.delete(`${TEAMS}/:team/members/:user`, (ctx) => {
    team(ctx, 'members');
    ctx.db.teamMembers.splice(ctx.db.teamMembers.indexOf(teamMember(ctx)), 1);
    log(ctx, 'member.delete');
  });

  const presets = ({ db, params }: Context) => db.teamPresets.filter((preset) => preset.team_uuid === params.team);
  const createPreset = (ctx: Context, body: Row) => {
    const preset = { ...body, uuid: uuid(), team_uuid: ctx.params.team, created: now() };
    ctx.db.teamPresets.push(preset);
    log(ctx, 'preset.create', { name: (preset as Row).name });
    return { preset: ctx.db.renderPreset(preset) };
  };
  router.get(`${TEAMS}/:team/presets`, (ctx) => {
    team(ctx);
    return { presets: paginate(ctx, presets(ctx), ctx.db.renderPreset) };
  });
  router.post(`${TEAMS}/:team/presets`, (ctx) => {
    team(ctx, 'presets');
    return createPreset(ctx, ctx.body);
  });
  router.post(`${TEAMS}/:team/presets/:preset/duplicate`, (ctx) => {
    team(ctx, 'presets');
    const preset = ctx.db.find(presets(ctx), ctx.params.preset, 'preset');
    return createPreset(ctx, { ...clone(preset), name: ctx.body.name });
  });
  router.patch(`${TEAMS}/:team/presets/:preset`, (ctx) => {
    team(ctx, 'presets');
    assign(ctx.db.find(presets(ctx), ctx.params.preset, 'preset'), ctx.body);
    log(ctx, 'preset.update');
  });
  router.delete(`${TEAMS}/:team/presets/:preset`, (ctx) => {
    team(ctx, 'presets');
    const { db, params, body } = ctx;
    const preset = db.find(presets(ctx), params.preset, 'preset');
    const users = db.teamMembers.filter((member) => member.preset_uuid === preset.uuid);
    if (users.length > 0 && !body.replacement_preset_uuid) {
      throw new HttpError(409, 'preset is in use, a replacement is required');
    }
    for (const member of users) member.preset_uuid = body.replacement_preset_uuid;
    db.teamPresets.splice(db.teamPresets.indexOf(preset), 1);
    log(ctx, 'preset.delete', { name: preset.name });
  });

  router.get(`${TEAMS}/:team/servers`, (ctx) => {
    const { db, user } = ctx;
    const row = team(ctx);
    const servers = db.servers.filter((server) => server.team_uuid === row.uuid);
    return { servers: paginate(ctx, servers, (server) => db.renderServer(server, user)) };
  });
  router.get(`${TEAMS}/:team/servers/available`, (ctx) => {
    const { db, user } = ctx;
    const row = team(ctx);
    const servers = db.servers.filter((server) => server.owner_uuid === row.owner_uuid && server.team_uuid === null);
    return { servers: paginate(ctx, servers, (server) => db.renderServer(server, user)) };
  });
  router.post(`${TEAMS}/:team/servers`, (ctx) => {
    const { db, body } = ctx;
    const row = team(ctx, 'owner');
    const owned = db.servers.filter((server) => server.owner_uuid === row.owner_uuid);
    db.find(owned, body.server_uuid, 'server').team_uuid = row.uuid;
    log(ctx, 'server.attach', { server_uuid: body.server_uuid });
  });
  router.delete(`${TEAMS}/:team/servers/:server`, (ctx) => {
    const { db, params } = ctx;
    const row = team(ctx, 'owner');
    const attached = db.servers.filter((server) => server.team_uuid === row.uuid);
    db.find(attached, params.server, 'server').team_uuid = null;
    log(ctx, 'server.detach', { server_uuid: params.server });
  });
}

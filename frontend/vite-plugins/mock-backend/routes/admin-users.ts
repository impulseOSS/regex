import { assertUnused, assign, crud, secrets } from '../crud.ts';
import { type Context, HttpError, notFound, paginate, type Router } from '../http.ts';
import { now, omit, pick, type Row, uuid } from '../util.ts';
import { createKey } from './account.ts';
import { ADMIN, adminLog, searchable } from './admin-common.ts';
import { sendPasswordReset } from './auth.ts';

export function adminUserRoutes(router: Router) {
  userRoutes(router);
  roleRoutes(router);
  adminTeamRoutes(router);
  oauthRoutes(router);
  apiKeyRoutes(router);

  router.get(`${ADMIN}/activity`, (ctx) => {
    const { db, query } = ctx;
    const user = query.get('user');
    const key = query.get('admin_api_key');
    // the mock has no requests made through api keys
    const entries = key ? [] : db.activity('admin').filter((entry) => !user || entry.user_uuid === user);
    return { activities: paginate(ctx, entries, db.renderActivity, activityText) };
  });

  crud(router, {
    path: `${ADMIN}/announcements`,
    key: 'announcement',
    event: 'announcement',
    rows: (db) => db.announcements,
    duplicate: true,
  });
}

const activityText = (entry: Row) => `${entry.event} ${entry.ip} ${JSON.stringify(entry.data)}`;

function userRoutes(router: Router) {
  const USERS = `${ADMIN}/users`;
  const USER = `${USERS}/:id`;
  const userOf = ({ db, params }: Context) => db.find(db.users, params.id, 'user');
  const log = (ctx: Context, action: string, user: Row) =>
    adminLog(ctx, `user:${action}`, pick(user, ['uuid', 'username', 'email']));
  const text = (user: Row) =>
    [user.uuid, user.external_id, user.username, user.email, user.name_first, user.name_last].join('\n');

  router.get(USERS, (ctx) => ({ users: paginate(ctx, ctx.db.users, ctx.db.renderFullUser, text) }));
  router.post(USERS, (ctx) => {
    const user = ctx.db.createUser(ctx.body);
    log(ctx, 'create', user);
    if (!user.password) sendPasswordReset(ctx.origin, user);
    return { user: ctx.db.renderFullUser(user) };
  });
  router.get(`${USERS}/external/:external`, ({ db, params }) => {
    const user = db.users.find((entry) => entry.external_id === params.external);
    if (!user) throw notFound('user');
    return { user: db.renderFullUser(user) };
  });

  router.get(USER, (ctx) => ({ user: ctx.db.renderFullUser(userOf(ctx)) }));
  router.patch(USER, (ctx) => {
    const { db, body } = ctx;
    const user = userOf(ctx);
    const taken = db.users.some(
      (entry) =>
        entry !== user &&
        (entry.username.toLowerCase() === body.username?.toLowerCase() ||
          entry.email.toLowerCase() === body.email?.toLowerCase()),
    );
    if (taken) throw new HttpError(409, 'user with username/email already exists');
    if (user === ctx.user && (body.admin === false || body.suspended)) {
      throw new HttpError(409, 'you cannot lock yourself out');
    }
    // an empty password leaves the current one in place
    assign(user, body.password ? body : omit(body, ['password']));
    if (user.suspended) db.sessions = db.sessions.filter((session) => session.user_uuid !== user.uuid);
    log(ctx, 'update', user);
  });
  router.delete(USER, (ctx) => {
    const user = userOf(ctx);
    if (user === ctx.user) throw new HttpError(409, 'you cannot delete yourself');
    ctx.db.deleteUser(user);
    log(ctx, 'delete', user);
  });

  router.delete(`${USER}/two-factor`, (ctx) => {
    const user = userOf(ctx);
    Object.assign(user, {
      totp_secret: null,
      totp_last_used: null,
      recovery_codes: [],
      email_two_factor_enabled: false,
    });
    ctx.db.securityKeys = ctx.db.securityKeys.filter((key) => key.user_uuid !== user.uuid);
    log(ctx, 'two-factor.disable', user);
  });
  router.post(`${USER}/email/reset-password`, (ctx) => {
    sendPasswordReset(ctx.origin, userOf(ctx));
    log(ctx, 'email.password-reset', userOf(ctx));
  });
  router.post(`${USER}/email/verify`, (ctx) => {
    userOf(ctx).email_verified = true;
    log(ctx, 'email.verify', userOf(ctx));
  });

  router.get(`${USER}/activity`, (ctx) => ({
    activities: paginate(ctx, ctx.db.activity('user', userOf(ctx).uuid), ctx.db.renderActivity, activityText),
  }));
  router.get(`${USER}/servers`, (ctx) => {
    const { db, query } = ctx;
    const user = userOf(ctx);
    const owned = query.get('owned') === 'true';
    const servers = db.servers.filter((server) =>
      owned ? server.owner_uuid === user.uuid : db.access(server, user) !== null,
    );
    return { servers: paginate(ctx, servers, db.renderAdminServer) };
  });
  router.get(`${USER}/teams`, (ctx) => {
    const { db } = ctx;
    const user = userOf(ctx);
    const joined = db.teamMembers.filter((member) => member.user_uuid === user.uuid).map((member) => member.team_uuid);
    const teams = db.teams.filter((team) => team.owner_uuid === user.uuid || joined.includes(team.uuid));
    return { teams: paginate(ctx, teams, (team) => db.renderTeam(team, user)) };
  });

  const LINKS = `${USER}/oauth-links`;
  const links = ({ db, params }: Context) => db.oauthLinks.filter((link) => link.user_uuid === params.id);
  const renderLink = (ctx: Context) => (link: Row) => ({
    ...pick(link, ['uuid', 'identifier', 'last_used', 'created']),
    oauth_provider: ctx.db.renderOAuthProvider(
      ctx.db.find(ctx.db.oauthProviders, link.oauth_provider_uuid, 'oauth provider'),
    ),
  });
  router.get(LINKS, (ctx) => ({ oauth_links: paginate(ctx, links(ctx), renderLink(ctx)) }));
  router.post(LINKS, (ctx) => {
    const { db, body } = ctx;
    const provider = db.find(db.oauthProviders, body.oauth_provider_uuid, 'oauth provider');
    if (links(ctx).some((link) => link.oauth_provider_uuid === provider.uuid)) {
      throw new HttpError(409, 'user already has a link to this oauth provider');
    }
    const link = {
      uuid: uuid(),
      user_uuid: userOf(ctx).uuid,
      oauth_provider_uuid: provider.uuid,
      identifier: body.identifier,
      last_used: null,
      created: now(),
    };
    db.oauthLinks.push(link);
    log(ctx, 'oauth-links.create', userOf(ctx));
    return { oauth_link: renderLink(ctx)(link) };
  });
  router.delete(`${LINKS}/:link`, (ctx) => {
    const link = ctx.db.find(links(ctx), ctx.params.link, 'oauth link');
    ctx.db.oauthLinks.splice(ctx.db.oauthLinks.indexOf(link), 1);
    log(ctx, 'oauth-link.delete', userOf(ctx));
  });
}

function roleRoutes(router: Router) {
  const path = `${ADMIN}/roles`;
  crud(router, {
    path,
    key: 'role',
    event: 'role',
    rows: (db) => db.roles,
    duplicate: true,
    onDelete: ({ uuid: id }, { db }) => {
      assertUnused(db.users.filter((user) => user.role_uuid === id).length, 'role', 'users');
    },
  });
  router.get(`${path}/counts`, ({ db }) => ({
    roles: Object.fromEntries(
      db.roles.map(({ uuid: id }) => [id, { role_users: db.users.filter((user) => user.role_uuid === id).length }]),
    ),
  }));
  router.get(`${path}/:id/users`, (ctx) => {
    const users = ctx.db.users.filter((user) => user.role_uuid === ctx.params.id);
    return { users: paginate(ctx, users, ctx.db.renderFullUser) };
  });
}

function adminTeamRoutes(router: Router) {
  const TEAMS = `${ADMIN}/teams`;
  const TEAM = `${TEAMS}/:id`;
  const teamOf = ({ db, params }: Context) => db.find(db.teams, params.id, 'team');
  const log = (ctx: Context, action: string, data: Row = {}) => {
    const team = teamOf(ctx);
    adminLog(ctx, `team:${action}`, { ...pick(team, ['uuid', 'name']), ...data });
    ctx.db.log({ scope: 'team', target: team.uuid }, ctx.user, `team:${action}`, data);
  };

  router.get(TEAMS, (ctx) => ({ teams: paginate(ctx, ctx.db.teams, (team) => ctx.db.renderTeam(team)) }));
  router.post(TEAMS, (ctx) => {
    const { db, body } = ctx;
    const team = db.createTeam(body, db.find(db.users, body.owner_uuid, 'user'));
    adminLog(ctx, 'team:create', pick(team, ['uuid', 'name']));
    return { team: db.renderTeam(team) };
  });
  router.get(`${TEAMS}/counts`, ({ db }) => ({ teams: db.teamCounts(db.teams) }));
  router.get(TEAM, (ctx) => ({ team: ctx.db.renderTeam(teamOf(ctx)) }));
  router.patch(TEAM, (ctx) => {
    assign(teamOf(ctx), pick(ctx.body, ['name', 'description']));
    log(ctx, 'update', ctx.body);
  });
  router.delete(TEAM, (ctx) => {
    const { db } = ctx;
    const team = teamOf(ctx);
    if (!ctx.body.force) {
      assertUnused(db.servers.filter((server) => server.team_uuid === team.uuid).length, 'team', 'servers');
    }
    db.deleteTeam(team);
    adminLog(ctx, 'team:delete', pick(team, ['uuid', 'name']));
  });
  router.get(`${TEAM}/activity`, (ctx) => ({
    activities: paginate(ctx, ctx.db.activity('team', teamOf(ctx).uuid), ctx.db.renderActivity, activityText),
  }));

  const members = ({ db, params }: Context) => db.teamMembers.filter((member) => member.team_uuid === params.id);
  router.get(`${TEAM}/members`, (ctx) => {
    const { db } = ctx;
    return { members: paginate(ctx, members(ctx), db.renderMember, (member) => searchable(db.renderMember(member))) };
  });
  router.post(`${TEAM}/members`, (ctx) => {
    const { db, body } = ctx;
    const user = db.find(db.users, body.user_uuid, 'user');
    const member = db.addTeamMember(teamOf(ctx), user, body, ctx.user);
    // added by an administrator, there is no invitation to accept
    member.accepted = now();
    log(ctx, 'member.create', { user_uuid: user.uuid });
    return { member: db.renderMember(member) };
  });
  router.delete(`${TEAM}/members/:user`, (ctx) => {
    const member = members(ctx).find((entry) => entry.user_uuid === ctx.params.user);
    if (!member) throw notFound('member');
    ctx.db.teamMembers.splice(ctx.db.teamMembers.indexOf(member), 1);
    log(ctx, 'member.delete', { user_uuid: ctx.params.user });
  });
  router.get(`${TEAM}/presets`, (ctx) => {
    const presets = ctx.db.teamPresets.filter((preset) => preset.team_uuid === ctx.params.id);
    return { presets: paginate(ctx, presets, ctx.db.renderPreset) };
  });

  const servers = (ctx: Context, team: string | null) => {
    const matching = ctx.db.servers.filter((server) => server.team_uuid === team);
    return { servers: paginate(ctx, matching, ctx.db.renderAdminServer) };
  };
  router.get(`${TEAM}/servers`, (ctx) => servers(ctx, ctx.params.id));
  router.get(`${TEAM}/servers/available`, (ctx) => servers(ctx, null));
  router.post(`${TEAM}/servers`, (ctx) => {
    const server = ctx.db.find(ctx.db.servers, ctx.body.server_uuid, 'server');
    server.team_uuid = teamOf(ctx).uuid;
    log(ctx, 'server.attach', { server_uuid: server.uuid });
  });
  router.delete(`${TEAM}/servers/:server`, (ctx) => {
    const server = ctx.db.find(ctx.db.servers, ctx.params.server, 'server');
    if (server.team_uuid === teamOf(ctx).uuid) server.team_uuid = null;
    log(ctx, 'server.detach', { server_uuid: server.uuid });
  });
}

function oauthRoutes(router: Router) {
  const path = `${ADMIN}/oauth-providers`;
  crud(router, {
    path,
    key: 'oauth_provider',
    event: 'oauth-provider',
    rows: (db) => db.oauthProviders,
    prepare: (body, existing) =>
      existing && body.client_secret === undefined && !body.clear_client_secret
        ? omit(body, ['clear_client_secret'])
        : secrets(body, existing, ['client_secret']),
    duplicate: true,
    onDelete: ({ uuid: id }, { db }) => {
      db.oauthMappings = db.oauthMappings.filter((mapping) => mapping.oauth_provider_uuid !== id);
      db.oauthLinks = db.oauthLinks.filter((link) => link.oauth_provider_uuid !== id);
    },
  });

  router.post(`${path}/discover`, ({ body }) => {
    const url = URL.canParse(body.url) ? new URL(body.url) : null;
    if (!url || !/^https?:$/.test(url.protocol)) throw new HttpError(400, 'failed to discover oauth provider');
    return {
      oauth_provider: {
        name: url.hostname,
        auth_url: `${url.origin}/authorize`,
        token_url: `${url.origin}/token`,
        info_url: `${url.origin}/userinfo`,
        scopes: ['openid', 'profile', 'email'],
        identifier_path: '$.sub',
        email_path: '$.email',
        email_verified_path: '$.email_verified',
        username_path: '$.preferred_username',
        name_first_path: '$.given_name',
        name_last_path: '$.family_name',
        avatar_url_template: null,
        basic_auth: true,
        pkce: true,
      },
    };
  });

  const mappings = ({ db, params }: Context) =>
    db.oauthMappings.filter((mapping) => mapping.oauth_provider_uuid === params.id);
  const mapping = (ctx: Context) => ctx.db.find(mappings(ctx), ctx.params.mapping, 'oauth mapping');
  const render = (row: Row) => omit(row, ['oauth_provider_uuid']);
  const log = (ctx: Context, action: string, row: Row) =>
    adminLog(ctx, `oauth-provider:mapping.${action}`, { uuid: row.uuid, oauth_provider_uuid: ctx.params.id });

  router.get(`${path}/:id/mappings`, (ctx) => ({ oauth_mappings: paginate(ctx, mappings(ctx), render) }));
  router.post(`${path}/:id/mappings`, (ctx) => {
    const row = { uuid: uuid(), oauth_provider_uuid: ctx.params.id, ...ctx.body, created: now() };
    ctx.db.oauthMappings.push(row);
    log(ctx, 'create', row);
    return { oauth_mapping: render(row) };
  });
  router.patch(`${path}/:id/mappings/:mapping`, (ctx) => {
    assign(mapping(ctx), ctx.body);
    log(ctx, 'update', mapping(ctx));
  });
  router.delete(`${path}/:id/mappings/:mapping`, (ctx) => {
    const row = mapping(ctx);
    ctx.db.oauthMappings.splice(ctx.db.oauthMappings.indexOf(row), 1);
    log(ctx, 'delete', row);
  });

  const links = ({ db, params }: Context) => db.oauthLinks.filter((link) => link.oauth_provider_uuid === params.id);
  const renderLink = (ctx: Context) => (link: Row) => ({
    ...pick(link, ['uuid', 'identifier', 'last_used', 'created']),
    user: ctx.db.renderFullUser(ctx.db.find(ctx.db.users, link.user_uuid, 'user')),
  });
  router.get(`${path}/:id/users`, (ctx) => ({
    user_oauth_links: paginate(ctx, links(ctx), renderLink(ctx), (link) => searchable(renderLink(ctx)(link))),
  }));
  router.get(`${path}/:id/users/identifier/:identifier`, (ctx) => {
    const link = links(ctx).find((entry) => entry.identifier === ctx.params.identifier);
    if (!link) throw notFound('user oauth link');
    return { user_oauth_link: renderLink(ctx)(link) };
  });
}

function apiKeyRoutes(router: Router) {
  const path = `${ADMIN}/admin-api-keys`;
  const find = ({ db, params }: Context) => db.find(db.adminApiKeys, params.id, 'admin api key');
  const render = (ctx: Context) => (key: Row) => ({
    ...omit(key, ['key', 'creator_uuid']),
    creator: ctx.db.renderOptionalUser(key.creator_uuid),
  });
  const log = (ctx: Context, action: string, key: Row) =>
    adminLog(ctx, `admin-api-key:${action}`, pick(key, ['uuid', 'name']));

  router.get(path, (ctx) => ({ admin_api_keys: paginate(ctx, ctx.db.adminApiKeys, render(ctx)) }));
  router.post(path, (ctx) => {
    const key: Row = {
      uuid: uuid(),
      creator_uuid: ctx.user.uuid,
      expires: null,
      ...ctx.body,
      ...createKey('cala_adm'),
      last_used: null,
      created: now(),
    };
    ctx.db.adminApiKeys.push(key);
    log(ctx, 'create', key);
    return { admin_api_key: render(ctx)(key), key: key.key };
  });
  router.patch(`${path}/:id`, (ctx) => {
    assign(find(ctx), ctx.body);
    log(ctx, 'update', find(ctx));
  });
  router.delete(`${path}/:id`, (ctx) => {
    const key = find(ctx);
    ctx.db.adminApiKeys.splice(ctx.db.adminApiKeys.indexOf(key), 1);
    log(ctx, 'delete', key);
  });
  router.post(`${path}/:id/recreate`, (ctx) => {
    const key = find(ctx);
    Object.assign(key, createKey('cala_adm'), { last_used: null });
    log(ctx, 'recreate', key);
    return { key: key.key };
  });
}

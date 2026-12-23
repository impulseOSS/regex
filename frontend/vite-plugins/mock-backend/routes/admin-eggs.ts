import { assertUnused, assign, crud, secrets } from '../crud.ts';
import { createEgg, deleteEgg, exportEgg, updateEgg } from '../eggs.ts';
import { type Context, HttpError, paginate, type Router } from '../http.ts';
import { now, omit, pick, reorder, type Row, uuid } from '../util.ts';
import { ADMIN, adminLog, linkRoutes } from './admin-common.ts';

export function eggRoutes(router: Router) {
  nestRoutes(router);
  nestEggRoutes(router);
  variableRoutes(router);
  repositoryRoutes(router);

  crud(router, {
    path: `${ADMIN}/egg-configurations`,
    key: 'egg_configuration',
    event: 'egg-configuration',
    rows: (db) => db.eggConfigurations,
    duplicate: true,
  });
}

function nestRoutes(router: Router) {
  crud(router, {
    path: `${ADMIN}/nests`,
    key: 'nest',
    event: 'nest',
    rows: (db) => db.nests,
    onDelete: ({ uuid: id }, { db, body }) => {
      const eggs = db.eggs.filter((egg) => egg.nest_uuid === id);
      if (!body.delete_eggs) assertUnused(eggs.length, 'nest', 'eggs');
      assertUnused(db.servers.filter((s) => eggs.some((egg) => egg.uuid === s.egg_uuid)).length, 'nest', 'servers');
      for (const egg of eggs) deleteEgg(db, egg);
      for (const repository of db.eggRepositories) {
        if (repository.default_nest_uuid === id) repository.default_nest_uuid = null;
      }
    },
  });
  router.get(`${ADMIN}/nests/counts`, ({ db }) => ({
    nests: Object.fromEntries(
      db.nests.map(({ uuid: id }) => {
        const eggs = db.eggs.filter((egg) => egg.nest_uuid === id).map((egg) => egg.uuid);
        const servers = db.servers.filter((server) => eggs.includes(server.egg_uuid)).length;
        return [id, { nest_eggs: eggs.length, nest_servers: servers }];
      }),
    ),
  }));
  router.get(`${ADMIN}/nests/eggs`, ({ db }) => ({
    nests: db.nests.map((nest) => ({
      nest,
      eggs: db.eggs.filter((egg) => egg.nest_uuid === nest.uuid).map(db.renderEgg),
    })),
  }));
  router.get(`${ADMIN}/eggs`, (ctx) => {
    const { db, query } = ctx;
    const nest = query.get('nest_uuid');
    const eggs = db.eggs.filter((egg) => !nest || egg.nest_uuid === nest);
    const render = (egg: Row) => ({ egg: db.renderEgg(egg), nest: db.find(db.nests, egg.nest_uuid, 'nest') });
    return { eggs: paginate(ctx, eggs, render) };
  });
  router.get(`${ADMIN}/eggs/counts`, ({ db }) => ({
    nest_eggs: Object.fromEntries(
      db.eggs.map(({ uuid: id }) => [
        id,
        { nest_egg_servers: db.servers.filter((server) => server.egg_uuid === id).length },
      ]),
    ),
  }));
}

const EGGS = `${ADMIN}/nests/:nest/eggs`;
// the last parameter is called `id` for `linkRoutes`
const EGG = `${EGGS}/:id`;

const eggsOf = ({ db, params }: Context) => db.eggs.filter((egg) => egg.nest_uuid === params.nest);
const eggOf = (ctx: Context) => ctx.db.find(eggsOf(ctx), ctx.params.id, 'egg');

async function download(url: string): Promise<Row> {
  const response = await fetch(url, { signal: AbortSignal.timeout(10_000) }).catch((error: Error) => {
    throw new HttpError(400, `failed to download egg: ${error.message}`);
  });
  if (!response.ok) throw new HttpError(400, `failed to download egg: status ${response.status}`);
  return (await response.json().catch(() => {
    throw new HttpError(400, 'this is not a valid egg file');
  })) as Row;
}

function nestEggRoutes(router: Router) {
  const log = (ctx: Context, action: string, egg: Row) =>
    adminLog(ctx, `nest:egg.${action}`, { nest_uuid: ctx.params.nest, ...pick(egg, ['uuid', 'name']) });
  const fromRepository = ({ db }: Context, egg: Row): boolean => {
    const source = db.eggRepositoryEggs.find((entry) => entry.uuid === egg.egg_repository_egg_uuid);
    if (source) updateEgg(db, egg, source.exported_egg, source);
    return !!source;
  };
  const selected = (ctx: Context) => eggsOf(ctx).filter((egg) => ctx.body.egg_uuids.includes(egg.uuid));

  router.get(EGGS, (ctx) => ({ eggs: paginate(ctx, eggsOf(ctx), ctx.db.renderEgg) }));
  router.post(EGGS, (ctx) => {
    const { db, params, body } = ctx;
    db.find(db.nests, params.nest, 'nest');
    const egg = { uuid: uuid(), nest_uuid: params.nest, egg_repository_egg_hash: null, ...body, created: now() };
    db.eggs.push(egg);
    log(ctx, 'create', egg);
    return { egg: db.renderEgg(egg) };
  });
  router.post(`${EGGS}/delete`, (ctx) => {
    const deletable = selected(ctx).filter((egg) => !ctx.db.servers.some((server) => server.egg_uuid === egg.uuid));
    for (const egg of deletable) {
      deleteEgg(ctx.db, egg);
      log(ctx, 'delete', egg);
    }
    return { deleted: deletable.length };
  });
  router.post(`${EGGS}/move`, (ctx) => {
    const eggs = selected(ctx);
    ctx.db.find(ctx.db.nests, ctx.body.destination_nest_uuid, 'nest');
    for (const egg of eggs) {
      egg.nest_uuid = ctx.body.destination_nest_uuid;
      log(ctx, 'move', egg);
    }
    return { moved: eggs.length };
  });
  router.post(`${EGGS}/import`, (ctx) => {
    const egg = createEgg(ctx.db, ctx.params.nest, ctx.body);
    log(ctx, 'create', egg);
    return { egg: ctx.db.renderEgg(egg) };
  });
  router.post(`${EGGS}/import/url`, async (ctx) => {
    const eggs: Row[] = [];
    const failures: Row[] = [];
    for (const url of ctx.body.urls as string[]) {
      try {
        const egg = createEgg(ctx.db, ctx.params.nest, await download(url));
        log(ctx, 'create', egg);
        eggs.push(ctx.db.renderEgg(egg));
      } catch (error) {
        failures.push({ url, error: (error as Error).message });
      }
    }
    return { eggs, failures };
  });
  router.post(`${EGGS}/update/repository`, (ctx) => ({
    updated: selected(ctx).filter((egg) => fromRepository(ctx, egg)).length,
  }));

  router.get(EGG, (ctx) => ({ egg: ctx.db.renderEgg(eggOf(ctx)) }));
  router.patch(EGG, (ctx) => {
    const egg = eggOf(ctx);
    assign(egg, ctx.body);
    log(ctx, 'update', egg);
  });
  router.delete(EGG, (ctx) => {
    const egg = eggOf(ctx);
    deleteEgg(ctx.db, egg);
    log(ctx, 'delete', egg);
  });
  router.post(`${EGG}/duplicate`, (ctx) => {
    const { db, body } = ctx;
    const source = eggOf(ctx);
    const egg = createEgg(db, body.nest_uuid ?? source.nest_uuid, { ...exportEgg(db, source), name: body.name });
    adminLog(ctx, 'egg:duplicate', pick(egg, ['uuid', 'name']));
    return { egg: db.renderEgg(egg) };
  });
  router.post(`${EGG}/move`, (ctx) => {
    const egg = eggOf(ctx);
    egg.nest_uuid = ctx.db.find(ctx.db.nests, ctx.body.destination_nest_uuid, 'nest').uuid;
    log(ctx, 'move', egg);
  });
  router.get(`${EGG}/export`, (ctx) => exportEgg(ctx.db, eggOf(ctx)));
  router.post(`${EGG}/update/import`, (ctx) => {
    updateEgg(ctx.db, eggOf(ctx), ctx.body);
    log(ctx, 'update', eggOf(ctx));
  });
  router.post(`${EGG}/update/import/url`, async (ctx) => {
    updateEgg(ctx.db, eggOf(ctx), await download(ctx.body.url));
    log(ctx, 'update', eggOf(ctx));
  });
  router.post(`${EGG}/update/repository`, (ctx) => {
    if (!fromRepository(ctx, eggOf(ctx))) throw new HttpError(409, 'egg is not linked to a repository');
    log(ctx, 'update', eggOf(ctx));
  });
  router.get(`${EGG}/servers`, (ctx) => {
    const servers = ctx.db.servers.filter((server) => server.egg_uuid === ctx.params.id);
    return { servers: paginate(ctx, servers, ctx.db.renderAdminServer) };
  });

  for (const kind of ['mount', 'device'] as const) {
    linkRoutes(router, {
      path: `${EGG}/${kind}s`,
      kind: `egg_${kind}`,
      key: kind,
      event: `nest:egg.${kind}`,
      rows: (db) => db[`${kind}s`],
    });
  }
}

function variableRoutes(router: Router) {
  const path = `${EGG}/variables`;
  const list = ({ db, params }: Context) =>
    db.eggVariables.filter((variable) => variable.egg_uuid === params.id).sort((a, b) => a.order - b.order);
  const find = (ctx: Context) => ctx.db.find(list(ctx), ctx.params.variable, 'variable');
  const render = (variable: Row) => omit(variable, ['egg_uuid']);
  const stored = ({ secret, ...body }: Row) => ({ ...body, ...(secret === undefined ? {} : { is_secret: secret }) });
  const log = (ctx: Context, action: string, variable: Row) =>
    adminLog(ctx, `nest:egg.variable.${action}`, { egg_uuid: ctx.params.id, ...pick(variable, ['uuid', 'name']) });
  const add = (ctx: Context, body: Row) => {
    if (list(ctx).some((entry) => entry.env_variable === body.env_variable)) {
      throw new HttpError(409, 'variable with environment variable already exists');
    }
    const variable = { ...body, uuid: uuid(), egg_uuid: eggOf(ctx).uuid, created: now() };
    ctx.db.eggVariables.push(variable);
    return { variable: render(variable) };
  };

  router.get(path, (ctx) => ({ variables: list(ctx).map(render) }));
  router.post(path, (ctx) => {
    const result = add(ctx, stored(ctx.body));
    log(ctx, 'create', result.variable);
    return result;
  });
  router.put(`${path}/order`, (ctx) => {
    reorder(list(ctx), ctx.body.variable_order);
    adminLog(ctx, 'nest:egg.variable.update-order', { egg_uuid: ctx.params.id });
  });
  router.patch(`${path}/:variable`, (ctx) => {
    assign(find(ctx), stored(ctx.body));
    log(ctx, 'update', find(ctx));
  });
  router.delete(`${path}/:variable`, (ctx) => {
    const variable = find(ctx);
    ctx.db.eggVariables.splice(ctx.db.eggVariables.indexOf(variable), 1);
    log(ctx, 'delete', variable);
  });
  router.post(`${path}/:variable/duplicate`, (ctx) => {
    const result = add(ctx, { ...find(ctx), ...ctx.body, order: list(ctx).length + 1 });
    log(ctx, 'duplicate', result.variable);
    return result;
  });
}

function repositoryRoutes(router: Router) {
  const path = `${ADMIN}/egg-repositories`;
  crud(router, {
    path,
    key: 'egg_repository',
    listKey: 'egg_repositories',
    event: 'egg-repository',
    rows: (db) => db.eggRepositories,
    render: (row, { db }) => db.renderEggRepository(row),
    defaults: () => ({ credentials: { type: 'none' }, last_synced: null }),
    prepare: (body, existing) => {
      if (!body.credentials) return body;
      const names: Record<string, string[]> = { password: ['password'], private_key: ['private_key', 'passphrase'] };
      const previous = existing?.credentials.type === body.credentials.type ? existing!.credentials : null;
      return { ...body, credentials: secrets(body.credentials, previous, names[body.credentials.type] ?? []) };
    },
    onDelete: ({ uuid: id }, { db }) => {
      const removed = db.eggRepositoryEggs.filter((egg) => egg.egg_repository_uuid === id).map((egg) => egg.uuid);
      db.eggRepositoryEggs = db.eggRepositoryEggs.filter((egg) => egg.egg_repository_uuid !== id);
      for (const egg of db.eggs) {
        if (removed.includes(egg.egg_repository_egg_uuid)) egg.egg_repository_egg_uuid = null;
      }
    },
  });

  const eggsIn = ({ db, params }: Context) =>
    db.eggRepositoryEggs.filter((egg) => egg.egg_repository_uuid === params.id);
  const label = ({ exported_egg: egg }: Row) => `${egg.name} ${egg.description ?? ''}`;

  router.get(`${path}/counts`, ({ db }) => ({
    egg_repositories: Object.fromEntries(
      db.eggRepositories.map(({ uuid: id }) => [
        id,
        { egg_repository_eggs: db.eggRepositoryEggs.filter((egg) => egg.egg_repository_uuid === id).length },
      ]),
    ),
  }));
  router.get(`${path}/eggs`, (ctx) => {
    const { db } = ctx;
    const render = (egg: Row) => ({
      egg: {
        ...db.renderRepositoryEgg(egg),
        egg_repository: db.renderEggRepository(db.find(db.eggRepositories, egg.egg_repository_uuid, 'egg repository')),
      },
      installed_eggs: db.eggs
        .filter((entry) => entry.egg_repository_egg_uuid === egg.uuid)
        .map((entry) => ({
          ...pick(entry, ['uuid', 'name', 'egg_repository_egg_hash']),
          nest: db.find(db.nests, entry.nest_uuid, 'nest'),
        })),
    });
    return { egg_repository_eggs: paginate(ctx, db.eggRepositoryEggs, render, label) };
  });
  router.get(`${path}/:id/eggs`, (ctx) => ({
    egg_repository_eggs: paginate(ctx, eggsIn(ctx), ctx.db.renderRepositoryEgg, label),
  }));

  /** Installing an egg twice updates the installed one. */
  const install = (ctx: Context, source: Row, name?: string): { egg: Row; created: boolean } => {
    const { db } = ctx;
    const repository = db.find(db.eggRepositories, source.egg_repository_uuid, 'egg repository');
    const nest = ctx.body.nest_uuid ?? repository.default_nest_uuid;
    if (!nest) throw new HttpError(400, 'a nest is required, the repository has no default one');
    db.find(db.nests, nest, 'nest');
    const file = { ...source.exported_egg, ...(name ? { name } : {}) };
    const existing = db.eggs.find((egg) => egg.nest_uuid === nest && egg.egg_repository_egg_uuid === source.uuid);
    if (existing) updateEgg(db, existing, file, source);
    return { egg: existing ?? createEgg(db, nest, file, source), created: !existing };
  };
  router.post(`${path}/:id/eggs/install`, (ctx) => {
    const { egg_uuids: ids, names = {} } = ctx.body;
    const eggs = eggsIn(ctx).filter((egg) => ids.includes(egg.uuid));
    for (const egg of eggs) install(ctx, egg, names[egg.uuid]);
    return { installed: eggs.length };
  });
  router.post(`${path}/:id/eggs/:egg/install`, (ctx) => {
    const { egg, created } = install(ctx, ctx.db.find(eggsIn(ctx), ctx.params.egg, 'egg'), ctx.body.name);
    return { egg: ctx.db.renderEgg(egg), created };
  });

  router.post(`${path}/ssh-host-keys`, () => ({
    ssh_host_keys: [
      {
        algorithm: 'ssh-ed25519',
        public_key: 'ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAIOMqqnkVzrm0SdG6UOoqKLsabgH5C9okWi0dh2l9GKJl',
        fingerprint: 'SHA256:+DiY3wvvV6TuJJhbpZisF/zLDA0zPMSvHdkr4UvCOqU',
      },
    ],
  }));
  router.post(`${path}/:id/sync`, (ctx) => {
    const { db } = ctx;
    const repository = db.find(db.eggRepositories, ctx.params.id, 'egg repository');
    // nothing is cloned, a new repository turns out to hold the same eggs as the seeded one
    if (eggsIn(ctx).length === 0) {
      const known = new Map(db.eggRepositoryEggs.map((egg) => [egg.path, egg]));
      for (const egg of known.values()) {
        db.eggRepositoryEggs.push({ ...egg, uuid: uuid(), egg_repository_uuid: repository.uuid, updated: now() });
      }
    }
    repository.last_synced = now();
    return { found: eggsIn(ctx).length };
  });
}

import type { Database } from './db.ts';
import { type Context, HttpError, paginate, type Router } from './http.ts';
import { clone, now, type Row, uuid } from './util.ts';

interface Crud {
  /** The collection path, items live at `<path>/:id`. */
  path: string;
  /** Resource key of a single item, `<key>s` is used for lists. */
  key: string;
  listKey?: string;
  rows: (db: Database) => Row[];
  render?: (row: Row, ctx: Context) => Row;
  /** Fills in what a create body lacks. */
  defaults?: (ctx: Context) => Row;
  /** Turns a body into stored values, for example to keep secrets out of responses. */
  prepare?: (body: Row, existing: Row | null, ctx: Context) => Row;
  onCreate?: (row: Row, ctx: Context) => void;
  onUpdate?: (row: Row, ctx: Context) => void;
  /** Throws when something still depends on the row. */
  onDelete?: (row: Row, ctx: Context) => void;
  duplicate?: boolean;
  /** Prefix of the logged admin activity, like `location` for `location:create`. */
  event: string;
}

/** The list, get, create, update, duplicate and delete routes most admin resources have in common. */
export function crud(router: Router, options: Crud) {
  const { path, key, rows, event, prepare = (body) => body } = options;
  const render = (row: Row, ctx: Context) => (options.render ? options.render(row, ctx) : row);
  const what = key.replaceAll('_', ' ');
  const find = ({ db, params }: Context) => db.find(rows(db), params.id, what);
  const log = (ctx: Context, action: string, row: Row) =>
    ctx.db.log({ scope: 'admin' }, ctx.user, `${event}:${action}`, { uuid: row.uuid, name: row.name });

  router.get(path, (ctx) => ({
    [options.listKey ?? `${key}s`]: paginate(ctx, rows(ctx.db), (row) => render(row, ctx)),
  }));
  router.get(`${path}/:id`, (ctx) => ({ [key]: render(find(ctx), ctx) }));

  router.post(path, (ctx) => {
    const row = { uuid: uuid(), ...options.defaults?.(ctx), ...prepare(ctx.body, null, ctx), created: now() };
    rows(ctx.db).push(row);
    options.onCreate?.(row, ctx);
    log(ctx, 'create', row);
    return { [key]: render(row, ctx) };
  });
  router.patch(`${path}/:id`, (ctx) => {
    const row = find(ctx);
    assign(row, prepare(ctx.body, row, ctx));
    options.onUpdate?.(row, ctx);
    log(ctx, 'update', row);
  });
  router.delete(`${path}/:id`, (ctx) => {
    const row = find(ctx);
    options.onDelete?.(row, ctx);
    ctx.db.unlinkAll(row.uuid);
    // `onDelete` may replace the list while it removes dependent rows
    const list = rows(ctx.db);
    list.splice(list.indexOf(row), 1);
    log(ctx, 'delete', row);
  });

  if (options.duplicate) {
    router.post(`${path}/:id/duplicate`, (ctx) => {
      const row = { ...clone(find(ctx)), ...ctx.body, uuid: uuid(), created: now() };
      rows(ctx.db).push(row);
      options.onCreate?.(row, ctx);
      log(ctx, 'create', row);
      return { [key]: render(row, ctx) };
    });
  }
}

/** Updates only what the body carries, a missing field means unchanged. */
export function assign(row: Row, body: Row) {
  for (const [key, value] of Object.entries(body)) if (value !== undefined && key !== 'uuid') row[key] = value;
}

/** Stored secrets are only ever reported as set. An omitted secret is kept, `clear_<name>` removes it. */
export function secrets(body: Row, existing: Row | null | undefined, names: string[]): Row {
  const result = { ...body };
  for (const name of names) {
    result[name] = body[`clear_${name}`] ? null : body[name] ? true : (existing?.[name] ?? null);
    delete result[`clear_${name}`];
  }
  return result;
}

export function assertUnused(count: number, what: string, dependents: string) {
  if (count > 0) throw new HttpError(409, `${what} has ${dependents}, cannot be deleted`);
}

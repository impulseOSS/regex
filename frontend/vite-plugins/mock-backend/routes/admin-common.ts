import type { Database } from '../db.ts';
import type { Row } from '../util.ts';
import { type Context, paginate, type Router } from '../http.ts';

export const ADMIN = '/api/admin';

type LinkKind = Parameters<Database['link']>[0];

export const adminLog = (ctx: Context, event: string, data: Row = {}) =>
  ctx.db.log({ scope: 'admin' }, ctx.user, event, data);

/** What a table needs to find a row by, relations included. */
export const searchable = (row: Row): string => JSON.stringify(row).toLowerCase();

interface Links {
  /** The collection below its parent, like `/api/admin/nodes/:id/mounts`. */
  path: string;
  kind: LinkKind;
  key: string;
  rows: (db: Database) => Row[];
  render?: (db: Database) => (row: Row) => Row;
  /** Prefix of the logged activity, like `node:mount`. */
  event: string;
}

/** List, attach and detach routes of records that are only linked to their parent. */
export function linkRoutes(router: Router, { path, kind, key, rows, render = () => (row) => row, event }: Links) {
  router.get(path, (ctx) => {
    const { db, params } = ctx;
    const entries = db.linked(kind, params.id).flatMap(({ child, created }) => {
      const row = rows(db).find((entry) => entry.uuid === child);
      return row ? [{ [key]: render(db)(row), created }] : [];
    });
    return { [`${key}s`]: paginate(ctx, entries, undefined, searchable) };
  });
  router.post(path, (ctx) => {
    const child = ctx.db.find(rows(ctx.db), ctx.body[`${key}_uuid`], key.replaceAll('_', ' '));
    ctx.db.link(kind, ctx.params.id, child.uuid);
    adminLog(ctx, `${event}.create`, { uuid: ctx.params.id, [`${key}_uuid`]: child.uuid });
  });
  router.delete(`${path}/:child`, (ctx) => {
    ctx.db.unlink(kind, ctx.params.id, ctx.params.child);
    adminLog(ctx, `${event}.delete`, { uuid: ctx.params.id, [`${key}_uuid`]: ctx.params.child });
  });
}

/** The backups a resource holds, along with the actions on those that failed. */
export function backupRoutes(router: Router, path: string, event: string, select: (ctx: Context) => Row[]) {
  const isFailed = (backup: Row) => backup.completed && !backup.is_successful && !backup.deletion_status;
  const isStuck = (backup: Row) => backup.deletion_status === 'failed';

  router.get(path, (ctx) => {
    const backups = select(ctx);
    return {
      backups: paginate(ctx, backups, ctx.db.renderAdminBackup),
      failed: backups.filter(isFailed).length,
      failed_deletions: backups.filter(isStuck).length,
    };
  });
  for (const [action, matches] of [
    ['delete-failed', isFailed],
    ['retry-failed-deletions', isStuck],
  ] as const) {
    router.post(`${path}/${action}`, (ctx) => {
      const backups = select(ctx).filter(matches);
      for (const backup of backups) ctx.db.deleteBackup(backup, true);
      adminLog(ctx, `${event}:backup.${action}`, { uuid: ctx.params.id });
      return { queued: backups.length };
    });
  }
}

/** Limits a backup list with the `detached` filter of the admin tables. */
export const detached = (ctx: Context, backups: Row[]) => {
  const only = ctx.query.get('detached') === 'true' || ctx.body.detached === true;
  return only ? backups.filter((backup) => backup.server_uuid === null) : backups;
};

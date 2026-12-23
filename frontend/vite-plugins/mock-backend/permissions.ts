import type { Database } from './db.ts';
import type { Row } from './util.ts';
import { type Context, HttpError, type Route } from './http.ts';
import { readRoutePermissions } from './sources.ts';

const required = readRoutePermissions();

function assertGranted(granted: string[], permission: string) {
  if (granted.includes('*') || granted.includes(permission)) return;
  throw new HttpError(403, `you do not have permission to perform this action: ${permission}`);
}

export function hasServerPermission(db: Database, server: Row, user: Row, permission: string): boolean {
  const granted = db.access(server, user)?.permissions ?? [];
  return granted.includes('*') || granted.includes(permission);
}

/** Which permission a power action takes. */
export const POWER_PERMISSIONS: Record<string, string> = {
  start: 'control.start',
  stop: 'control.stop',
  kill: 'control.stop',
  restart: 'control.restart',
};

/** Throws unless the user holds the permission on the server. */
export const assertServerPermission = (db: Database, server: Row, user: Row, permission: string) =>
  assertGranted(db.access(server, user)?.permissions ?? [], permission);

/** Tells which files of a server a subuser may not see. */
export function hiddenFiles(db: Database, server: Row, user: Row): (path: string) => boolean {
  const patterns = db.access(server, user)?.ignored_files ?? [];
  if (patterns.length === 0) return () => false;
  const ignored = db.runtime(server).ignoring(patterns);
  return (path) => path !== '/' && ignored(path.slice(1));
}

/** Applies the permissions the backend asks for on the same route. */
export function assertAllowed({ db, user, method, params }: Context, { pattern }: Route) {
  if (user.admin) return;
  const permissions = required.get(`${method} ${pattern.replace(/:\w+/g, ':')}`) ?? [];

  if (pattern.startsWith('/api/admin/')) {
    const granted: string[] = db.roleOf(user)?.admin_permissions ?? [];
    for (const permission of permissions) assertGranted(granted, permission);
    // a few routes accept either of two permissions, or the sources could not be read
    if (permissions.length === 0) {
      const resource = `${pattern.split('/')[3]}.`;
      const matching = granted.filter((entry) => entry.startsWith(resource));
      if (!matching.some((entry) => method === 'GET' || !entry.endsWith('.read'))) assertGranted([], resource + '*');
    }
    return;
  }

  if (!pattern.startsWith('/api/client/servers/:server')) return;
  const server = db.servers.find(({ uuid, uuid_short: short }) => uuid === params.server || short === params.server);
  // the route itself reports a server the user cannot see
  if (!server || !db.access(server, user)) return;
  for (const permission of permissions) assertServerPermission(db, server, user, permission);
}

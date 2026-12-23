import { createHash, randomBytes, randomUUID } from 'node:crypto';

// The mock deals in the backend's raw snake_case JSON, which has no types on this side of the wire. The
// frontend validates every response against its zod schemas, so drift is reported in the browser console.
export type Row = Record<string, any>;

export const uuid = () => randomUUID() as string;

/** A stable uuid for seeded records, so urls and sessions stay valid when the dev server restarts. */
export function seedUuid(name: string): string {
  const hex = createHash('sha256').update(name).digest('hex');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-4${hex.slice(13, 16)}-a${hex.slice(17, 20)}-${hex.slice(20, 32)}`;
}

export const token = (bytes = 24) => randomBytes(bytes).toString('base64url');

export const SECOND = 1000;
export const MINUTE = 60 * SECOND;
export const HOUR = 60 * MINUTE;
export const DAY = 24 * HOUR;

export const KIB = 1024;
export const MIB = 1024 * KIB;
export const GIB = 1024 * MIB;

export const now = () => new Date().toISOString();
export const ago = (ms: number) => new Date(Date.now() - ms).toISOString();

export const clone = <T>(value: T): T => structuredClone(value);

export const sum = (values: number[]) => values.reduce((total, value) => total + value, 0);

export function pick(row: Row, keys: string[]): Row {
  return Object.fromEntries(keys.filter((key) => key in row).map((key) => [key, row[key]]));
}

export function omit(row: Row, keys: string[]): Row {
  return Object.fromEntries(Object.entries(row).filter(([key]) => !keys.includes(key)));
}

export function removeWhere<T>(list: T[], predicate: (item: T) => boolean): T[] {
  const removed = list.filter(predicate);
  for (const item of removed) list.splice(list.indexOf(item), 1);
  return removed;
}

/** Moves the listed ids to the front in the given order, then renumbers every item. */
export function reorder(list: Row[], order: string[]) {
  const rank = (item: Row) => (order.includes(item.uuid) ? order.indexOf(item.uuid) : order.length + item.order);
  [...list].sort((a, b) => rank(a) - rank(b)).forEach((item, index) => (item.order = index + 1));
}

const escapeRegex = (text: string) => text.replace(/[.+^${}()|[\]\\]/g, '\\$&');

/** Matches a path relative to the search root against a gitignore-style pattern. */
export function globToRegex(pattern: string, caseInsensitive = false): RegExp {
  const anchored = pattern.replace(/\/$/, '').slice(0, -1).includes('/');
  const source = escapeRegex(pattern.replace(/^\//, '').replace(/\/$/, ''))
    .replace(/\*\*\/?/g, '\0')
    .replace(/\*/g, '[^/]*')
    .replace(/\?/g, '[^/]')
    .replace(/\0/g, '(?:.*/)?');
  return new RegExp(`^${anchored ? '' : '(?:.*/)?'}${source}(?:/.*)?$`, caseInsensitive ? 'i' : '');
}

/** Runs simulated work nobody waits for. A failure is reported, unhandled it would end the dev server. */
export function background(work: Promise<unknown>) {
  work.catch((error: unknown) => console.error('[mock-backend] background work failed', error));
}

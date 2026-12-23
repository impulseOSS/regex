import type { IncomingMessage, ServerResponse } from 'node:http';
import { decode, encode } from '@msgpack/msgpack';
import type { Session } from './auth.ts';
import type { Database } from './db.ts';
import type { Row } from './util.ts';

export class HttpError extends Error {
  readonly status: number;
  readonly headers: Record<string, string>;

  constructor(status: number, message: string, headers: Record<string, string> = {}) {
    super(message);
    this.status = status;
    this.headers = headers;
  }
}

export const notFound = (what: string) => new HttpError(404, `${what} not found`);

/** A response that is not plain JSON. */
export class Reply {
  readonly body: Buffer | string | null;
  readonly headers: Record<string, string>;
  readonly status: number;

  constructor(body: Buffer | string | null, headers: Record<string, string> = {}, status = 200) {
    this.body = body;
    this.headers = headers;
    this.status = status;
  }
}

export const text = (body: string) => new Reply(body, { 'Content-Type': 'text/plain; charset=utf-8' });

export function attachment(fileName: string, body: Buffer | string): Reply {
  const ascii = fileName.replace(/[^\x20-\x7e]|["\\]/g, '_');
  return new Reply(body, {
    'Content-Type': 'application/octet-stream',
    'Content-Disposition': `attachment; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(fileName)}`,
  });
}

export interface Context {
  db: Database;
  method: string;
  path: string;
  params: Record<string, string>;
  query: URLSearchParams;
  headers: IncomingMessage['headers'];
  raw: Buffer;
  /** The decoded JSON or msgpack body, an empty object for anything else. */
  body: Row;
  /** The url the browser reaches this dev server under, which may be a proxy. */
  origin: string;
  session: Session | null;
  /** The acting user, already resolved through impersonation. Only null on routes marked `guest`. */
  user: Row;
  setCookie: (value: string) => void;
}

export type Handler = (ctx: Context) => unknown;

interface RouteOptions {
  /** Reachable without being logged in. */
  guest?: boolean;
}

export interface Route extends RouteOptions {
  method: string;
  pattern: string;
  segments: string[];
  handler: Handler;
}

/** The requested url, or null for something no browser sends. Only its path and query mean anything. */
export function requestUrl({ url = '/' }: IncomingMessage): URL | null {
  try {
    const parsed = new URL(url, 'http://localhost');
    decodeURIComponent(parsed.pathname);
    return parsed;
  } catch {
    return null;
  }
}

export class Router {
  readonly routes: Route[] = [];

  add(method: string, pattern: string, handler: Handler, options: RouteOptions = {}) {
    this.routes.push({ method, pattern, segments: pattern.split('/').filter(Boolean), handler, ...options });
  }

  get = (pattern: string, handler: Handler, options?: RouteOptions) => this.add('GET', pattern, handler, options);
  post = (pattern: string, handler: Handler, options?: RouteOptions) => this.add('POST', pattern, handler, options);
  put = (pattern: string, handler: Handler, options?: RouteOptions) => this.add('PUT', pattern, handler, options);
  patch = (pattern: string, handler: Handler, options?: RouteOptions) => this.add('PATCH', pattern, handler, options);
  delete = (pattern: string, handler: Handler, options?: RouteOptions) => this.add('DELETE', pattern, handler, options);

  /** The route for a request, path parameters are decoded. */
  match(method: string, path: string): { route: Route; params: Record<string, string> } | null {
    const segments = path.split('/').filter(Boolean);
    let best: { route: Route; params: Record<string, string>; rank: string } | null = null;

    for (const route of this.routes) {
      const last = route.segments.at(-1);
      const rest = last?.startsWith('*') ? last.slice(1) : null;
      const matchesLength = rest ? segments.length >= route.segments.length : segments.length === route.segments.length;
      if (route.method !== method || !matchesLength) continue;

      const params: Record<string, string> = {};
      let rank = '';
      const matches = route.segments.every((segment, index) => {
        if (rest && index === route.segments.length - 1) {
          params[rest] = segments
            .slice(index)
            .map((entry) => decodeURIComponent(entry))
            .join('/');
          rank += '2';
          return true;
        }
        if (segment.startsWith(':')) {
          params[segment.slice(1)] = decodeURIComponent(segments[index]);
          rank += '1';
          return true;
        }
        rank += '0';
        return segment === segments[index];
      });

      // literal segments win over parameters, whatever order the routes were registered in
      if (matches && (!best || rank < best.rank)) best = { route, params, rank };
    }

    return best;
  }
}

export async function readBody(req: IncomingMessage): Promise<Buffer> {
  const chunks: Buffer[] = [];
  for await (const chunk of req) chunks.push(chunk as Buffer);
  return Buffer.concat(chunks);
}

export function parseBody(raw: Buffer, contentType = ''): Row {
  if (raw.length === 0) return {};
  const msgpack = contentType.includes('application/msgpack');
  if (!msgpack && !contentType.includes('application/json')) return {};

  try {
    const parsed = msgpack ? decode(raw) : JSON.parse(raw.toString());
    return parsed !== null && typeof parsed === 'object' ? (parsed as Row) : {};
  } catch {
    throw new HttpError(400, `invalid ${msgpack ? 'msgpack' : 'JSON'} body`);
  }
}

/** The files of a multipart upload, whatever their fields are called. */
export async function readFiles({ raw, headers }: Pick<Context, 'raw' | 'headers'>) {
  const form = await new Response(new Uint8Array(raw), { headers: { 'Content-Type': headers['content-type'] ?? '' } })
    .formData()
    .catch(() => {
      throw new HttpError(400, 'invalid multipart body');
    });
  const files = Array.from(form.values()).filter((entry) => typeof entry !== 'string');
  return Promise.all(
    files.map(async (file) => ({
      name: file.name,
      type: file.type,
      content: Buffer.from(await file.arrayBuffer()),
    })),
  );
}

export function send(req: IncomingMessage, res: ServerResponse, result: unknown) {
  // a cancelled query closes the connection while the handler is still running
  if (res.destroyed) return;

  res.setHeader('Cache-Control', 'no-store');

  if (result instanceof Reply) {
    res.statusCode = result.status;
    for (const [name, value] of Object.entries(result.headers)) res.setHeader(name, value);
    res.end(req.method === 'HEAD' ? undefined : (result.body ?? undefined));
    return;
  }

  const body = result ?? {};
  if (req.headers.accept?.includes('application/msgpack')) {
    res.setHeader('Content-Type', 'application/msgpack');
    res.end(Buffer.from(encode(body)));
    return;
  }

  res.setHeader('Content-Type', 'application/json');
  res.end(JSON.stringify(body));
}

export function sendError(req: IncomingMessage, res: ServerResponse, error: unknown) {
  if (res.headersSent) return;

  const known = error instanceof HttpError ? error : null;
  if (!known) console.error(`[mock-backend] ${req.method} ${req.url} failed`, error);

  res.statusCode = known?.status ?? 500;
  for (const [name, value] of Object.entries(known?.headers ?? {})) res.setHeader(name, value);
  res.setHeader('Content-Type', 'application/json');
  res.end(JSON.stringify({ errors: [error instanceof Error ? error.message : String(error)] }));
}

function searchText(value: unknown): string {
  if (typeof value === 'string' || typeof value === 'number') return String(value);
  if (value === null || typeof value !== 'object') return '';
  return Object.values(value)
    .filter((entry) => typeof entry === 'string' || typeof entry === 'number')
    .join('\n');
}

/** Applies `search`, `page` and `per_page` and renders the page. Searches the top level strings by default. */
export function paginate<T>(
  ctx: Pick<Context, 'query'>,
  items: T[],
  render: (item: T) => unknown = (item) => item,
  text: (item: T) => string = searchText,
): Row {
  const search = ctx.query.get('search')?.trim().toLowerCase();
  const page = Math.max(1, Number(ctx.query.get('page')) || 1);
  const perPage = Math.min(100, Math.max(1, Number(ctx.query.get('per_page')) || 25));
  const matching = search ? items.filter((item) => text(item).toLowerCase().includes(search)) : items;

  return {
    total: matching.length,
    per_page: perPage,
    page,
    data: matching.slice((page - 1) * perPage, page * perPage).map(render),
  };
}

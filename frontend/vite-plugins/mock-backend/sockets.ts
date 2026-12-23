import type { IncomingMessage } from 'node:http';
import type { Duplex } from 'node:stream';
import { decode, encode } from '@msgpack/msgpack';
import { type RawData, type WebSocket, WebSocketServer } from 'ws';
import type { Session } from './auth.ts';
import type { Database } from './db.ts';
import type { InstanceRuntime } from './instance.ts';
import type { ServerRuntime, SocketClient } from './runtime.ts';
import { type Context, HttpError, requestUrl, type Router } from './http.ts';
import {
  assertAllowed,
  assertServerPermission,
  hasServerPermission,
  hiddenFiles,
  POWER_PERMISSIONS,
} from './permissions.ts';
import { now, type Row, SECOND, token } from './util.ts';
import { normalize } from './vfs.ts';

type Resolve = (req: IncomingMessage, url: URL) => { user: Row; session: Session } | null;

/** Handles an upgrade request, or returns false when the path is not one of the backend's. */
export function createSockets(db: Database, router: Router, resolve: Resolve) {
  const server = new WebSocketServer({ noServer: true });

  const open = (path: string, auth: { user: Row; session: Session } | null, url: URL) => {
    // the console authenticates with a token instead of the cookie, which is not checked here
    const console_ = /^\/wings-proxy\/[^/]+\/api\/servers\/([^/]+)\/ws$/.exec(path);
    if (console_) {
      const runtime = db.runtimes.get(console_[1]);
      if (!runtime || !auth || !db.access(runtime.server, auth.user)) return null;
      return (socket: WebSocket) => serverSocket(socket, runtime, auth.user);
    }
    if (!auth) return null;

    const instance = /^\/api\/client\/servers\/[^/]+\/databases\/instances\/([^/]+)\/ws$/.exec(path);
    if (instance) {
      const runtime = db.instanceRuntimes.get(instance[1]);
      const server = db.servers.find((entry) => entry.uuid === runtime?.instance.server_uuid);
      if (!runtime || !server || !hasServerPermission(db, server, auth.user, 'database-instances.read')) return null;
      return (socket: WebSocket) => instanceSocket(socket, runtime, server, auth.user);
    }

    if (path === '/api/admin/system/logs/ws') return auth.user.admin ? logSocket : null;

    // the remaining ones repeat what the request without `/ws` returns
    const match = path.endsWith('/ws') ? router.match('GET', path.slice(0, -3)) : null;
    if (!match) return null;
    const context = {
      db,
      method: 'GET',
      path,
      params: match.params,
      query: url.searchParams,
      headers: {},
      raw: Buffer.alloc(0),
      body: {},
      origin: db.origin,
      setCookie: () => undefined,
      ...auth,
    } satisfies Context;
    assertAllowed(context, match.route);
    if (/^\/api\/admin\/nodes\/[^/]+\/system\/logs\//.test(path)) return logSocket;

    const poll = async () => {
      if (path.endsWith('/transfers/ws')) return transfers(db, match.params.id);
      const result = (await match.route.handler(context)) as Row;
      return result.stats ?? result;
    };
    return (socket: WebSocket) => pollingSocket(socket, poll);
  };

  return (req: IncomingMessage, stream: Duplex, head: Buffer): boolean => {
    const url = requestUrl(req);
    if (!url) return false;
    if (!url.pathname.startsWith('/api/') && !url.pathname.startsWith('/wings-proxy/')) return false;

    const handler = open(decodeURI(url.pathname), resolve(req, url), url);
    if (!handler) {
      stream.end('HTTP/1.1 404 Not Found\r\nConnection: close\r\nContent-Length: 0\r\n\r\n');
      return true;
    }
    server.handleUpgrade(req, stream, head, (socket) => {
      socket.on('error', () => socket.terminate());
      handler(socket);
    });
    return true;
  };
}

/** What the transfers of a node have copied so far, by server. */
const transfers = (db: Database, node: string): Row =>
  Object.fromEntries(
    db.servers.flatMap((server) => {
      const progress = db.runtimes.get(server.uuid)?.transferProgress;
      return progress && server.node_uuid === node ? [[server.uuid, progress]] : [];
    }),
  );

function every(socket: WebSocket, ms: number, run: () => void) {
  run();
  const timer = setInterval(run, ms);
  timer.unref();
  socket.on('close', () => clearInterval(timer));
}

function pollingSocket(socket: WebSocket, poll: () => Promise<Row>) {
  every(socket, SECOND, () => {
    poll()
      .then((result) => socket.send(JSON.stringify(result)))
      .catch((error: unknown) => socket.close(1011, error instanceof HttpError ? error.message : 'internal error'));
  });
}

function logSocket(socket: WebSocket) {
  every(socket, 2 * SECOND, () => socket.send(`${now()}  INFO wings: server stats sampled`));
}

const isBytes = (value: unknown): value is Uint8Array => value instanceof Uint8Array;
const toBuffer = (data: RawData) => (Array.isArray(data) ? Buffer.concat(data) : Buffer.from(data as Buffer));

/** Takes frames as JSON or msgpack and answers in the same encoding. Bad input is reported, never thrown. */
function onFrames(
  socket: WebSocket,
  handle: (event: string, args: unknown[], binary: boolean) => void,
  report: (message: string) => void,
) {
  socket.on('message', (data, binary) => {
    try {
      const buffer = toBuffer(data);
      if (binary) {
        const [event, args] = decode(buffer) as [string, unknown[] | undefined];
        handle(event, args ?? [], true);
      } else {
        const { event, args } = JSON.parse(buffer.toString()) as { event: string; args?: unknown[] };
        handle(event, args ?? [], false);
      }
    } catch (error) {
      if (!(error instanceof HttpError)) console.error('[mock-backend] websocket message failed', error);
      report(error instanceof Error ? error.message : String(error));
    }
  });
}

function serverSocket(socket: WebSocket, runtime: ServerRuntime, user: Row) {
  const { db, server, clients, collab } = runtime;
  let binaryFrames = false;
  let structured = false;

  const client: SocketClient = {
    id: token(8),
    user,
    send: (event, args = []) => {
      if (socket.readyState !== socket.OPEN) return;
      if (event === 'console output' && !can('control.read-console')) return;
      // without the msgpack mode arguments are strings, bytes travel as base64
      const encoded = structured
        ? args
        : args.map((arg) =>
            isBytes(arg)
              ? Buffer.from(arg).toString('base64')
              : typeof arg === 'string' || arg === null
                ? arg
                : JSON.stringify(arg),
          );
      socket.send(binaryFrames ? encode([event, encoded]) : JSON.stringify({ event, args: encoded }));
    },
  };

  const can = (permission: string) => hasServerPermission(db, server, user, permission);
  const assertCan = (permission: string) => assertServerPermission(db, server, user, permission);
  const log = (event: string, data: Row) =>
    db.log({ scope: 'server', target: server.uuid }, user, `server:${event}`, data);

  onFrames(
    socket,
    (event, args, binary) => {
      binaryFrames = binary;
      if (event !== 'auth' && !clients.has(client)) return;

      if (event.startsWith('file collab ')) {
        const action = event.slice('file collab '.length);
        assertCan(action === 'save' || action === 'update' ? 'files.update' : 'files.read-content');
        if (hiddenFiles(db, server, user)(normalize(String(args[0] ?? '')))) {
          return client.send('file collab error', [normalize(String(args[0])), 'file not found']);
        }
        const index = { update: 2, awareness: 1 }[action];
        const decoded = args.map((arg, position) =>
          position === index && typeof arg === 'string' ? new Uint8Array(Buffer.from(arg, 'base64')) : arg,
        );
        collab.handle(client, action, decoded);
        return;
      }

      switch (event) {
        case 'auth': {
          const known = clients.has(client);
          clients.add(client);
          client.send('auth success');
          if (known) break;
          client.send('status', [runtime.state]);
          client.send('stats', [runtime.stats()]);
          if (runtime.pendingRestart) client.send('pending restart', ['true']);
          if (runtime.uploads.size > 0) runtime.broadcastUploads();
          break;
        }
        case 'configure socket':
          if (args[0] !== 'transmission mode') break;
          // bytes only survive in msgpack frames
          if (args[1] === 'msgpack' && !binary) break;
          structured = args[1] === 'msgpack';
          client.send('socket configured', args);
          break;
        case 'ping':
          client.send('pong', args);
          break;
        case 'send logs':
          for (const line of runtime.logs) client.send('console output', [line]);
          break;
        case 'send stats':
          client.send('stats', [runtime.stats()]);
          break;
        case 'send status':
          client.send('status', [runtime.state]);
          break;
        case 'send command':
          assertCan('control.console');
          runtime.command(String(args[0]));
          log('console.command', { command: args[0] });
          break;
        case 'set state':
          assertCan(POWER_PERMISSIONS[String(args[0])] ?? 'control.start');
          runtime.power(String(args[0]));
          log('power.action', { action: args[0] });
          break;
      }
    },
    (message) => client.send('daemon error', [message]),
  );

  socket.on('close', () => {
    clients.delete(client);
    collab.disconnect(client);
  });
}

function instanceSocket(socket: WebSocket, runtime: InstanceRuntime, server: Row, user: Row) {
  const can = (permission: string) => hasServerPermission(runtime.db, server, user, permission);
  const client: SocketClient = {
    id: token(8),
    user,
    send: (event, args = []) => {
      if (event === 'console output' && !can('database-instances.logs')) return;
      if (socket.readyState === socket.OPEN) socket.send(JSON.stringify({ event, args }));
    },
  };
  runtime.clients.add(client);
  socket.on('close', () => runtime.clients.delete(client));

  onFrames(
    socket,
    (event, args) => {
      if (event === 'send stats') client.send('stats', [JSON.stringify(runtime.stats())]);
      else if (event === 'send status') client.send('status', [runtime.state]);
      else if (event === 'send logs') for (const line of runtime.logs) client.send('console output', [line]);
      else if (event === 'set state') {
        assertServerPermission(runtime.db, server, user, 'database-instances.power');
        runtime.power(String(args[0]));
      }
    },
    (message) => client.send('daemon error', [message]),
  );
}

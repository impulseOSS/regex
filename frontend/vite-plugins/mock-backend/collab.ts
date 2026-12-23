import { createHash } from 'node:crypto';
import * as Y from 'yjs';
import type { ServerRuntime, SocketClient } from './runtime.ts';
import type { Row } from './util.ts';
import { token } from './util.ts';
import { normalize } from './vfs.ts';

interface Subscription {
  client: SocketClient;
  editor: string;
  rawPath: string;
}

interface Session {
  path: string;
  doc: Y.Doc;
  epoch: string;
  dirty: boolean;
  conflict: Row | null;
  /** The file content the document was last loaded from or saved to. */
  baseline: string;
  subscriptions: Subscription[];
  /** Partial updates by client and editor, updates arrive in 12 KiB chunks. */
  chunks: Map<string, Uint8Array[]>;
}

const hash = (content: string) => createHash('sha256').update(content).digest('hex');

/** The daemon side of collaborative file editing, one yjs document per open file. */
export class CollabSessions {
  readonly #runtime: ServerRuntime;
  readonly #sessions = new Map<string, Session>();

  constructor(runtime: ServerRuntime) {
    this.#runtime = runtime;
  }

  handle(client: SocketClient, action: string, args: unknown[]) {
    const rawPath = String(args[0] ?? '');
    const path = normalize(rawPath);

    if (action === 'subscribe') return this.#subscribe(client, path, rawPath, String(args[1] ?? ''));

    const session = this.#sessions.get(path);
    if (!session) {
      // `resync` makes the editor subscribe again, which reopens the document
      if (action !== 'unsubscribe') client.send('file collab error', [path, 'resync']);
      return;
    }

    switch (action) {
      case 'unsubscribe':
        this.#leave(session, (entry) => entry.client === client && entry.editor === String(args[1] ?? ''));
        break;
      case 'update':
        this.#update(session, client, args);
        break;
      case 'awareness':
        this.#broadcast(session, 'file collab awareness', [path, args[1]], client);
        break;
      case 'save':
        this.#save(session, client, args[1] === '1', typeof args[2] === 'string' ? args[2] : null);
        break;
      case 'reload':
        this.#load(session);
        this.#broadcast(session, 'file collab conflict', [path, null]);
        for (const entry of session.subscriptions) this.#sync(session, entry);
        break;
    }
  }

  disconnect(client: SocketClient) {
    for (const session of this.#sessions.values()) this.#leave(session, (entry) => entry.client === client);
  }

  /** Tells open editors about a write, rename or delete that happened outside of their session. */
  fileChanged(changed: string) {
    const inside = changed === '/' ? '/' : `${changed}/`;
    for (const session of this.#sessions.values()) {
      if (session.path !== changed && !session.path.startsWith(inside)) continue;

      const node = this.#runtime.fs.find(session.path);
      const content = node?.type === 'file' ? node.content.toString() : null;
      if (content === session.baseline) continue;

      if (content !== null && !session.dirty) {
        this.#replaceText(session, content);
        session.baseline = content;
        continue;
      }
      session.conflict = { hash: content === null ? null : hash(content), deleted: content === null };
      this.#broadcast(session, 'file collab conflict', [session.path, session.conflict]);
    }
  }

  #subscribe(client: SocketClient, path: string, rawPath: string, editor: string) {
    let session = this.#sessions.get(path);
    if (!session) {
      if (this.#runtime.fs.find(path)?.type !== 'file') {
        return client.send('file collab error', [path, 'file not found']);
      }
      session = {
        path,
        doc: new Y.Doc(),
        epoch: '',
        dirty: false,
        conflict: null,
        baseline: '',
        subscriptions: [],
        chunks: new Map(),
      };
      this.#load(session);
      this.#sessions.set(path, session);
    }

    session.subscriptions = session.subscriptions.filter((entry) => entry.client !== client || entry.editor !== editor);
    const subscription = { client, editor, rawPath };
    session.subscriptions.push(subscription);
    this.#sync(session, subscription);
    this.#participants(session);
  }

  #load(session: Session) {
    const node = this.#runtime.fs.find(session.path);
    session.baseline = node?.type === 'file' ? node.content.toString() : '';
    session.doc = new Y.Doc();
    session.doc.getText('content').insert(0, session.baseline);
    session.epoch = token(12);
    session.dirty = false;
    session.conflict = null;
    session.chunks.clear();
  }

  #sync(session: Session, { client, rawPath }: Subscription) {
    const { path, doc, dirty, conflict, epoch } = session;
    client.send('file collab sync', [
      path,
      Y.encodeStateAsUpdate(doc),
      { dirty, conflict, epoch },
      rawPath,
      Y.encodeStateVector(doc),
    ]);
  }

  #replaceText(session: Session, content: string) {
    const text = session.doc.getText('content');
    const before = Y.encodeStateVector(session.doc);
    session.doc.transact(() => {
      text.delete(0, text.length);
      text.insert(0, content);
    });
    this.#broadcast(session, 'file collab update', [session.path, Y.encodeStateAsUpdate(session.doc, before)]);
  }

  #update(session: Session, client: SocketClient, args: unknown[]) {
    const key = `${client.id}:${String(args[3] ?? '')}`;
    const chunks = [...(session.chunks.get(key) ?? []), args[2] as Uint8Array];
    if (args[1] !== '1') {
      session.chunks.set(key, chunks);
      return;
    }

    session.chunks.delete(key);
    const update = new Uint8Array(Buffer.concat(chunks));
    try {
      Y.applyUpdate(session.doc, update);
    } catch {
      return client.send('file collab error', [session.path, 'resync']);
    }
    session.dirty = session.doc.getText('content').toString() !== session.baseline;

    for (const entry of session.subscriptions) {
      if (`${entry.client.id}:${entry.editor}` !== key) {
        entry.client.send('file collab update', [session.path, update]);
      }
    }
  }

  #save(session: Session, client: SocketClient, force: boolean, expected: string | null) {
    const node = this.#runtime.fs.find(session.path);
    const current = node?.type === 'file' ? node.content.toString() : null;
    // overwriting is confirmed for the content the user was shown, not for whatever came after it
    const stale = force
      ? expected !== null && current !== null && hash(current) !== expected
      : current !== session.baseline;
    if (stale) {
      session.conflict = { hash: current === null ? null : hash(current), deleted: current === null };
      this.#broadcast(session, 'file collab conflict', [session.path, session.conflict]);
      return;
    }

    const content = session.doc.getText('content').toString();
    session.baseline = content;
    session.dirty = false;
    session.conflict = null;
    const revision = this.#runtime.writeFile(session.path, content, client.user);
    this.#broadcast(session, 'file collab saved', [session.path, { user: client.user.uuid, revision_id: revision.id }]);
  }

  #leave(session: Session, matches: (entry: Subscription) => boolean) {
    session.subscriptions = session.subscriptions.filter((entry) => !matches(entry));
    if (session.subscriptions.length === 0) this.#sessions.delete(session.path);
    else this.#participants(session);
  }

  #participants(session: Session) {
    const users = new Map(session.subscriptions.map(({ client }) => [client.user.uuid, client.user]));
    this.#broadcast(session, 'file collab participants', [
      session.path,
      Array.from(users.values(), (user) => ({ user: user.uuid, name: user.username, avatar: user.avatar })),
    ]);
  }

  #broadcast(session: Session, event: string, args: unknown[], except?: SocketClient) {
    for (const client of new Set(session.subscriptions.map((entry) => entry.client))) {
      if (client !== except) client.send(event, args);
    }
  }
}

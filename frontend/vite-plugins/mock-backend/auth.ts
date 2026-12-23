import { createHmac, randomInt } from 'node:crypto';
import type { Database } from './db.ts';
import { type Context, HttpError } from './http.ts';
import { ago, MINUTE, now, type Row, seedUuid, token } from './util.ts';

export interface Session {
  uuid: string;
  user: Row;
  /** The most recent reauthentication, `full` covers everything `any` does. */
  reauthentication: { level: 'any' | 'full'; expires: number } | null;
  /** WebAuthn options and account changes waiting for their second step. */
  pending: Row;
}

/** Every emailed or generated one-time code is accepted as this one, next to real authenticator codes. */
export const MOCK_CODE = '123456';
export const MOCK_PASSWORD = 'password';

const sessions = new WeakMap<Database, Map<string, Session>>();
const sessionsOf = (db: Database) => {
  let map = sessions.get(db);
  if (!map) sessions.set(db, (map = new Map()));
  return map;
};

const cookieName = (db: Database): string => db.settings.app.session_cookie;

export function parseCookie(header: string | undefined, name: string): string | null {
  for (const part of header?.split(';') ?? []) {
    const [key, ...value] = part.trim().split('=');
    if (key === name) return decodeURIComponent(value.join('='));
  }
  return null;
}

function openSession(db: Database, user: Row, id: string, headers: Context['headers']): Session {
  const session: Session = { uuid: seedUuid(`session ${id}`), user, reauthentication: null, pending: {} };
  sessionsOf(db).set(id, session);
  db.sessions.unshift({
    uuid: session.uuid,
    user_uuid: user.uuid,
    ip: '127.0.0.1',
    user_agent: headers['user-agent'] ?? 'unknown',
    last_used: now(),
    created: now(),
  });
  return session;
}

/** Restores a session from its cookie. The cookie names its user, so logins survive a dev server restart. */
export function resolveSession(db: Database, headers: Context['headers']): Session | null {
  const id = parseCookie(headers.cookie, cookieName(db));
  if (!id) return null;

  let session = sessionsOf(db).get(id);
  if (!session) {
    const user = db.users.find((entry) => entry.uuid === id.split('.')[0]);
    if (!user || revoked.has(id)) return null;
    session = openSession(db, user, id, headers);
  }

  const row = db.sessions.find((entry) => entry.uuid === session.uuid);
  if (!row || !db.users.includes(session.user) || session.user.suspended) {
    revoked.add(id);
    sessionsOf(db).delete(id);
    return null;
  }
  row.last_used = now();
  return session;
}

const revoked = new Set<string>();

function setSessionCookie(ctx: Context, value: string, maxAge: number) {
  // over https the dev server may sit in the frame of an online editor, which only gets partitioned cookies
  const site = ctx.origin.startsWith('https:') ? 'SameSite=None; Secure; Partitioned' : 'SameSite=Lax';
  ctx.setCookie(`${cookieName(ctx.db)}=${value}; Path=/; HttpOnly; ${site}; Max-Age=${maxAge}`);
}

export function login(ctx: Context, user: Row, using = 'password'): Row {
  if (user.suspended) throw new HttpError(403, 'user is suspended');
  const id = `${user.uuid}.${token()}`;
  openSession(ctx.db, user, id, ctx.headers);
  setSessionCookie(ctx, id, 2_592_000);
  ctx.db.log({ scope: 'user' }, user, 'auth:success', { using });
  return { type: 'completed', user: ctx.db.renderFullUser(user) };
}

export function logout(ctx: Context) {
  const { db } = ctx;
  const index = db.sessions.findIndex((entry) => entry.uuid === ctx.session?.uuid);
  if (index !== -1) db.sessions.splice(index, 1);
  setSessionCookie(ctx, '', 0);
}

export function requireReauthentication(ctx: Context, level: 'any' | 'full') {
  // an impersonated account is not the one that would have to confirm its identity
  if (ctx.session && ctx.user !== ctx.session.user) {
    throw new HttpError(403, 'this action is not available while impersonating a user');
  }
  const current = ctx.session?.reauthentication;
  if (current && current.expires > Date.now() && (level === 'any' || current.level === 'full')) return;
  throw new HttpError(403, 'reauthentication required', { 'calagopus-reauthentication': level });
}

export function reauthenticate(ctx: Context, level: 'any' | 'full') {
  ctx.session!.reauthentication = {
    level,
    expires: Date.now() + ctx.db.settings.app.reauthentication_window_seconds * 1000,
  };
}

// one-time codes

const BASE32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

export const createTotpSecret = () => Array.from({ length: 32 }, () => BASE32[randomInt(32)]).join('');
export const createRecoveryCodes = () =>
  Array.from({ length: 10 }, () => Array.from({ length: 10 }, () => randomInt(36).toString(36)).join(''));

function totp(secret: string, step: number): string {
  const bits = Array.from(secret, (char) => BASE32.indexOf(char).toString(2).padStart(5, '0')).join('');
  const key = Buffer.from((bits.match(/.{8}/g) ?? []).map((byte) => parseInt(byte, 2)));
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(step));
  const digest = createHmac('sha1', key).update(counter).digest();
  const offset = digest[digest.length - 1] & 15;
  return String((digest.readUInt32BE(offset) & 0x7fffffff) % 1_000_000).padStart(6, '0');
}

export function checkTotp(secret: string | null, code: string): boolean {
  if (secret === null) return false;
  const step = Math.floor(Date.now() / 30_000);
  return code === MOCK_CODE || [-1, 0, 1].some((drift) => totp(secret, step + drift) === code);
}

/** Checks a second factor, which can also be a recovery code that is used up by this. */
export function checkCode(user: Row, code: string, method = 'totp'): boolean {
  if (String(code).length === 10) {
    const index = user.recovery_codes.indexOf(code);
    if (index !== -1) user.recovery_codes.splice(index, 1);
    return index !== -1;
  }
  if (method === 'email') return code === MOCK_CODE;
  if (!checkTotp(user.totp_secret, code)) return false;
  user.totp_last_used = now();
  return true;
}

export const isRecent = (created: string, minutes = 15) => created > ago(minutes * MINUTE);

// webauthn, without verifying signatures

/** Browsers only accept the host the page was loaded from. */
const relyingParty = (ctx: Context) => new URL(ctx.origin).hostname;

export const creationOptions = (ctx: Context, discoverable: boolean): Row => ({
  publicKey: {
    challenge: token(32),
    rp: { id: relyingParty(ctx), name: ctx.db.settings.app.name },
    user: {
      id: Buffer.from(ctx.user.uuid).toString('base64url'),
      name: ctx.user.username,
      displayName: ctx.user.username,
    },
    pubKeyCredParams: [-7, -257].map((alg) => ({ type: 'public-key', alg })),
    excludeCredentials: allowed(ctx.db, ctx.user),
    authenticatorSelection: { residentKey: discoverable ? 'required' : 'discouraged', userVerification: 'preferred' },
    timeout: 60_000,
    attestation: 'none',
  },
});

const allowed = (db: Database, user: Row | null): Row[] =>
  db.securityKeys
    .filter((key) => key.user_uuid === user?.uuid && key.credential_id)
    .map((key) => ({ type: 'public-key', id: key.credential_id }));

export const requestOptions = (ctx: Context, user: Row | null): Row => ({
  publicKey: {
    challenge: token(32),
    rpId: relyingParty(ctx),
    allowCredentials: allowed(ctx.db, user),
    userVerification: 'preferred',
    timeout: 60_000,
  },
});

/** Finds the registered key a browser credential belongs to. */
export function resolveCredential(db: Database, credential: Row | undefined): { key: Row; user: Row } {
  const key = db.securityKeys.find((entry) => entry.credential_id && entry.credential_id === credential?.id);
  const user = db.users.find((entry) => entry.uuid === key?.user_uuid);
  if (!key || !user) throw new HttpError(403, 'failed to verify security key');
  key.last_used = now();
  return { key, user };
}

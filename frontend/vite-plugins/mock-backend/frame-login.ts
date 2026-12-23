import type { IncomingMessage } from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import type { Row } from './util.ts';

const SCRIPT = path.resolve(import.meta.dirname, 'frame-login.js');

/** The cookies of frames that named themselves, kept across dev server restarts like those in a browser. */
const frames: Map<string, Map<string, string>> = ((globalThis as Row).calagopusMockFrames ??= new Map());

export const frameLoginScript = () => fs.readFileSync(SCRIPT, 'utf8');

/**
 * Puts the cookies kept for a frame on its request, see `frame-login.js`. Returns what stores new ones, or null for
 * every other request, where the browser takes care of both.
 */
export function restoreFrameCookies(req: IncomingMessage): ((cookie: string) => void) | null {
  const frame = new URL(req.url ?? '/', 'http://localhost').searchParams.get('mock_frame');
  if (!frame) return null;

  let cookies = frames.get(frame);
  if (!cookies) frames.set(frame, (cookies = new Map()));
  req.headers.cookie = Array.from(cookies, ([name, value]) => `${name}=${value}`).join('; ');

  return (cookie) => {
    const [pair] = cookie.split(';');
    const separator = pair.indexOf('=');
    cookies.set(pair.slice(0, separator), pair.slice(separator + 1));
  };
}

/* eslint-disable @typescript-eslint/no-explicit-any */
import { randomBytes, createHmac, timingSafeEqual } from 'node:crypto';

const SESSION_DURATION = 24 * 60 * 60 * 1000;

let _sessionSecret: string | null = null;

function getSecret(): string {
  if (_sessionSecret) return _sessionSecret;
  const s =
    (import.meta.env as any).SESSION_SECRET ||
    (import.meta.env as any).KEYSTATIC_SECRET ||
    randomBytes(32).toString('hex');
  _sessionSecret = s;
  return s;
}

export function createSessionToken(username: string): string {
  const secret = getSecret();
  const expiresAt = Date.now() + SESSION_DURATION;
  const payload = `${username}|${expiresAt}`;
  const hmac = createHmac('sha256', secret).update(payload).digest('hex');
  const token = Buffer.from(`${payload}|${hmac}`).toString('base64url');
  return token;
}

export function verifySessionToken(token: string): { username: string; expiresAt: number } | null {
  try {
    const decoded = Buffer.from(token, 'base64url').toString('utf-8');
    const parts = decoded.split('|');
    if (parts.length !== 3) return null;

    const [username, expiresAtStr, signature] = parts;
    const expiresAt = Number(expiresAtStr);

    if (Date.now() > expiresAt) return null;

    const secret = getSecret();
    const payload = `${username}|${expiresAtStr}`;
    const expected = createHmac('sha256', secret).update(payload).digest('hex');

    if (!timingSafeEqual(Buffer.from(signature), Buffer.from(expected))) return null;

    return { username, expiresAt };
  } catch {
    return null;
  }
}

import crypto from 'node:crypto';
import { SESSION_SECRET } from './session-secret.generated.js';

const SESSION_SECONDS = 30 * 24 * 60 * 60;
const OAUTH_STATE_SECONDS = 10 * 60;

function signPayload(payload) {
  const body = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const signature = crypto.createHmac('sha256', SESSION_SECRET).update(body).digest('base64url');
  return `${body}.${signature}`;
}

function readPayload(token) {
  if (typeof token !== 'string' || token.length > 4096) return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [body, receivedSignature] = parts;
  const expectedSignature = crypto.createHmac('sha256', SESSION_SECRET).update(body).digest('base64url');
  const received = Buffer.from(receivedSignature);
  const expected = Buffer.from(expectedSignature);
  if (received.length !== expected.length || !crypto.timingSafeEqual(received, expected)) return null;
  try {
    const payload = JSON.parse(Buffer.from(body, 'base64url').toString('utf8'));
    const now = Math.floor(Date.now() / 1000);
    if (!Number.isInteger(payload.iat) || !Number.isInteger(payload.exp)) return null;
    if (payload.iat > now + 60 || payload.exp <= now) return null;
    return payload;
  } catch {
    return null;
  }
}

export function createSession(displayName, provider = 'Direct') {
  const now = Math.floor(Date.now() / 1000);
  const name = String(displayName || '').trim().slice(0, 70);
  const payload = { purpose: 'session', displayName: name, provider, iat: now, exp: now + SESSION_SECONDS };
  const token = signPayload(payload);
  return { token, displayName: name, provider, createdAt: new Date(now * 1000) };
}

export function readSession(token) {
  const payload = readPayload(token);
  if (!payload || payload.purpose !== 'session' || !payload.displayName) return null;
  return {
    token,
    displayName: String(payload.displayName).slice(0, 70),
    provider: payload.provider === 'Google' ? 'Google' : 'Direct',
    createdAt: new Date(payload.iat * 1000),
  };
}

export function createOAuthState() {
  const now = Math.floor(Date.now() / 1000);
  return signPayload({ purpose: 'google-oauth-state', nonce: crypto.randomBytes(18).toString('base64url'), iat: now, exp: now + OAUTH_STATE_SECONDS });
}

export function verifyOAuthState(token) {
  const payload = readPayload(token);
  return Boolean(payload && payload.purpose === 'google-oauth-state' && typeof payload.nonce === 'string');
}

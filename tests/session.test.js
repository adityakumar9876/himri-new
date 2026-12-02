import test from 'node:test';
import assert from 'node:assert/strict';
import { createOAuthState, createSession, readSession, verifyOAuthState } from '../server/session.js';

test('stateless session token survives independent verification', () => {
  const created = createSession('HiMRI Demo User');
  const restored = readSession(created.token);
  assert.ok(restored);
  assert.equal(restored.displayName, 'HiMRI Demo User');
  assert.equal(restored.provider, 'Direct');
});

test('session token tampering is rejected', () => {
  const created = createSession('HiMRI Demo User');
  const altered = `${created.token.slice(0, -1)}${created.token.endsWith('a') ? 'b' : 'a'}`;
  assert.equal(readSession(altered), null);
});

test('Google OAuth state is signed and time-limited', () => {
  const state = createOAuthState();
  assert.equal(verifyOAuthState(state), true);
  assert.equal(verifyOAuthState(`${state}x`), false);
});

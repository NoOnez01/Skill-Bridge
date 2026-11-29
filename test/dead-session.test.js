import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isDeadSession } from '../src/auth/supabase-auth.js';

test('isDeadSession: deleted account or revoked session signs the browser out', () => {
  assert.equal(isDeadSession({ status: 403, code: 'user_not_found', message: 'User from sub claim in JWT does not exist' }), true);
  assert.equal(isDeadSession({ code: 'session_not_found' }), true);
  assert.equal(isDeadSession({ status: 401, message: 'invalid JWT' }), true);
  assert.equal(isDeadSession({ message: 'User from sub claim in JWT does not exist' }), true);
});

test('isDeadSession: no error, network trouble and server errors keep the user signed in', () => {
  assert.equal(isDeadSession(null), false);
  assert.equal(isDeadSession(undefined), false);
  assert.equal(isDeadSession({ message: 'Failed to fetch' }), false);
  assert.equal(isDeadSession({ status: 500, message: 'Internal error' }), false);
  assert.equal(isDeadSession({ status: 0, name: 'AuthRetryableFetchError', message: 'fetch failed' }), false);
});

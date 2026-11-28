import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createClickGuard } from '../src/ui/click-guard.js';

test('a click right after a successful action is ignored', () => {
  let t = 1000;
  const guard = createClickGuard(500, () => t);
  assert.equal(guard.allow(), true);
  guard.acted();
  t += 120;
  assert.equal(guard.allow(), false);
  t += 400;
  assert.equal(guard.allow(), true);
});

test('without a prior action every click is allowed', () => {
  const guard = createClickGuard(500, () => 0);
  assert.equal(guard.allow(), true);
  assert.equal(guard.allow(), true);
});

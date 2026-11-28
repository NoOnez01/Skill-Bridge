import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseRoute } from '../src/ui/router.js';

test('parses path segments and query', () => {
  assert.deepEqual(parseRoute('#/workshops/w1'), { path: ['workshops', 'w1'], query: {} });
  assert.deepEqual(parseRoute('#/search?q=%E0%B8%81&track=&min=50'), { path: ['search'], query: { q: 'ก', track: '', min: '50' } });
});

test('empty or junk hashes give an empty path', () => {
  assert.deepEqual(parseRoute(''), { path: [], query: {} });
  assert.deepEqual(parseRoute('#'), { path: [], query: {} });
  assert.deepEqual(parseRoute('#/'), { path: [], query: {} });
});

test('malformed percent-encoding does not throw', () => {
  assert.deepEqual(parseRoute('#/profile/%E0%A4'), { path: ['profile', '%E0%A4'], query: {} });
});

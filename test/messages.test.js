import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { ERROR_TEXT } from '../src/ui/messages.js';

test('every error code the domain and store can return has Thai text', () => {
  const sources = ['src/store.js', 'src/domain/hire.js', 'src/domain/workshop.js']
    .map((f) => readFileSync(f, 'utf8')).join('\n');
  const codes = new Set([...sources.matchAll(/(?:fail\(|error: )'([a-z_]+)'/g)].map((m) => m[1]));
  assert.ok(codes.size >= 10, `only found ${codes.size} codes`);
  for (const code of codes) assert.ok(ERROR_TEXT[code], `missing Thai text for ${code}`);
});

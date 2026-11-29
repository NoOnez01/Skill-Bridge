import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { SUPABASE_JS_URL, SUPABASE_ANON_KEY } from '../src/config.js';

const root = new URL('..', import.meta.url);
const index = readFileSync(new URL('index.html', root), 'utf8');
const csp = index.match(/http-equiv="Content-Security-Policy" content="([^"]+)"/)?.[1] ?? '';
const directive = (name) => csp.split(';').map((d) => d.trim()).find((d) => d.startsWith(`${name} `)) ?? '';

test('CSP: scripts only from this site; no plugins, base or foreign forms', () => {
  assert.equal(directive('script-src'), "script-src 'self'");
  assert.equal(directive('object-src'), "object-src 'none'");
  assert.equal(directive('base-uri'), "base-uri 'self'");
  assert.equal(directive('form-action'), "form-action 'self'");
  assert.match(directive('connect-src'), /https:\/\/xcxvcuqhwmqbhpmpjqku\.supabase\.co/);
  assert.doesNotMatch(csp, /unsafe-eval/);
  assert.match(index, /<meta name="referrer" content="no-referrer">/);
});

test('the Supabase SDK is served from this site, not a CDN', () => {
  assert.match(SUPABASE_JS_URL, /\/src\/vendor\/supabase-js-2\.49\.4\.js$/);
  assert.ok(statSync(new URL('src/vendor/supabase-js-2.49.4.js', root)).size > 100_000);
  assert.doesNotMatch(index, /<script[^>]+src="https?:/);
});

test('only the public anon key is in the source; no server secrets', () => {
  const role = JSON.parse(Buffer.from(SUPABASE_ANON_KEY.split('.')[1], 'base64url').toString()).role;
  assert.equal(role, 'anon');
  const files = [];
  const walk = (dir) => { for (const f of readdirSync(dir)) { const p = join(dir, f); if (statSync(p).isDirectory()) { if (f !== 'vendor') walk(p); } else if (/\.(js|ts|html)$/.test(f)) files.push(p); } };
  walk(fileURLToPath(new URL('src', root)));
  walk(fileURLToPath(new URL('supabase/functions', root)));
  for (const f of files) {
    const text = readFileSync(f, 'utf8');
    assert.doesNotMatch(text, /sk-ant-[A-Za-z0-9]|"role":"service_role"|sb_secret_/, f);
    for (const jwt of text.match(/eyJ[A-Za-z0-9_-]+\.eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+/g) ?? []) {
      assert.equal(JSON.parse(Buffer.from(jwt.split('.')[1], 'base64url').toString()).role, 'anon', f);
    }
  }
});

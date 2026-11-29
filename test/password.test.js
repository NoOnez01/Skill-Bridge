import { test } from 'node:test';
import assert from 'node:assert/strict';
import { passwordProblem } from '../src/domain/password.js';
import { createStore } from '../src/store.js';
import { renderSettings } from '../src/ui/views/settings.js';
import { ERROR_TEXT } from '../src/ui/format.js';

test('passwordProblem: length, letters + digits, matching confirmation', () => {
  assert.equal(passwordProblem('abc123', 'abc123'), 'password_short');
  assert.equal(passwordProblem('abcdefgh', 'abcdefgh'), 'password_weak');
  assert.equal(passwordProblem('12345678', '12345678'), 'password_weak');
  assert.equal(passwordProblem('abcd1234', 'abcd1235'), 'password_mismatch');
  assert.equal(passwordProblem('a1'.repeat(40), 'a1'.repeat(40)), 'password_long');
  assert.equal(passwordProblem('ผ้าทอ2569ab', 'ผ้าทอ2569ab'), '');
  for (const code of ['password_short', 'password_weak', 'password_mismatch', 'password_long']) assert.ok(ERROR_TEXT[code], code);
});

const settingsFor = (linked) => {
  const store = createStore({ storage: { getItem: () => null, setItem() {} } });
  store.dispatch({ type: 'login', personId: 'u1' });
  return renderSettings(store.getState(), store.now(), linked);
};

test('settings: a LINE account with an email can add a password (same account, same data)', () => {
  const out = settingsFor({ status: 'ready', email: 'line.user@example.com', identities: [{ provider: 'custom:line', email: '' }] });
  assert.match(out, /<form[^>]+data-real="set-password"/);
  assert.match(out, /line\.user@example\.com/);
  assert.equal((out.match(/type="password"[^>]*autocomplete="new-password"/g) ?? []).length, 2);
  assert.match(out, /ตั้งรหัสผ่าน/);
});

test('settings: an email account gets "change password"; a LINE account without email is told why it cannot', () => {
  const withPw = settingsFor({ status: 'ready', email: 'a@example.com', identities: [{ provider: 'email', email: 'a@example.com' }] });
  assert.match(withPw, /เปลี่ยนรหัสผ่าน/);
});

test('settings: a LINE account without email can add an email and a password together', () => {
  const noEmail = settingsFor({ status: 'ready', email: '', identities: [{ provider: 'custom:line', email: '' }] });
  assert.doesNotMatch(noEmail, /data-real="set-password"/);
  assert.match(noEmail, /<form[^>]+data-real="add-email-password"/);
  assert.match(noEmail, /<input id="add-email" name="email" type="email"[^>]*required/);
  assert.equal((noEmail.match(/type="password"[^>]*autocomplete="new-password"/g) ?? []).length, 2);
  assert.match(noEmail, /ลิงก์ยืนยัน/);
});

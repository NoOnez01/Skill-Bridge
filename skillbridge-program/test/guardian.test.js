import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isValidThaiId, guardianFormCheck, inviteUrl, lineShareUrl, CONSENT_VERSION } from '../src/auth/guardian.js';

// 1101700203450 is a checksum-valid sample number (not a real person).
test('Thai ID checksum', () => {
  assert.equal(isValidThaiId('1101700203450'), true);
  assert.equal(isValidThaiId('1-1017-00203-45-0'), true, 'dashes ignored');
  assert.equal(isValidThaiId('1101700203452'), false);
  assert.equal(isValidThaiId('110170020345'), false);
  assert.equal(isValidThaiId(''), false);
});

test('guardian form check mirrors the database rules', () => {
  const ok = { guardianName: 'สมศรี ใจดี', relationship: 'mother', idNumber: '1101700203450', birthDate: '1980-05-01', signedName: 'สมศรี ใจดี', agree: 'on' };
  const today = '2026-11-28';
  assert.deepEqual(guardianFormCheck(ok, today), { ok: true });
  assert.deepEqual(guardianFormCheck({ ...ok, guardianName: ' ' }, today), { ok: false, error: 'empty' });
  assert.deepEqual(guardianFormCheck({ ...ok, relationship: 'uncle' }, today), { ok: false, error: 'bad_relationship' });
  assert.deepEqual(guardianFormCheck({ ...ok, idNumber: '1101700203452' }, today), { ok: false, error: 'bad_id_number' });
  assert.deepEqual(guardianFormCheck({ ...ok, birthDate: '2007-01-01' }, today), { ok: false, error: 'guardian_too_young' });
  assert.deepEqual(guardianFormCheck({ ...ok, agree: undefined }, today), { ok: false, error: 'consent_required' });
  assert.match(CONSENT_VERSION, /^\d{4}-\d{2}-\d{2}/);
});

test('invite and LINE share links', () => {
  assert.equal(inviteUrl('https://x.test/app/', 'abc123'), 'https://x.test/app/#/guardian?t=abc123');
  const share = lineShareUrl('กดลิงก์ https://x.test/');
  assert.ok(share.startsWith('https://line.me/R/share?text='));
  assert.equal(decodeURIComponent(share.split('text=')[1]), 'กดลิงก์ https://x.test/');
});

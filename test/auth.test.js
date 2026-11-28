import { test } from 'node:test';
import { PDPA_VERSION } from '../src/domain/pdpa.js';
import assert from 'node:assert/strict';
import { personFromProfile, onboardingRow, displayNameFrom } from '../src/auth/profile.js';
import { createStore } from '../src/store.js';

const user = { id: '7f1c0000-0000-4000-8000-000000000001', email: 'real@x.test', user_metadata: { name: 'สมใจ LINE' }, app_metadata: { provider: 'custom:line' } };

test('displayNameFrom prefers provider name, then email prefix', () => {
  assert.equal(displayNameFrom(user), 'สมใจ LINE');
  assert.equal(displayNameFrom({ email: 'abc@x.test', user_metadata: {} }), 'abc');
  assert.equal(displayNameFrom({ user_metadata: { full_name: 'Full' } }), 'Full');
  assert.equal(displayNameFrom({}), '');
});

test('onboardingRow validates and builds the insert row', () => {
  const today = '2026-11-28';
  assert.deepEqual(onboardingRow(user, { kind: 'user', name: ' ', birthDate: '2000-01-01' }, today), { ok: false, error: 'empty' });
  assert.deepEqual(onboardingRow(user, { kind: 'user', name: 'ก', birthDate: '' }, today), { ok: false, error: 'bad_birthdate' });
  assert.deepEqual(onboardingRow(user, { kind: 'user', name: 'ก', birthDate: '2013-01-01' }, today), { ok: false, error: 'too_young' });
  assert.deepEqual(onboardingRow(user, { kind: 'user', name: ' ก ', birthDate: '2008-01-01' }, today), { ok: false, error: 'consent_required' }, 'PDPA consent is required');
  assert.deepEqual(onboardingRow(user, { kind: 'user', name: ' ก ', birthDate: '2008-01-01', pdpa: 'on' }, today),
    { ok: true, row: { id: user.id, kind: 'user', name: 'ก', birth_date: '2008-01-01', employer_type: null, pdpa_version: PDPA_VERSION } });
  // Sign-up is user-only now: users aged 20+ get the employer menu instead of a separate employer account.
  assert.deepEqual(onboardingRow(user, { kind: 'employer', name: 'ร้าน', employerType: 'juristic' }, today), { ok: false, error: 'wrong_role' });
  assert.deepEqual(onboardingRow(user, { kind: 'admin', name: 'x' }, today), { ok: false, error: 'wrong_role' });
});

test('personFromProfile maps a profile row to an app person without ID data', () => {
  const p = personFromProfile(user, { id: user.id, kind: 'user', name: 'สมใจ', birth_date: '2008-01-01', guardian_verified: true, employer_type: null, verification: 'pending' });
  assert.equal(p.id, `sb:${user.id}`);
  assert.equal(p.kind, 'user');
  assert.equal(p.birthDate, '2008-01-01');
  assert.equal(p.guardianVerified, true);
  assert.equal(p.email, 'real@x.test');
  assert.equal(p.real, true);
  for (const k of ['idNumber', 'idCardImage', 'password']) assert.ok(!(k in p));
  const e = personFromProfile({ ...user, email: undefined }, { id: user.id, kind: 'employer', name: 'ร้าน', birth_date: null, guardian_verified: false, employer_type: 'individual', verification: 'pending' });
  assert.equal(e.verification, 'pending');
  assert.equal(e.requestedType, 'individual');
  assert.equal(e.email, '');
});

test('externalLogin signs a real account in; only sb: ids are accepted', () => {
  const store = createStore({ storage: { getItem: () => null, setItem() {} }, now: () => '2026-11-28T09:00:00Z' });
  const person = personFromProfile(user, { id: user.id, kind: 'user', name: 'สมใจ', birth_date: '2000-01-01', guardian_verified: false, employer_type: null, verification: 'pending' });
  assert.deepEqual(store.dispatch({ type: 'externalLogin', person: { ...person, id: 'u1' } }), { ok: false, error: 'wrong_role' });
  assert.equal(store.dispatch({ type: 'externalLogin', person }).ok, true);
  assert.equal(store.getState().session, person.id);
  assert.equal(store.getState().people[person.id].name, 'สมใจ');
  assert.equal(store.getState().people[person.id].verified, true, 'adult user is verified');
});

test('personFromProfile carries the team admin flag', () => {
  const p = personFromProfile(user, { id: user.id, kind: 'user', name: 'x', birth_date: '2000-01-01', guardian_verified: false, employer_type: null, verification: 'pending', is_admin: true });
  assert.equal(p.admin, true);
  assert.equal(personFromProfile(user, { id: user.id, kind: 'user', name: 'x', birth_date: '2000-01-01', guardian_verified: false, employer_type: null, verification: 'pending' }).admin, false);
});

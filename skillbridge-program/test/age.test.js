import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ageOn, eligibility } from '../src/domain/age.js';

const TODAY = '2026-11-28';
const e = (birthDate, guardianVerified, ageVerified = true) => eligibility({ birthDate, guardianVerified, ageVerified }, TODAY);

test('ageOn counts a birthday that falls today', () => {
  assert.equal(ageOn('2011-11-28', TODAY), 15);
  assert.equal(ageOn('2011-11-29', TODAY), 14);
});

test('ageOn treats 29 Feb birthdays as 1 Mar in non-leap years', () => {
  assert.equal(ageOn('2008-02-29', '2026-02-28'), 17);
  assert.equal(ageOn('2008-02-29', '2026-03-01'), 18);
  assert.equal(ageOn('2008-02-29', '2028-02-29'), 20);
});

test('under 15 is blocked entirely', () => {
  assert.deepEqual(e('2012-01-01', true), {
    tier: 'blocked', needsGuardian: false, canUse: false,
    canWorkshop: false, canAcceptJobs: false, canChat: false,
  });
});

test('15-17 with guardian can do workshops only', () => {
  assert.deepEqual(e('2010-01-01', true), {
    tier: 'minor', needsGuardian: true, needsAgeCheck: false, canUse: true,
    canWorkshop: true, canAcceptJobs: false, canChat: false,
  });
});

test('15-19 without guardian verification can do nothing', () => {
  assert.equal(e('2010-01-01', false).canUse, false);
  assert.equal(e('2010-01-01', false).canWorkshop, false);
  assert.equal(e('2008-01-01', false).canChat, false);
});

test('18-19 with guardian get every feature', () => {
  assert.deepEqual(e('2008-01-01', true), {
    tier: 'young', needsGuardian: true, needsAgeCheck: false, canUse: true,
    canWorkshop: true, canAcceptJobs: true, canChat: true,
  });
});

test('20 and over need no guardian', () => {
  assert.deepEqual(e('2006-11-28', false), {
    tier: 'adult', needsGuardian: false, needsAgeCheck: false, canUse: true,
    canWorkshop: true, canAcceptJobs: true, canChat: true,
  });
});

test('localDate uses the Bangkok calendar date, not UTC', async () => {
  const { localDate } = await import('../src/domain/age.js');
  assert.equal(localDate('2026-11-28T16:59:59Z'), '2026-11-28');
  assert.equal(localDate('2026-11-28T17:30:00Z'), '2026-11-29');
});

test('eligibility supports public ageGroup when birthDate is omitted', () => {
  assert.deepEqual(eligibility({ ageGroup: 'minor', guardianVerified: true }, TODAY), {
    tier: 'minor', needsGuardian: true, needsAgeCheck: false, canUse: true, canWorkshop: true, canAcceptJobs: false, canChat: false,
  });
  assert.equal(eligibility({ ageGroup: 'young', guardianVerified: false }, TODAY).canUse, false);
  assert.equal(eligibility({ ageGroup: 'adult', guardianVerified: false, ageVerified: true }, TODAY).canChat, true);
  // 20+ without the ID age check: workshops yes, work and chat no.
  const unchecked = eligibility({ ageGroup: 'adult', guardianVerified: false }, TODAY);
  assert.equal(unchecked.needsAgeCheck, true);
  assert.equal(unchecked.canWorkshop, true);
  assert.equal(unchecked.canAcceptJobs, false);
  assert.equal(unchecked.canChat, false);
  assert.equal(eligibility({ ageGroup: 'blocked', guardianVerified: true }, TODAY).canUse, false);
  assert.equal(eligibility({ guardianVerified: true }, TODAY).tier, 'blocked');
});

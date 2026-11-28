import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createStore, STORAGE_KEY } from '../src/store.js';
import { seed } from '../src/data/seed.js';
import { canSearch, eligibilityOf, unreadCount } from '../src/selectors.js';

const NOW = '2026-11-28T09:00:00Z';
const memoryStorage = (initial = {}) => {
  const data = { ...initial };
  return { data, getItem: (k) => (k in data ? data[k] : null), setItem: (k, v) => { data[k] = String(v); } };
};
const make = (storage = memoryStorage(), now = NOW) => createStore({ storage, now: () => now });
const as = (store, id) => assert.equal(store.dispatch({ type: 'login', personId: id }).ok, true);

test('seed: fictional personas with emails, no ID data, ages from the clock', () => {
  const s = seed(NOW);
  assert.equal(Object.keys(s.people).length, 9);
  for (const p of Object.values(s.people)) {
    assert.match(p.email, /@demo\.test$/);
    for (const k of ['idNumber', 'idCardImage', 'password']) assert.ok(!(k in p), `${p.id} has ${k}`);
  }
  const ages = Object.fromEntries(['u1', 'u2', 'u3', 'u4', 'u5'].map((id) => [id, eligibilityOf(s, id, NOW).tier]));
  assert.deepEqual(ages, { u1: 'adult', u2: 'young', u3: 'minor', u4: 'minor', u5: 'adult' });
});

test('signed out: only public actions run', () => {
  const store = make();
  assert.equal(store.getState().session, null);
  assert.deepEqual(store.dispatch({ type: 'sendMessage', chatId: 'ch1', text: 'x' }), { ok: false, error: 'signed_out' });
  assert.equal(store.dispatch({ type: 'advanceDays', days: 1 }).ok, true);
});

test('loginEmail signs in a known email case-insensitively and rejects unknown ones', () => {
  const store = make();
  assert.deepEqual(store.dispatch({ type: 'loginEmail', email: 'nobody@demo.test' }), { ok: false, error: 'unknown_email' });
  assert.equal(store.dispatch({ type: 'loginEmail', email: '  MINTRA@demo.test ' }).ok, true);
  assert.equal(store.getState().session, 'u1');
  store.dispatch({ type: 'logout' });
  assert.equal(store.getState().session, null);
});

test('signup creates a user or an employer and signs in', () => {
  const store = make();
  assert.deepEqual(store.dispatch({ type: 'signup', kind: 'user', name: 'เด็ก', email: 'kid@x.test', birthDate: '2013-01-01' }), { ok: false, error: 'too_young' });
  assert.deepEqual(store.dispatch({ type: 'signup', kind: 'user', name: 'ซ้ำ', email: 'mintra@demo.test', birthDate: '2000-01-01' }), { ok: false, error: 'email_taken' });
  assert.deepEqual(store.dispatch({ type: 'signup', kind: 'user', name: ' ', email: 'a@x.test', birthDate: '2000-01-01' }), { ok: false, error: 'empty' });
  const r = store.dispatch({ type: 'signup', kind: 'user', name: 'ใหม่', email: 'new@x.test', birthDate: '2008-01-01' });
  assert.equal(r.ok, true);
  const me = store.getState().people[store.getState().session];
  assert.equal(me.guardianVerified, false);
  assert.ok(!('password' in me));
  store.dispatch({ type: 'logout' });
  assert.equal(store.dispatch({ type: 'signup', kind: 'employer', name: 'ร้าน', email: 'shop@x.test', employerType: 'juristic' }).ok, true);
  const emp = store.getState().people[store.getState().session];
  assert.equal(emp.verification, 'pending');
  assert.equal(emp.requestedType, 'juristic');
});

test('the seeded e2/u5 job auto-closes on load', () => {
  assert.equal(make().getState().jobs.find((j) => j.id === 'j3').status, 'auto_closed');
});

test('gates: pending employer, under-18 user, blocks', () => {
  const store = make();
  as(store, 'e3');
  assert.deepEqual(store.dispatch({ type: 'hire', userId: 'u1', title: 'x' }), { ok: false, error: 'employer_unverified' });
  as(store, 'e1');
  assert.deepEqual(store.dispatch({ type: 'startChat', userId: 'u3' }), { ok: false, error: 'not_eligible' });
  assert.deepEqual(store.dispatch({ type: 'hire', userId: 'u3', title: 'x' }), { ok: false, error: 'not_eligible' });
  as(store, 'u1');
  assert.deepEqual(store.dispatch({ type: 'hire', userId: 'u1', title: 'x' }), { ok: false, error: 'wrong_role' });
  store.dispatch({ type: 'block', otherId: 'e1' });
  assert.deepEqual(store.dispatch({ type: 'sendMessage', chatId: 'ch1', text: 'x' }), { ok: false, error: 'blocked' });
});

test('hire flow notifies the other side and the guardian of an under-20 user', () => {
  const store = make();
  as(store, 'e1');
  const { jobId } = store.dispatch({ type: 'hire', userId: 'u2', title: 'โปสเตอร์' });
  as(store, 'u2');
  assert.equal(unreadCount(store.getState(), 'u2'), 1);
  assert.equal(store.dispatch({ type: 'jobAction', jobId, action: 'accept', from: 'offered' }).ok, true);
  const texts = store.getState().notifications.map((n) => [n.to, n.text]);
  assert.ok(texts.some(([to, text]) => to === 'guardian:u2' && text === 'ผู้ใช้ตกลงรับงาน: โปสเตอร์'));
  assert.ok(texts.some(([to]) => to === 'e1'));
  assert.deepEqual(store.dispatch({ type: 'jobAction', jobId, action: 'submit', from: 'offered' }), { ok: false, error: 'stale' });
  store.dispatch({ type: 'readNotifications' });
  assert.equal(unreadCount(store.getState(), 'u2'), 0);
});

test('reviews only on completed jobs, once per party; disputes by the parties only', () => {
  const store = make();
  as(store, 'u1');
  assert.deepEqual(store.dispatch({ type: 'review', jobId: 'j1', answers: {} }), { ok: false, error: 'already_reviewed' });
  as(store, 'e1');
  const { jobId } = store.dispatch({ type: 'hire', userId: 'u1', title: 'x' });
  assert.deepEqual(store.dispatch({ type: 'review', jobId, answers: {} }), { ok: false, error: 'not_completed' });
  as(store, 'e3');
  assert.deepEqual(store.dispatch({ type: 'disputeReview', reviewId: 'r1' }), { ok: false, error: 'wrong_role' });
  as(store, 'u1');
  assert.equal(store.dispatch({ type: 'disputeReview', reviewId: 'r1' }).ok, true);
});

test('workshops: submit, grade once per version, deadline', () => {
  const store = make();
  as(store, 'u2');
  assert.equal(store.dispatch({ type: 'submitVersion', workshopId: 'w1', cohortId: 'c1', text: 'ใช้สีและฟอนต์' }).ok, true);
  const sub = store.getState().submissions.find((s) => s.userId === 'u2' && s.workshopId === 'w1');
  assert.equal(store.dispatch({ type: 'requestGrade', submissionId: sub.id }).ok, true);
  assert.deepEqual(store.dispatch({ type: 'requestGrade', submissionId: sub.id }), { ok: false, error: 'already_graded' });
  as(store, 'u4');
  assert.deepEqual(store.dispatch({ type: 'submitVersion', workshopId: 'w1', cohortId: 'c1', text: 'x' }), { ok: false, error: 'not_eligible' });
  as(store, 'u2');
  store.dispatch({ type: 'advanceDays', days: 60 });
  assert.deepEqual(store.dispatch({ type: 'submitVersion', workshopId: 'w1', cohortId: 'c1', text: 'x' }), { ok: false, error: 'deadline_passed' });
});

test('talent search is verified-only; demo approvals unlock it', () => {
  const store = make();
  const s = () => store.getState();
  assert.equal(canSearch(s(), 'e1', NOW).ok, true);
  assert.equal(canSearch(s(), 'e3', NOW).ok, false);
  assert.equal(canSearch(s(), 'u4', NOW).ok, false);
  as(store, 'e3');
  assert.equal(store.dispatch({ type: 'approveEmployer', employerId: 'e3' }).ok, true);
  assert.equal(s().people.e3.verification, 'individual');
  assert.equal(canSearch(s(), 'e3', NOW).ok, true);
  assert.equal(store.dispatch({ type: 'approveGuardian', userId: 'u4' }).ok, true);
  assert.equal(canSearch(s(), 'u4', NOW).ok, true);
});

test('advanceDays: stale double-click guard and bounds', () => {
  const store = make();
  assert.equal(store.dispatch({ type: 'advanceDays', days: 14, fromOffset: '0' }).ok, true);
  assert.deepEqual(store.dispatch({ type: 'advanceDays', days: 14, fromOffset: '0' }), { ok: false, error: 'stale' });
  assert.deepEqual(store.dispatch({ type: 'advanceDays', days: 0 }), { ok: false, error: 'invalid_days' });
  assert.equal(store.now(), '2026-12-12T09:00:00.000Z');
});

test('storage: corrupt, wrong-shape, throwing storage fall back to seed; state survives reload', () => {
  for (const raw of ['{not json', '{"people":1,"jobs":1}', '[]', 'null', '{"version":1}']) {
    assert.equal(make(memoryStorage({ [STORAGE_KEY]: raw })).getState().people.u1.email, 'mintra@demo.test', raw);
  }
  const throwing = { getItem() { throw new Error('x'); }, setItem() { throw new Error('x'); } };
  assert.equal(make(throwing).dispatch({ type: 'login', personId: 'u1' }).ok, true);
  const storage = memoryStorage();
  as(make(storage), 'u5');
  assert.equal(make(storage).getState().session, 'u5');
});

test('unknown or prototype-named actions and ids are rejected', () => {
  const store = make();
  assert.deepEqual(store.dispatch({ type: 'toString' }), { ok: false, error: 'unknown_action' });
  assert.deepEqual(store.dispatch({ type: 'login', personId: 'constructor' }), { ok: false, error: 'not_found' });
});

// ---------- skill assessment drafts and results ----------
import { mockAssess, quota } from '../src/domain/assessment.js';

const runFullAssessment = (store, uid, { target = null, pickField = 'software' } = {}) => {
  as(store, uid);
  assert.equal(store.dispatch({ type: 'draftStart', targetFieldId: target }).ok, true);
  for (const itemId of ['p1', 'p2', 'p3', 'p4', 'p5', 'p6', 'p7', 'p8']) assert.equal(store.dispatch({ type: 'draftPart1', itemId, choice: 0 }).ok, true);
  if (!target) {
    assert.equal(store.getState().drafts[uid].stage, 'pick');
    assert.equal(store.dispatch({ type: 'draftPick', fieldId: pickField }).ok, true);
  }
  const d0 = store.getState().drafts[uid];
  assert.equal(d0.stage, 'part2');
  while (store.getState().drafts[uid].current) {
    const { current } = store.getState().drafts[uid];
    assert.equal(store.dispatch({ type: 'draftPart2', problemId: current, choice: 2, reason: 'ทดสอบ git' }).ok, true);
  }
  assert.equal(store.getState().drafts[uid].stage, 'attach');
  assert.equal(store.dispatch({ type: 'draftFinish' }).ok, true);
  const d = store.getState().drafts[uid];
  return store.dispatch({ type: 'saveAssessment', result: mockAssess({ fieldId: d.fieldId, part1: d.part1, part2: d.part2 }) });
};

test('full assessment path without a target saves one assessment and clears the draft', () => {
  const store = make();
  const r = runFullAssessment(store, 'u2');
  assert.equal(r.ok, true);
  const s = store.getState();
  assert.equal(s.assessments.length, 1);
  assert.equal(s.assessments[0].fieldId, 'software');
  assert.equal(s.assessments[0].kind, 'full');
  assert.equal(s.assessments[0].userId, 'u2');
  assert.equal(s.drafts.u2, undefined);
  assert.equal(s.skillPrefs.u2.targetFieldId, 'software');
});

test('with a target the pick step is skipped', () => {
  const store = make();
  assert.equal(runFullAssessment(store, 'u1', { target: 'design' }).ok, true);
  assert.equal(store.getState().assessments[0].fieldId, 'design');
});

test('draft survives reload and cancel spends no quota', () => {
  const storage = memoryStorage();
  const store = make(storage);
  as(store, 'u2');
  store.dispatch({ type: 'draftStart', targetFieldId: 'software' });
  store.dispatch({ type: 'draftPart1', itemId: 'p1', choice: 1 });
  const again = make(storage);
  assert.equal(again.getState().drafts.u2.part1.length, 1);
  assert.equal(again.dispatch({ type: 'draftCancel' }).ok, true);
  assert.equal(again.getState().drafts.u2, undefined);
  assert.equal(quota(again.getState().assessments, 'u2', NOW).fullLeft, 3);
});

test('answering a problem that is not current is stale; saving early or without a draft fails', () => {
  const store = make();
  as(store, 'u2');
  assert.deepEqual(store.dispatch({ type: 'saveAssessment', result: mockAssess({ fieldId: 'software', part1: [], part2: [] }) }), { ok: false, error: 'no_draft' });
  store.dispatch({ type: 'draftStart', targetFieldId: 'software' });
  for (const itemId of ['p1', 'p2', 'p3', 'p4', 'p5', 'p6', 'p7', 'p8']) store.dispatch({ type: 'draftPart1', itemId, choice: 0 });
  assert.deepEqual(store.dispatch({ type: 'draftPart2', problemId: 'software.s3.hard', choice: 0, reason: '' }), { ok: false, error: 'stale' });
  assert.deepEqual(store.dispatch({ type: 'saveAssessment', result: mockAssess({ fieldId: 'software', part1: [], part2: [] }) }), { ok: false, error: 'draft_not_finished' });
});

test('fourth full assessment in the month is refused', () => {
  const store = make();
  for (let i = 0; i < 3; i += 1) assert.equal(runFullAssessment(store, 'u5', { target: 'marketing' }).ok, true);
  assert.deepEqual(store.dispatch({ type: 'draftStart', targetFieldId: 'marketing' }), { ok: false, error: 'quota_full' });
});

test('axis re-check skips part 1 and saves a single-axis assessment', () => {
  const store = make();
  runFullAssessment(store, 'u2', { target: 'software' });
  assert.equal(store.dispatch({ type: 'draftStart', targetFieldId: 'software', kind: 'axis', axisId: 'software.web' }).ok, true);
  const d = store.getState().drafts.u2;
  assert.equal(d.stage, 'part2');
  assert.equal(d.kind, 'axis');
  while (store.getState().drafts.u2.current) {
    store.dispatch({ type: 'draftPart2', problemId: store.getState().drafts.u2.current, choice: 1, reason: '' });
  }
  const dd = store.getState().drafts.u2;
  assert.ok(dd.part2.length >= 1 && dd.part2.length <= 2);
  const full = mockAssess({ fieldId: 'software', part1: [], part2: dd.part2 });
  assert.equal(store.dispatch({ type: 'saveAssessment', result: full }).ok, true);
  const saved = store.getState().assessments.at(-1);
  assert.equal(saved.kind, 'axis');
  assert.deepEqual(saved.result.axes.map((a) => a.axisId), ['software.web']);
});

test('preferences: target field and hide graph persist', () => {
  const storage = memoryStorage();
  const store = make(storage);
  as(store, 'u1');
  assert.equal(store.dispatch({ type: 'setTargetField', fieldId: 'data' }).ok, true);
  assert.deepEqual(store.dispatch({ type: 'setTargetField', fieldId: 'nope' }), { ok: false, error: 'not_found' });
  assert.equal(store.dispatch({ type: 'setHideGraph', hide: 'true' }).ok, true);
  const again = make(storage);
  assert.deepEqual(again.getState().skillPrefs.u1, { targetFieldId: 'data', hideGraph: true });
});

test('saved state from schema version 2 falls back to the seed', () => {
  const old = JSON.stringify({ ...seed(NOW), version: 2 });
  assert.deepEqual(make(memoryStorage({ [STORAGE_KEY]: old })).getState().assessments, []);
});

test('saveAssessment rejects foreign axes and levels without evidence; fills missing fieldFit', () => {
  const store = make();
  const startFinished = () => {
    as(store, 'u1');
    store.dispatch({ type: 'draftStart', targetFieldId: 'software' });
    for (const itemId of ['p1', 'p2', 'p3', 'p4', 'p5', 'p6', 'p7', 'p8']) store.dispatch({ type: 'draftPart1', itemId, choice: 0 });
    while (store.getState().drafts.u1.current) store.dispatch({ type: 'draftPart2', problemId: store.getState().drafts.u1.current, choice: 0, reason: '' });
    store.dispatch({ type: 'draftFinish' });
  };
  startFinished();
  const base = mockAssess({ fieldId: 'software', part1: [], part2: store.getState().drafts.u1.part2 });
  const proto = { ...base, axes: [...base.axes, { axisId: '__proto__', level: 2, confidence: 'low', evidence: [{ problemId: 'p', quote: 'q' }] }] };
  assert.deepEqual(store.dispatch({ type: 'saveAssessment', result: proto }), { ok: false, error: 'invalid_result' });
  const noEvidence = { ...base, axes: base.axes.map((a) => ({ ...a, evidence: [] })) };
  assert.deepEqual(store.dispatch({ type: 'saveAssessment', result: noEvidence }), { ok: false, error: 'invalid_result' });
  const badQuote = { ...base, axes: base.axes.map((a) => ({ ...a, evidence: [{ problemId: 'p', quote: 5 }] })) };
  assert.deepEqual(store.dispatch({ type: 'saveAssessment', result: badQuote }), { ok: false, error: 'invalid_result' });
  const { fieldFit, riasec, ...bare } = base;
  assert.equal(store.dispatch({ type: 'saveAssessment', result: bare }).ok, true);
  const saved = store.getState().assessments.at(-1).result;
  assert.deepEqual(saved.fieldFit, []);
  assert.deepEqual(saved.riasec, {});
});

test('attach step: links only, max 3, then finish and save with the attachments', () => {
  const store = make();
  as(store, 'u2');
  store.dispatch({ type: 'draftStart', targetFieldId: 'software' });
  for (const itemId of ['p1', 'p2', 'p3', 'p4', 'p5', 'p6', 'p7', 'p8']) store.dispatch({ type: 'draftPart1', itemId, choice: 0 });
  while (store.getState().drafts.u2.current) store.dispatch({ type: 'draftPart2', problemId: store.getState().drafts.u2.current, choice: 1, reason: '' });
  assert.equal(store.getState().drafts.u2.stage, 'attach');
  assert.deepEqual(store.dispatch({ type: 'saveAssessment', result: mockAssess({ fieldId: 'software', part1: [], part2: [] }) }), { ok: false, error: 'draft_not_finished' });
  assert.deepEqual(store.dispatch({ type: 'draftAttach', title: 'x', url: 'javascript:alert(1)', axes: ['software.web'] }), { ok: false, error: 'bad_url' });
  assert.deepEqual(store.dispatch({ type: 'draftAttach', title: ' ', url: 'https://a.test', axes: ['software.web'] }), { ok: false, error: 'empty' });
  assert.deepEqual(store.dispatch({ type: 'draftAttach', title: 'x', url: 'https://a.test', axes: ['design.ux'] }), { ok: false, error: 'not_found' });
  for (let i = 0; i < 3; i += 1) assert.equal(store.dispatch({ type: 'draftAttach', title: 'งาน ' + i, url: 'https://a.test/' + i, note: 'n', axes: 'software.web,software.projects' }).ok, true);
  assert.deepEqual(store.dispatch({ type: 'draftAttach', title: 'x', url: 'https://a.test', axes: ['software.web'] }), { ok: false, error: 'too_many' });
  assert.equal(store.dispatch({ type: 'draftDetach', index: '1' }).ok, true);
  assert.deepEqual(store.getState().drafts.u2.attachments.map((a) => a.title), ['งาน 0', 'งาน 2']);
  assert.equal(store.dispatch({ type: 'draftFinish' }).ok, true);
  const d = store.getState().drafts.u2;
  assert.equal(store.dispatch({ type: 'saveAssessment', result: mockAssess({ fieldId: 'software', part1: d.part1, part2: d.part2, attachments: d.attachments }) }).ok, true);
  const saved = store.getState().assessments.at(-1);
  assert.equal(saved.attachments.length, 2);
  assert.ok(saved.result.axes.find((a) => a.axisId === 'software.web').evidence.some((e) => e.url === 'https://a.test/0'));
});

test('axis re-check skips the attach step', () => {
  const store = make();
  runFullAssessment(store, 'u2', { target: 'software' });
  store.dispatch({ type: 'draftStart', targetFieldId: 'software', kind: 'axis', axisId: 'software.web' });
  while (store.getState().drafts.u2.current) store.dispatch({ type: 'draftPart2', problemId: store.getState().drafts.u2.current, choice: 0, reason: '' });
  assert.equal(store.getState().drafts.u2.stage, 'ready');
});

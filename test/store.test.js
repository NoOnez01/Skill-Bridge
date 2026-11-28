import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createStore, STORAGE_KEY } from '../src/store.js';
import { seed } from '../src/data/seed.js';

const NOW = '2026-11-28T09:00:00Z';
const memoryStorage = (initial = {}) => {
  const data = { ...initial };
  return {
    data,
    getItem: (k) => (k in data ? data[k] : null),
    setItem: (k, v) => { data[k] = String(v); },
  };
};
const make = (storage = memoryStorage()) => createStore({ storage, now: () => NOW });
const as = (store, role, id) => {
  store.dispatch({ type: 'setRole', role });
  store.dispatch({ type: 'setActingAs', role, id });
};

test('seed has the required personas and no ID data', () => {
  const s = seed();
  assert.deepEqual(Object.keys(s.people).sort(), ['e1', 'e2', 'e3', 'u1', 'u2', 'u3']);
  assert.equal(s.people.e1.verification, 'juristic');
  assert.equal(s.people.e2.verification, 'individual');
  assert.equal(s.people.e3.verification, 'pending');
  assert.equal(s.people.e3.verified, false);
  assert.equal(s.people.u3.verified, true);
  for (const p of Object.values(s.people)) {
    assert.ok(!('idNumber' in p) && !('idCardImage' in p), `${p.id} carries ID data`);
  }
  assert.deepEqual(new Set(s.workshops.map((w) => w.track)), new Set(['กราฟิก', 'การตลาดดิจิทัล', 'พัฒนาเว็บ']));
  assert.notEqual(seed(), seed());
});

test('the seeded e2 job auto-closes on load', () => {
  const job = make().getState().jobs.find((j) => j.employerId === 'e2' && j.title.includes('ผ้าทอ'));
  assert.equal(job.status, 'auto_closed');
});

test('unverified employer cannot hire or chat', () => {
  const store = make();
  as(store, 'employer', 'e3');
  assert.deepEqual(store.dispatch({ type: 'hire', userId: 'u1', title: 'x' }), { ok: false, error: 'employer_unverified' });
  assert.deepEqual(store.dispatch({ type: 'startChat', userId: 'u1' }), { ok: false, error: 'employer_unverified' });
});

test('15-17 users cannot be hired or chatted with', () => {
  const store = make();
  as(store, 'employer', 'e1');
  assert.deepEqual(store.dispatch({ type: 'hire', userId: 'u3', title: 'x' }), { ok: false, error: 'not_eligible' });
  assert.deepEqual(store.dispatch({ type: 'startChat', userId: 'u3' }), { ok: false, error: 'not_eligible' });
});

test('employers cannot submit workshop work; users cannot hire', () => {
  const store = make();
  as(store, 'employer', 'e1');
  const w = store.getState().workshops[0];
  assert.deepEqual(store.dispatch({ type: 'submitVersion', workshopId: w.id, cohortId: w.cohorts[0].id, text: 'x' }), { ok: false, error: 'wrong_role' });
  as(store, 'user', 'u1');
  assert.deepEqual(store.dispatch({ type: 'hire', userId: 'u1', title: 'x' }), { ok: false, error: 'wrong_role' });
});

test('submitVersion creates a submission then appends; requestGrade grades it', () => {
  const store = make();
  as(store, 'user', 'u2');
  const w = store.getState().workshops[0];
  const c = w.cohorts[0];
  assert.equal(store.dispatch({ type: 'submitVersion', workshopId: w.id, cohortId: c.id, text: 'ร่าง' }).ok, true);
  assert.equal(store.dispatch({ type: 'submitVersion', workshopId: w.id, cohortId: c.id, text: 'แก้' }).ok, true);
  const sub = store.getState().submissions.find((s) => s.userId === 'u2' && s.workshopId === w.id);
  assert.deepEqual(sub.versions.map((v) => v.text), ['ร่าง', 'แก้']);
  assert.equal(store.dispatch({ type: 'requestGrade', submissionId: sub.id }).ok, true);
  assert.equal(store.getState().submissions.find((s) => s.id === sub.id).grades.length, 1);
  as(store, 'user', 'u1');
  assert.deepEqual(store.dispatch({ type: 'requestGrade', submissionId: sub.id }), { ok: false, error: 'wrong_role' });
});

test('empty submissions are rejected', () => {
  const store = make();
  as(store, 'user', 'u2');
  const w = store.getState().workshops[0];
  assert.deepEqual(store.dispatch({ type: 'submitVersion', workshopId: w.id, cohortId: w.cohorts[0].id, text: '   ' }), { ok: false, error: 'empty' });
});

const hireAndGet = (store, userId) => {
  as(store, 'employer', 'e1');
  const r = store.dispatch({ type: 'hire', userId, title: 'ออกแบบโปสเตอร์' });
  assert.equal(r.ok, true);
  return r.jobId;
};

test('accept by a user under 20 notifies the guardian; adults do not', () => {
  const store = make();
  const j2 = hireAndGet(store, 'u2');
  const j1 = hireAndGet(store, 'u1');
  const before = store.getState().notifications.length;
  as(store, 'user', 'u2');
  assert.equal(store.dispatch({ type: 'jobAction', jobId: j2, action: 'accept' }).ok, true);
  as(store, 'user', 'u1');
  assert.equal(store.dispatch({ type: 'jobAction', jobId: j1, action: 'accept' }).ok, true);
  const added = store.getState().notifications.slice(before);
  assert.deepEqual(added.map((n) => [n.to, n.text]), [['guardian:u2', 'ผู้ใช้ตกลงรับงาน: ออกแบบโปสเตอร์']]);
});

test('reviews only on completed jobs, once per party', () => {
  const store = make();
  const jobId = hireAndGet(store, 'u1');
  const yes = { rehire: true, onTime: true, asAgreed: true };
  assert.deepEqual(store.dispatch({ type: 'review', jobId, answers: yes }), { ok: false, error: 'not_completed' });
  as(store, 'user', 'u1');
  store.dispatch({ type: 'jobAction', jobId, action: 'accept' });
  store.dispatch({ type: 'jobAction', jobId, action: 'submit' });
  as(store, 'employer', 'e1');
  store.dispatch({ type: 'jobAction', jobId, action: 'close' });
  as(store, 'user', 'u1');
  store.dispatch({ type: 'jobAction', jobId, action: 'confirmClose' });
  assert.equal(store.dispatch({ type: 'review', jobId, answers: yes }).ok, true);
  assert.deepEqual(store.dispatch({ type: 'review', jobId, answers: yes }), { ok: false, error: 'already_reviewed' });
  as(store, 'employer', 'e2');
  assert.deepEqual(store.dispatch({ type: 'review', jobId, answers: yes }), { ok: false, error: 'wrong_role' });
  as(store, 'employer', 'e1');
  assert.equal(store.dispatch({ type: 'review', jobId, answers: yes }).ok, true);
  const mine = store.getState().reviews.filter((r) => r.jobId === jobId);
  assert.deepEqual(mine.map((r) => [r.fromId, r.toId]), [['u1', 'e1'], ['e1', 'u1']]);
  const reviewId = mine[0].id;
  as(store, 'employer', 'e2');
  assert.deepEqual(store.dispatch({ type: 'disputeReview', reviewId }), { ok: false, error: 'wrong_role' });
  as(store, 'employer', 'e1');
  assert.equal(store.dispatch({ type: 'disputeReview', reviewId }).ok, true);
  assert.equal(store.getState().reviews.find((r) => r.id === reviewId).status, 'disputed');
});

test('jobAction surfaces hire state machine errors', () => {
  const store = make();
  const jobId = hireAndGet(store, 'u1');
  assert.deepEqual(store.dispatch({ type: 'jobAction', jobId, action: 'accept' }), { ok: false, error: 'wrong_role' });
  assert.deepEqual(store.dispatch({ type: 'jobAction', jobId: 'nope', action: 'accept' }), { ok: false, error: 'not_found' });
});

test('chat: start, send, report selected messages, block', () => {
  const store = make();
  as(store, 'employer', 'e1');
  const { chatId } = store.dispatch({ type: 'startChat', userId: 'u2' });
  assert.equal(store.dispatch({ type: 'startChat', userId: 'u2' }).chatId, chatId);
  store.dispatch({ type: 'sendMessage', chatId, text: 'สวัสดีครับ' });
  as(store, 'user', 'u2');
  store.dispatch({ type: 'sendMessage', chatId, text: 'สวัสดีค่ะ' });
  assert.deepEqual(store.dispatch({ type: 'sendMessage', chatId, text: '  ' }), { ok: false, error: 'empty' });
  assert.equal(store.dispatch({ type: 'report', targetId: 'e1', chatId, messageIndexes: [0] }).ok, true);
  const report = store.getState().reports.at(-1);
  assert.deepEqual(report.messages.map((m) => m.text), ['สวัสดีครับ']);
  assert.equal(report.byId, 'u2');
  assert.equal(store.dispatch({ type: 'block', otherId: 'e1' }).ok, true);
  assert.deepEqual(store.dispatch({ type: 'sendMessage', chatId, text: 'hi' }), { ok: false, error: 'blocked' });
  as(store, 'employer', 'e1');
  assert.deepEqual(store.dispatch({ type: 'sendMessage', chatId, text: 'hi' }), { ok: false, error: 'blocked' });
  assert.deepEqual(store.dispatch({ type: 'hire', userId: 'u2', title: 'x' }), { ok: false, error: 'blocked' });
});

test('non-participants cannot use a chat', () => {
  const store = make();
  as(store, 'employer', 'e1');
  const { chatId } = store.dispatch({ type: 'startChat', userId: 'u2' });
  as(store, 'employer', 'e2');
  assert.deepEqual(store.dispatch({ type: 'sendMessage', chatId, text: 'x' }), { ok: false, error: 'wrong_role' });
  assert.deepEqual(store.dispatch({ type: 'report', targetId: 'u2', chatId, messageIndexes: [] }), { ok: false, error: 'wrong_role' });
});

test('corrupt or throwing storage falls back to seed', () => {
  const corrupt = memoryStorage({ [STORAGE_KEY]: '{not json' });
  assert.deepEqual(Object.keys(make(corrupt).getState().people).length, 6);
  const throwing = { getItem() { throw new Error('denied'); }, setItem() { throw new Error('denied'); } };
  const store = make(throwing);
  assert.equal(store.dispatch({ type: 'setRole', role: 'employer' }).ok, true);
  assert.equal(store.getState().role, 'employer');
  assert.equal(make(memoryStorage({ [STORAGE_KEY]: '{"role":"user"}' })).getState().people.u1.id, 'u1');
});

test('state survives a reload and subscribers hear changes', () => {
  const storage = memoryStorage();
  const store = make(storage);
  let calls = 0;
  const off = store.subscribe(() => { calls += 1; });
  const jobId = hireAndGet(store, 'u1');
  assert.ok(calls >= 1);
  const callsBeforeOff = calls;
  off();
  store.dispatch({ type: 'setRole', role: 'user' });
  assert.equal(calls, callsBeforeOff);
  const reloaded = make(storage);
  assert.ok(reloaded.getState().jobs.some((j) => j.id === jobId));
});

test('unknown actions are rejected', () => {
  assert.deepEqual(make().dispatch({ type: 'nope' }), { ok: false, error: 'unknown_action' });
});

test('advanceDays shifts the clock so submitted jobs auto-close', () => {
  const store = make();
  const jobId = hireAndGet(store, 'u1');
  as(store, 'user', 'u1');
  store.dispatch({ type: 'jobAction', jobId, action: 'accept' });
  store.dispatch({ type: 'jobAction', jobId, action: 'submit' });
  assert.equal(store.dispatch({ type: 'advanceDays', days: '13' }).ok, true);
  assert.equal(store.getState().jobs.find((j) => j.id === jobId).status, 'submitted');
  assert.equal(store.now(), '2026-12-11T09:00:00.000Z');
  store.dispatch({ type: 'advanceDays', days: 1 });
  assert.equal(store.getState().jobs.find((j) => j.id === jobId).status, 'auto_closed');
});

test('advanceDays rejects non-positive or huge values', () => {
  const store = make();
  for (const days of [0, -1, 'x', 400]) {
    assert.deepEqual(store.dispatch({ type: 'advanceDays', days }), { ok: false, error: 'invalid_days' });
  }
});

test('a stale double-click cannot turn accept into submit', () => {
  const store = make();
  const jobId = hireAndGet(store, 'u1');
  as(store, 'user', 'u1');
  assert.equal(store.dispatch({ type: 'jobAction', jobId, action: 'accept', from: 'offered' }).ok, true);
  assert.deepEqual(store.dispatch({ type: 'jobAction', jobId, action: 'submit', from: 'offered' }), { ok: false, error: 'stale' });
  assert.equal(store.getState().jobs.find((j) => j.id === jobId).status, 'accepted');
});

test('a stale double-click on the time skip does not skip twice', () => {
  const store = make();
  assert.equal(store.dispatch({ type: 'advanceDays', days: 14, fromOffset: '0' }).ok, true);
  assert.deepEqual(store.dispatch({ type: 'advanceDays', days: 14, fromOffset: '0' }), { ok: false, error: 'stale' });
  assert.equal(store.now(), '2026-12-12T09:00:00.000Z');
});

test('age tier changes at Bangkok midnight', () => {
  const s = seed();
  s.people.u9 = { id: 'u9', kind: 'user', name: 'x', birthDate: '2008-11-29', guardianVerified: true, verified: true };
  const store = createStore({ storage: memoryStorage(), now: () => '2026-11-28T17:30:00Z', initial: () => s });
  store.dispatch({ type: 'setRole', role: 'employer' });
  assert.equal(store.dispatch({ type: 'startChat', userId: 'u9' }).ok, true);
});

test('saved state with the wrong shape falls back to seed instead of crashing', () => {
  for (const raw of ['{"people":1,"jobs":1}', '{"people":{"u1":{}},"jobs":[]}', '[]', 'null']) {
    const store = make(memoryStorage({ [STORAGE_KEY]: raw }));
    assert.equal(store.getState().people.u1.name, seed().people.u1.name, raw);
    assert.ok(Array.isArray(store.getState().chats), raw);
  }
});

test('seed deadlines follow the clock so workshops stay open in later interviews', () => {
  const later = createStore({ storage: memoryStorage(), now: () => '2027-03-01T09:00:00Z' });
  const w = later.getState().workshops[0];
  assert.ok(Date.parse(w.cohorts[0].deadline) > Date.parse('2027-03-01T09:00:00Z'));
  assert.ok(later.getState().submissions.some((x) => x.userId === 'u1' && x.grades.length), 'seed portfolio intact');
});

test('submissions after the cohort deadline are rejected', () => {
  const store = make();
  as(store, 'user', 'u2');
  store.dispatch({ type: 'advanceDays', days: 60 });
  const w = store.getState().workshops[0];
  assert.deepEqual(store.dispatch({ type: 'submitVersion', workshopId: w.id, cohortId: w.cohorts[0].id, text: 'งาน' }), { ok: false, error: 'deadline_passed' });
});

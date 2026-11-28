import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  AUTO_CLOSE_DAYS, createJob, applyAction, nextActions, tick, STATUS_LABEL, ACTION_LABEL,
} from '../src/domain/hire.js';

const T0 = '2026-11-01T00:00:00Z';
const base = () => createJob({ id: 'j1', employerId: 'e1', userId: 'u1', title: 'โลโก้ร้านกาแฟ' }, T0);
const run = (job, steps) => steps.reduce((j, [action, actor]) => {
  const r = applyAction(j, action, actor, T0);
  assert.equal(r.ok, true, `${action} by ${actor} failed: ${r.error}`);
  return r.job;
}, job);

test('createJob starts as offered (ยืนยันจ้าง)', () => {
  const job = base();
  assert.equal(job.status, 'offered');
  assert.equal(job.submittedAt, null);
  assert.equal(job.history.length, 1);
});

test('happy path ends completed with 5 history entries', () => {
  const job = run(base(), [['accept', 'u1'], ['submit', 'u1'], ['close', 'e1'], ['confirmClose', 'u1']]);
  assert.equal(job.status, 'completed');
  assert.equal(job.history.length, 5);
  assert.deepEqual(job.history.map((h) => h.action), ['create', 'accept', 'submit', 'close', 'confirmClose']);
});

test('submit records submittedAt', () => {
  const job = run(base(), [['accept', 'u1'], ['submit', 'u1']]);
  assert.equal(job.submittedAt, T0);
});

test('wrong role is rejected without change', () => {
  const job = base();
  assert.deepEqual(applyAction(job, 'accept', 'e1', T0), { ok: false, error: 'wrong_role' });
  assert.deepEqual(applyAction(job, 'accept', 'stranger', T0), { ok: false, error: 'wrong_role' });
  assert.equal(job.status, 'offered');
});

test('double accept is an invalid transition and does not mutate', () => {
  const first = applyAction(base(), 'accept', 'u1', T0);
  const second = applyAction(first.job, 'accept', 'u1', T0);
  assert.deepEqual(second, { ok: false, error: 'invalid_transition' });
  assert.equal(first.job.status, 'accepted');
});

test('unknown action is invalid', () => {
  assert.deepEqual(applyAction(base(), 'explode', 'u1', T0), { ok: false, error: 'invalid_transition' });
});

test('decline from offered', () => {
  assert.equal(run(base(), [['decline', 'u1']]).status, 'declined');
});

test(`tick auto-closes exactly ${AUTO_CLOSE_DAYS} days after submit`, () => {
  const submitted = run(base(), [['accept', 'u1'], ['submit', 'u1']]);
  assert.equal(tick(submitted, '2026-11-14T23:59:59Z').status, 'submitted');
  const closed = tick(submitted, '2026-11-15T00:00:00Z');
  assert.equal(closed.status, 'auto_closed');
  assert.deepEqual(tick(closed, '2026-12-30T00:00:00Z'), closed);
});

test('tick leaves non-submitted jobs alone', () => {
  const job = base();
  assert.equal(tick(job, '2027-01-01T00:00:00Z'), job);
});

test('employer cannot close after auto-close; either party can dispute', () => {
  const submitted = run(base(), [['accept', 'u1'], ['submit', 'u1']]);
  const auto = tick(submitted, '2026-11-20T00:00:00Z');
  assert.deepEqual(applyAction(auto, 'close', 'e1', T0), { ok: false, error: 'invalid_transition' });
  assert.equal(applyAction(auto, 'dispute', 'u1', T0).job.status, 'disputed');
  assert.equal(applyAction(auto, 'dispute', 'e1', T0).job.status, 'disputed');
});

test('nextActions only lists actions the actor may take now', () => {
  const job = base();
  assert.deepEqual(nextActions(job, 'u1'), ['accept', 'decline']);
  assert.deepEqual(nextActions(job, 'e1'), []);
  const submitted = run(job, [['accept', 'u1'], ['submit', 'u1']]);
  assert.deepEqual(nextActions(submitted, 'e1'), ['close']);
  assert.deepEqual(nextActions(submitted, 'u1'), []);
});

test('Thai labels match the spec', () => {
  assert.equal(STATUS_LABEL.auto_closed, 'ส่งงานแล้ว นายจ้างไม่ยืนยัน');
  assert.deepEqual(ACTION_LABEL, {
    accept: 'รับงาน', decline: 'ปฏิเสธ', submit: 'ส่งงานแล้ว', close: 'ปิดงาน', confirmClose: 'ยืนยันปิดงาน', dispute: 'โต้แย้ง',
  });
});

test('daysLeft counts down the 14-day window and is null otherwise', async () => {
  const { daysLeft } = await import('../src/domain/hire.js');
  const submitted = run(base(), [['accept', 'u1'], ['submit', 'u1']]);
  assert.equal(daysLeft(submitted, '2026-11-02T00:00:00Z'), 13);
  assert.equal(daysLeft(submitted, '2026-11-14T12:00:00Z'), 1);
  assert.equal(daysLeft(submitted, '2026-11-20T00:00:00Z'), 0);
  assert.equal(daysLeft(base(), '2026-11-02T00:00:00Z'), null);
});

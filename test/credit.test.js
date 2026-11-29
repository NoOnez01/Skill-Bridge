import { test } from 'node:test';
import assert from 'node:assert/strict';
import { computeCredit } from '../src/domain/credit.js';

const yes = { rehire: true, onTime: true, asAgreed: true };
const review = (id, fromId, toId, answers, status = 'active') =>
  ({ id, jobId: 'j-' + id, fromId, toId, answers, status, at: '2026-11-01T00:00:00Z' });
const people = {
  u1: { verified: true }, u2: { verified: true },
  e1: { verified: true }, e2: { verified: false },
};

test('unique reviewers, weighted by verification', () => {
  const reviews = [
    review('r1', 'e1', 'u1', yes),
    review('r2', 'e1', 'u1', yes),
    review('r3', 'e2', 'u1', { rehire: true, onTime: false, asAgreed: false }),
  ];
  const c = computeCredit('u1', { reviews, jobs: [], people });
  assert.equal(c.isNew, false);
  assert.equal(c.score, 78);
  assert.equal(c.uniqueReviewers, 2);
  assert.equal(c.verifiedReviewers, 1);
  assert.equal(c.autoClosedCount, 0);
  assert.deepEqual(c.explanation, [
    'คิดจากผู้รีวิว 2 รายที่ไม่ซ้ำกัน (ยืนยันตัวตนแล้ว 1 ราย)',
    'รีวิวจากผู้ที่ยืนยันตัวตนแล้วมีน้ำหนัก 1 เท่า ยังไม่ยืนยันมีน้ำหนัก 0.5 เท่า',
    'หลายงานจากผู้รีวิวคนเดียวกันนับเป็น 1 ราย',
  ]);
});

test('auto-closed jobs count as 0 against the employer', () => {
  const reviews = [review('r1', 'u1', 'e1', yes)];
  const jobs = [{ id: 'j9', employerId: 'e1', userId: 'u2', status: 'auto_closed' }];
  const c = computeCredit('e1', { reviews, jobs, people });
  assert.equal(c.score, 50);
  assert.equal(c.autoClosedCount, 1);
  assert.ok(c.explanation.includes('งานที่ปิดอัตโนมัติเพราะนายจ้างไม่ยืนยัน 1 งาน นับเป็น 0 คะแนน'));
});

test('disputed auto-closed jobs still count', () => {
  const jobs = [{ id: 'j9', employerId: 'e1', userId: 'u2', status: 'disputed' }];
  const c = computeCredit('e1', { reviews: [], jobs, people });
  assert.equal(c.score, 0);
  assert.equal(c.autoClosedCount, 1);
});

test('removed reviews are ignored, disputed reviews count', () => {
  const reviews = [
    review('r1', 'e1', 'u1', yes, 'removed'),
    review('r2', 'e2', 'u1', yes, 'disputed'),
  ];
  const c = computeCredit('u1', { reviews, jobs: [], people });
  assert.equal(c.uniqueReviewers, 1);
  assert.equal(c.score, 100);
});

test('no reviews means new user, never a zero score', () => {
  const c = computeCredit('u2', { reviews: [], jobs: [], people });
  assert.equal(c.isNew, true);
  assert.equal(c.score, null);
  assert.equal(c.uniqueReviewers, 0);
});

test('jobs for other employers do not affect the subject', () => {
  const jobs = [{ id: 'j9', employerId: 'e2', userId: 'u2', status: 'auto_closed' }];
  assert.equal(computeCredit('e1', { reviews: [], jobs, people }).isNew, true);
});

test('unknown reviewer is treated as unverified', () => {
  const c = computeCredit('u1', { reviews: [review('r1', 'ghost', 'u1', yes)], jobs: [], people });
  assert.equal(c.verifiedReviewers, 0);
  assert.equal(c.score, 100);
});

test('breakdown gives the yes-rate per question across active reviews', () => {
  const reviews = [
    review('r1', 'e1', 'u1', yes),
    review('r2', 'e2', 'u1', { rehire: true, onTime: false, asAgreed: true }),
  ];
  const [legacy] = computeCredit('u1', { reviews, jobs: [], people }).breakdown;
  assert.deepEqual(legacy.rows.map((r) => [r.key, r.pct]), [['rehire', 100], ['onTime', 50], ['asAgreed', 100]]);
  assert.equal(computeCredit('u2', { reviews: [], jobs: [], people }).breakdown, null);
});

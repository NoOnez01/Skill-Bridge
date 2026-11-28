import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  FREE_GRADES, addVersion, gradeText, gradeLatest, gradesRemaining, isComplete, bestGrade, sponsorPriority,
} from '../src/domain/workshop.js';

const rubric = [
  { id: 'a', label: 'องค์ประกอบภาพ', weight: 60, keywords: ['สี', 'ฟอนต์', 'กริด'] },
  { id: 'b', label: 'แก้ปัญหาผู้ใช้', weight: 40, keywords: ['ผู้ใช้', 'ปัญหา'] },
];
const workshop = (id, cohorts) => ({
  id, title: 'ออกแบบโลโก้', track: 'กราฟิก', courseRef: 'x', learningOutcomes: [], rubric, cohorts,
});
const emptySub = (overrides = {}) => ({
  id: 's1', workshopId: 'w1', cohortId: 'c1', userId: 'u1', versions: [], grades: [], ...overrides,
});
const DEADLINE = '2026-12-01T00:00:00Z';
const cohort = { id: 'c1', startsAt: '2026-11-01T00:00:00Z', deadline: DEADLINE, sponsorEmployerId: null };

test('addVersion appends and keeps the first draft untouched', () => {
  const s0 = emptySub();
  const s1 = addVersion(s0, 'ร่างแรก', '2026-11-10T00:00:00Z');
  const s2 = addVersion(s1, 'ฉบับแก้', '2026-11-11T00:00:00Z');
  assert.deepEqual(s2.versions.map((v) => v.text), ['ร่างแรก', 'ฉบับแก้']);
  assert.equal(s0.versions.length, 0);
  assert.equal(s1.versions.length, 1);
});

test('gradeText scores by distinct keyword substring hits', () => {
  const g = gradeText(workshop('w1', [cohort]), 'ใช้สีและกริด แก้ปัญหา ปัญหา');
  assert.equal(g.total, 60);
  assert.deepEqual(g.criteria.map((c) => [c.id, c.score]), [['a', 40], ['b', 20]]);
  assert.equal(g.criteria[0].reason, 'พบประเด็น 2 จาก 3 ข้อ: สี, กริด');
  assert.equal(gradeText(workshop('w1', [cohort]), 'abc').criteria[1].reason, 'พบประเด็น 0 จาก 2 ข้อ: -');
});

test('gradeText is case-insensitive', () => {
  const w = workshop('w1', [cohort]);
  w.rubric = [{ id: 'a', label: 'x', weight: 100, keywords: ['SEO'] }];
  assert.equal(gradeText(w, 'ทำ seo').total, 100);
});

test('gradeLatest needs a version and stops after the free limit', () => {
  const w = workshop('w1', [cohort]);
  assert.deepEqual(gradeLatest(emptySub(), w, DEADLINE), { ok: false, error: 'no_version' });
  let sub = addVersion(emptySub(), 'สี', '2026-11-10T00:00:00Z');
  for (let i = 0; i < FREE_GRADES; i += 1) {
    if (i > 0) sub = addVersion(sub, 'สี ฉบับ ' + i, '2026-11-10T00:00:00Z');
    const r = gradeLatest(sub, w, '2026-11-10T00:00:00Z');
    assert.equal(r.ok, true);
    sub = r.sub;
  }
  assert.equal(FREE_GRADES, 3);
  assert.equal(gradesRemaining(sub), 0);
  sub = addVersion(sub, 'สี ฉบับสุดท้าย', '2026-11-10T00:00:00Z');
  assert.deepEqual(gradeLatest(sub, w, '2026-11-10T00:00:00Z'), { ok: false, error: 'limit_reached' });
  assert.equal(sub.grades[0].versionIndex, 0);
});

test('isComplete requires a grade on a version made by the deadline', () => {
  const w = workshop('w1', [cohort]);
  const onTime = gradeLatest(addVersion(emptySub(), 'สี', '2026-11-30T23:00:00Z'), w, '2026-11-30T23:00:00Z').sub;
  const late = gradeLatest(addVersion(emptySub(), 'สี', '2026-12-01T00:00:01Z'), w, '2026-12-01T00:00:01Z').sub;
  assert.equal(isComplete(onTime, cohort), true);
  assert.equal(isComplete(late, cohort), false);
  assert.equal(isComplete(addVersion(emptySub(), 'สี', '2026-11-20T00:00:00Z'), cohort), false);
});

test('bestGrade returns the highest total or null', () => {
  assert.equal(bestGrade(emptySub()), null);
  assert.equal(bestGrade(emptySub({ grades: [{ total: 40 }, { total: 75 }, { total: 60 }] })), 75);
});

test('sponsorPriority lists completers of the sponsor cohorts, best first', () => {
  const sponsored = { ...cohort, id: 'c2', sponsorEmployerId: 'e1' };
  const workshops = [workshop('w1', [cohort, sponsored])];
  const done = (id, userId, cohortId, total) => ({
    id, workshopId: 'w1', cohortId, userId,
    versions: [{ text: 'x', at: '2026-11-20T00:00:00Z' }],
    grades: [{ versionIndex: 0, total, criteria: [], at: '2026-11-20T00:00:00Z' }],
  });
  const submissions = [
    done('s1', 'u1', 'c2', 50),
    done('s2', 'u2', 'c2', 90),
    done('s3', 'u3', 'c1', 99),
    { ...done('s4', 'u4', 'c2', 95), versions: [{ text: 'x', at: '2026-12-05T00:00:00Z' }] },
  ];
  assert.deepEqual(sponsorPriority('e1', { workshops, submissions }), ['u2', 'u1']);
  assert.deepEqual(sponsorPriority('e9', { workshops, submissions }), []);
});

test('gradeLatest refuses to re-grade a version that already has a grade', () => {
  const w = workshop('w1', [cohort]);
  const once = gradeLatest(addVersion(emptySub(), 'สี', '2026-11-10T00:00:00Z'), w, '2026-11-10T00:00:00Z').sub;
  assert.deepEqual(gradeLatest(once, w, '2026-11-10T00:00:01Z'), { ok: false, error: 'already_graded' });
  assert.equal(gradeLatest(addVersion(once, 'สี ฟอนต์', '2026-11-11T00:00:00Z'), w, '2026-11-11T00:00:00Z').ok, true);
});

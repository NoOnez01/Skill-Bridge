import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createStore } from '../src/store.js';
import { kpis, isAdmin } from '../src/domain/admin.js';
import { seed } from '../src/data/seed.js';

const NOW = '2026-11-28T09:00:00Z';
const make = () => createStore({ storage: { getItem: () => null, setItem() {} }, now: () => NOW });
const as = (store, id) => assert.equal(store.dispatch({ type: 'login', personId: id }).ok, true);

test('isAdmin: the demo team account and real accounts flagged admin', () => {
  const s = seed(NOW);
  assert.equal(isAdmin(s.people.admin), true);
  assert.equal(isAdmin(s.people.u1), false);
  assert.equal(isAdmin({ kind: 'user', admin: true }), true);
  assert.equal(isAdmin(null), false);
});

test('admin actions are refused for everyone else', () => {
  const store = make();
  as(store, 'u1');
  for (const type of ['adminApproveEmployer', 'adminSetGuardian', 'adminCourseSave', 'adminCourseDelete', 'adminWorkshopSave', 'adminWorkshopClose', 'adminProblemReview', 'adminResolveJob', 'adminResolveReview', 'adminAudit']) {
    assert.deepEqual(store.dispatch({ type }), { ok: false, error: 'wrong_role' }, type);
  }
});

test('users: approve employer documents, approve and revoke guardian consent', () => {
  const store = make();
  as(store, 'admin');
  assert.equal(store.dispatch({ type: 'adminApproveEmployer', employerId: 'e3' }).ok, true);
  assert.equal(store.getState().people.e3.verification, 'individual');
  assert.equal(store.dispatch({ type: 'adminSetGuardian', userId: 'u4', value: 'true' }).ok, true);
  assert.equal(store.getState().people.u4.guardianVerified, true);
  assert.equal(store.dispatch({ type: 'adminSetGuardian', userId: 'u4', value: 'false' }).ok, true);
  assert.equal(store.getState().people.u4.guardianVerified, false);
  assert.deepEqual(store.dispatch({ type: 'adminApproveEmployer', employerId: 'u1' }), { ok: false, error: 'not_found' });
});

test('courses: add with http(s) link only, edit, delete', () => {
  const store = make();
  as(store, 'admin');
  const before = store.getState().courses.length;
  assert.deepEqual(store.dispatch({ type: 'adminCourseSave', fieldId: 'software', title: 'x', provider: 'p', url: 'javascript:alert(1)', hours: '3', axisId: 'software.web', from: '0', to: '2' }), { ok: false, error: 'bad_url' });
  assert.deepEqual(store.dispatch({ type: 'adminCourseSave', fieldId: 'software', title: 'x', provider: 'p', url: 'https://c.test', hours: '3', axisId: 'software.web', from: '2', to: '1' }), { ok: false, error: 'bad_range' });
  const r = store.dispatch({ type: 'adminCourseSave', fieldId: 'software', title: 'Git สำหรับมือใหม่', provider: 'OpenClass (สมมติ)', url: 'https://c.test', hours: '3', free: 'on', axisId: 'software.versioning', from: '0', to: '2' });
  assert.equal(r.ok, true);
  const c = store.getState().courses.find((x) => x.title === 'Git สำหรับมือใหม่');
  assert.deepEqual(c.axes, [{ axisId: 'software.versioning', from: 0, to: 2 }]);
  assert.equal(c.free, true);
  assert.equal(store.dispatch({ type: 'adminCourseSave', id: c.id, fieldId: 'software', title: 'Git 101', provider: 'p', url: 'https://c.test', hours: '4', axisId: 'software.versioning', from: '0', to: '2' }).ok, true);
  assert.equal(store.getState().courses.find((x) => x.id === c.id).title, 'Git 101');
  assert.equal(store.getState().courses.length, before + 1);
  assert.equal(store.dispatch({ type: 'adminCourseDelete', id: c.id }).ok, true);
  assert.equal(store.getState().courses.length, before);
});

test('workshops: create from a simple form, close a cohort', () => {
  const store = make();
  as(store, 'admin');
  const r = store.dispatch({ type: 'adminWorkshopSave', title: 'ทำโปสเตอร์', track: 'กราฟิก', fieldId: 'design', axes: ['design.principles'], courseRef: 'คอร์ส A',
    courseId: 'c-design-2', ruleText: 'optional', ruleLink: 'off', ruleFiles: 'required', kinds: ['image', 'pdf'], prompt: 'แนบไฟล์งาน', timeLimitDays: '5',
    outcomes: 'จัดองค์ประกอบ\nเลือกสี', rubric: 'องค์ประกอบ|60|กริด,ช่องว่าง\nสี|40|โทนสี,คอนทราสต์', deadline: '2026-12-31' });
  assert.equal(r.ok, true);
  const w = store.getState().workshops.at(-1);
  assert.equal(w.courseId, 'c-design-2');
  assert.equal(w.timeLimitDays, 5);
  assert.deepEqual(w.submitRules, { text: 'optional', link: 'off', files: 'required', fileKinds: ['image', 'pdf'], prompt: 'แนบไฟล์งาน' });
  assert.deepEqual(store.dispatch({ type: 'adminWorkshopSave', title: 'x', track: 't', fieldId: 'design', rubric: 'a|100|k', deadline: '2026-12-31' }), { ok: false, error: 'need_course' });
  assert.equal(w.rubric.length, 2);
  assert.deepEqual(w.rubric[0].keywords, ['กริด', 'ช่องว่าง']);
  assert.equal(w.cohorts[0].deadline, '2026-12-31T16:59:59Z');
  assert.deepEqual(store.dispatch({ type: 'adminWorkshopSave', title: 'x', track: 't', fieldId: 'design', axes: [], courseId: 'c-design-1', rubric: 'a|50|k', outcomes: 'o', deadline: '2026-12-31' }), { ok: false, error: 'bad_rubric' });
  assert.equal(store.dispatch({ type: 'adminWorkshopClose', id: w.id }).ok, true);
  assert.ok(Date.parse(store.getState().workshops.at(-1).cohorts[0].deadline) <= Date.parse(NOW));
});

test('problem review, dispute resolution, AI spot-check audit', () => {
  const store = make();
  as(store, 'admin');
  assert.equal(store.dispatch({ type: 'adminProblemReview', problemId: 'software.s1.base', reviewed: 'true' }).ok, true);
  assert.equal(store.getState().problemReviews['software.s1.base'], true);
  assert.deepEqual(store.dispatch({ type: 'adminProblemReview', problemId: 'nope', reviewed: 'true' }), { ok: false, error: 'not_found' });
  store.getState().jobs.find((j) => j.id === 'j3').status = 'disputed';
  assert.equal(store.dispatch({ type: 'adminResolveJob', jobId: 'j3', outcome: 'completed' }).ok, true);
  assert.equal(store.getState().jobs.find((j) => j.id === 'j3').status, 'completed');
  assert.equal(store.dispatch({ type: 'adminResolveReview', reviewId: 'r1', outcome: 'removed' }).ok, true);
  assert.equal(store.getState().reviews.find((r) => r.id === 'r1').status, 'removed');
  assert.equal(store.dispatch({ type: 'adminAudit', kind: 'grade', refId: 's1', verdict: 'wrong', note: 'ให้คะแนนสูงไป' }).ok, true);
  assert.equal(store.getState().audits.at(-1).verdict, 'wrong');
  assert.deepEqual(store.dispatch({ type: 'adminAudit', kind: 'grade', refId: 's1', verdict: 'maybe' }), { ok: false, error: 'empty' });
});

test('employer profile views are counted; KPIs follow spec section 7', () => {
  const store = make();
  as(store, 'e1');
  assert.equal(store.dispatch({ type: 'trackView', userId: 'u1' }).ok, true);
  as(store, 'u2');
  assert.deepEqual(store.dispatch({ type: 'trackView', userId: 'u1' }), { ok: false, error: 'wrong_role' });
  const k = kpis(store.getState());
  assert.equal(k.employerViews, 1);
  assert.equal(k.chatsStarted, 3);
  assert.equal(k.hiresConfirmed, 3);
  assert.ok(k.portfoliosCompleted >= 3);
  assert.equal(k.pendingEmployers, 1);
  assert.equal(k.guardianPending, 1);
  assert.equal(typeof k.openDisputes, 'number');
});

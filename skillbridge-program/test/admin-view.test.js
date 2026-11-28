import { test } from 'node:test';
import assert from 'node:assert/strict';
import { seed } from '../src/data/seed.js';
import { renderAdmin } from '../src/ui/views/admin.js';

const NOW = '2026-11-28T09:00:00Z';
const as = (id, mutate = (s) => s) => { const s = seed(NOW); s.session = id; return mutate(s); };
const tab = (t, st = as('admin'), real = {}) => renderAdmin(st, { tab: t }, NOW, real);

test('only admins can open it', () => {
  assert.ok(renderAdmin(as('u1'), {}, NOW).includes('สำหรับทีมงานเท่านั้น'));
  assert.ok(!renderAdmin(as('u1'), {}, NOW).includes('data-action="admin'));
});

test('overview shows the pilot KPIs and tab links', () => {
  const out = tab('overview');
  assert.match(out.trimStart(), /^<header class="hero/);
  for (const label of ['พอร์ตที่ทำเสร็จ', 'ครั้งที่นายจ้างเปิดดูพอร์ต', 'แชทที่เริ่ม', 'งานที่ยืนยันจ้าง']) assert.ok(out.includes(label), label);
  for (const t of ['users', 'courses', 'workshops', 'problems', 'safety', 'audit', 'real']) assert.ok(out.includes(`href="#/admin?tab=${t}"`), t);
});

test('users tab: approve pending employer, approve or revoke guardian', () => {
  const out = tab('users');
  assert.ok(out.includes('data-action="adminApproveEmployer" data-employer-id="e3"'));
  assert.ok(out.includes('data-action="adminSetGuardian" data-user-id="u4" data-value="true"'));
  assert.ok(out.includes('data-action="adminSetGuardian" data-user-id="u3" data-value="false"'));
});

test('courses and workshops tabs have forms and per-item actions', () => {
  const courses = tab('courses');
  assert.ok(courses.includes('data-action="adminCourseSave"'));
  assert.ok(courses.includes('data-action="adminCourseDelete"'));
  assert.ok(courses.includes('type="url"'));
  const ws = tab('workshops');
  assert.ok(ws.includes('data-action="adminWorkshopSave"'));
  assert.ok(ws.includes('name="rubric"'));
  assert.ok(ws.includes('data-action="adminWorkshopClose" data-id="w1"'));
});

test('problems tab lists the bank with review toggles', () => {
  const out = tab('problems', as('admin', (s) => { s.problemReviews['software.s1.base'] = true; return s; }));
  assert.ok(out.includes('data-action="adminProblemReview" data-problem-id="software.s1.base" data-reviewed="false"'));
  assert.ok(out.includes('data-action="adminProblemReview" data-problem-id="software.s1.hard" data-reviewed="true"'));
});

test('safety tab lists reports and disputes with resolve buttons; text escaped', () => {
  const st = as('admin', (s) => {
    s.reports.push({ byId: 'u1', targetId: 'e2', chatId: 'ch3', messages: [{ fromId: 'e2', text: '<script>x</script>', at: NOW }], at: NOW });
    s.jobs.find((j) => j.id === 'j3').status = 'disputed';
    s.reviews.find((r) => r.id === 'r3').status = 'disputed';
    return s;
  });
  const out = tab('safety', st);
  assert.ok(out.includes('&lt;script&gt;x&lt;/script&gt;'));
  assert.ok(out.includes('data-action="adminResolveJob" data-job-id="j3" data-outcome="completed"'));
  assert.ok(out.includes('data-action="adminResolveReview" data-review-id="r3" data-outcome="removed"'));
});

test('audit tab samples AI grades with verdict forms', () => {
  const out = tab('audit');
  assert.ok(out.includes('data-action="adminAudit"'));
  assert.ok(out.includes('name="verdict"'));
});

test('real tab: explains setup, shows real profiles with approve buttons when loaded', () => {
  assert.ok(tab('real', as('admin'), { status: 'need-real-admin' }).includes('is_admin'));
  const loaded = tab('real', as('admin'), { status: 'ready', profiles: [
    { id: 'a1', kind: 'employer', name: 'ร้านจริง', email: 'r@x.test', verification: 'pending', employer_type: 'juristic', guardian_verified: false, birth_date: null },
    { id: 'b2', kind: 'user', name: '<b>น้อง</b>', email: 'n@x.test', verification: 'pending', employer_type: null, guardian_verified: false, birth_date: '2009-01-01' },
  ] });
  assert.ok(loaded.includes('data-real="admin-set" data-id="a1" data-field="verification" data-value="juristic"'));
  assert.ok(loaded.includes('data-real="admin-set" data-id="b2" data-field="guardian_verified" data-value="true"'));
  assert.ok(loaded.includes('&lt;b&gt;น้อง&lt;/b&gt;'));
});

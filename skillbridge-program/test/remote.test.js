import { test } from 'node:test';
import assert from 'node:assert/strict';
import { emptyState, landingToState, snapshotToState, toAppId, toDbId } from '../src/remote.js';
import { createStore } from '../src/store.js';
import { renderHome } from '../src/ui/views/home.js';
import { renderDashboard } from '../src/ui/views/dashboard.js';
import { renderProfile } from '../src/ui/views/profile.js';
import { renderWorkshopDetail } from '../src/ui/views/workshops.js';
import { renderSkills } from '../src/ui/views/skills.js';
import { renderChat, renderChatList, renderNotifications } from '../src/ui/views/chat.js';
import { renderAdmin } from '../src/ui/views/admin.js';
import { kpis } from '../src/domain/admin.js';
import { mockAssess } from '../src/domain/assessment.js';

const NOW = '2026-11-28T09:00:00Z';
const U1 = '11111111-1111-4111-8111-111111111111';
const U2 = '22222222-2222-4222-8222-222222222222';
const E1 = '33333333-3333-4333-8333-333333333333';

test('toAppId and toDbId convert between UUID and sb:<uuid>', () => {
  assert.equal(toAppId(U1), `sb:${U1}`);
  assert.equal(toAppId(null), null);
  assert.equal(toDbId(`sb:${U1}`), U1);
});

test('emptyState has no demo personas and renders home cleanly when signed out', () => {
  const s = emptyState(NOW);
  assert.equal(s.session, null);
  assert.deepEqual(s.people, {});
  assert.equal(s.workshops.length, 3);
  const home = renderHome(s, {}, NOW);
  assert.match(home.trimStart(), /^<header class="hero/);
  assert.ok(!home.includes('@demo.test'));
});

test('snapshotToState maps real people with privacy preserved for other users', () => {
  const snapshot = {
    now: NOW,
    me: { id: E1, kind: 'employer', name: 'บริษัททดสอบ', employer_type: 'juristic', verification: 'juristic', bio: 'รับงานกราฟิก', is_admin: false },
    people: [
      { id: E1, kind: 'employer', name: 'บริษัททดสอบ', employer_type: 'juristic', verification: 'juristic', bio: 'รับงานกราฟิก', email: 'emp@x.test', is_admin: false },
      { id: U1, kind: 'user', name: 'นัท', age_group: 'adult', guardian_verified: false, bio: 'สายออกแบบ', birth_date: null, email: null, is_admin: false },
      { id: U2, kind: 'user', name: 'ฝน', age_group: 'minor', guardian_verified: true, bio: '', birth_date: null, email: null, is_admin: false },
    ],
    growth: { ageVerified: [U1] },
  };
  const s = snapshotToState(snapshot);
  assert.equal(s.session, `sb:${E1}`);
  assert.equal(s.people[`sb:${U1}`].birthDate, null);
  assert.equal(s.people[`sb:${U1}`].ageGroup, 'adult');
  assert.equal(s.people[`sb:${U1}`].bio, 'สายออกแบบ');
  assert.equal(s.people[`sb:${U2}`].bio, 'บัญชีจริง');

  const store = createStore({ storage: { getItem: () => null, setItem() {} }, now: () => NOW, initial: () => emptyState(NOW), persist: false });
  store.hydrate(s);
  const hydrated = store.getState();
  assert.equal(hydrated.people[`sb:${E1}`].verified, true);
  assert.equal(hydrated.people[`sb:${U1}`].verified, true);
  assert.equal(hydrated.people[`sb:${U2}`].verified, true);

  // Verified employer sees both users in dashboard search & can open their profiles without birthDate.
  const dash = renderDashboard(hydrated, {}, NOW);
  assert.ok(dash.includes('นัท') && dash.includes('ฝน'));
  const prof1 = renderProfile(hydrated, `sb:${U1}`, NOW);
  assert.ok(prof1.includes('สายออกแบบ') && prof1.includes('data-action="hire"'));
  const prof2 = renderProfile(hydrated, `sb:${U2}`, NOW);
  assert.ok(prof2.includes('ผู้ใช้อายุต่ำกว่า 18 ปี ดูผลงานได้อย่างเดียว'));
});

test('store.hydrate preserves in-progress assessment drafts across reloads', () => {
  const store = createStore({ storage: { getItem: () => null, setItem() {} }, now: () => NOW, initial: () => emptyState(NOW), persist: false });
  const initial = snapshotToState({
    now: NOW,
    me: { id: U1, kind: 'user', name: 'นัท', age_group: 'adult' },
    people: [{ id: U1, kind: 'user', name: 'นัท', age_group: 'adult', guardian_verified: false, bio: '' }],
  });
  store.hydrate(initial);
  assert.equal(store.dispatch({ type: 'draftStart', targetFieldId: 'software' }).ok, true);
  assert.equal(store.dispatch({ type: 'draftPart1', itemId: 'p1', choice: 1 }).ok, true);
  store.hydrate(initial);
  assert.equal(store.getState().drafts[`sb:${U1}`].part1.length, 1);
});

test('Part 2: landingToState and snapshotToState map workshops, submissions, assessments, and skillPrefs', () => {
  const rawWorkshops = [{
    id: 'w9', title: 'โจทย์จริง', track: 'พัฒนาเว็บ', cover: 1, fieldId: 'software',
    axes: ['software.web'], targetLevel: 2, courseRef: 'c', learningOutcomes: ['o'],
    rubric: [{ id: 'r1', label: 'HTML', weight: 100, keywords: ['html'] }],
    cohorts: [{ id: 'c9', startsAt: NOW, deadline: '2026-12-31T16:59:59Z', sponsorEmployerId: E1 }],
  }];
  const landing = landingToState({ now: NOW, workshops: rawWorkshops });
  assert.equal(landing.workshops.length, 1);
  assert.equal(landing.workshops[0].cohorts[0].sponsorEmployerId, `sb:${E1}`);

  const assessmentResult = mockAssess({ fieldId: 'software', part1: [], part2: [{ problemId: 'software.s1.base', choice: 2, reason: 'git' }] });
  const s = snapshotToState({
    now: NOW,
    me: { id: E1, kind: 'employer', name: 'บริษัททดสอบ', employer_type: 'juristic', verification: 'juristic' },
    people: [
      { id: E1, kind: 'employer', name: 'บริษัททดสอบ', employer_type: 'juristic', verification: 'juristic' },
      { id: U1, kind: 'user', name: 'นัท', age_group: 'adult', guardian_verified: false },
    ],
    workshops: rawWorkshops,
    submissions: [{
      id: 'sub-1', workshopId: 'w9', cohortId: 'c9', userId: U1,
      versions: [{ text: 'ใช้ html ชัดเจน', at: NOW }],
      grades: [{ versionIndex: 0, total: 100, criteria: [{ id: 'r1', score: 100, reason: 'พบ 1' }], at: NOW }],
    }],
    assessments: [{
      id: 'as-1', userId: U1, fieldId: 'software', kind: 'full', at: NOW, result: assessmentResult, attachments: [],
    }],
    skillPrefs: [{ userId: U1, targetFieldId: 'software', hideGraph: false }],
  });

  const wsHtml = renderWorkshopDetail(s, 'w9', NOW);
  assert.ok(wsHtml.includes('โจทย์จริง') && wsHtml.includes('บริษัททดสอบ'));
  const profHtml = renderProfile(s, `sb:${U1}`, NOW);
  assert.ok(profHtml.includes('100') && profHtml.includes('class="radar"'));
  const skillsHtml = renderSkills({ ...s, session: `sb:${U1}` }, 'software', NOW);
  assert.ok(skillsHtml.includes('class="radar"'));
});

test('Part 3: snapshotToState maps chats, messages, blocks, and reports', () => {
  const s = snapshotToState({
    now: NOW,
    me: { id: U1, kind: 'user', name: 'นัท', age_group: 'adult', guardian_verified: false },
    people: [
      { id: E1, kind: 'employer', name: 'บริษัททดสอบ', employer_type: 'juristic', verification: 'juristic' },
      { id: U1, kind: 'user', name: 'นัท', age_group: 'adult', guardian_verified: false },
    ],
    chats: [{
      id: 'ch-1', employerId: E1, userId: U1,
      messages: [{ id: 'm-1', fromId: E1, text: 'สนใจงานไหม', at: NOW }],
    }],
    blocks: [[U1, E1]],
    reports: [{ id: 'rp-1', byId: U1, targetId: E1, chatId: 'ch-1', messages: [{ fromId: E1, text: 'สนใจงานไหม', at: NOW }], at: NOW }],
  });
  const listHtml = renderChatList(s);
  assert.ok(listHtml.includes('บริษัททดสอบ') && listHtml.includes('สนใจงานไหม'));
  const chatHtml = renderChat(s, 'ch-1', {}, NOW);
  assert.ok(chatHtml.includes('สนใจงานไหม') && chatHtml.includes('คุณบล็อกผู้ใช้นี้แล้ว'));
});

test('Part 4: snapshotToState maps jobs (with system autoClose), reviews, and notifications (with guardian copy)', () => {
  const s = snapshotToState({
    now: NOW,
    me: { id: U1, kind: 'user', name: 'นัท', age_group: 'young', guardian_verified: true },
    people: [
      { id: E1, kind: 'employer', name: 'บริษัททดสอบ', employer_type: 'juristic', verification: 'juristic' },
      { id: U1, kind: 'user', name: 'นัท', age_group: 'young', guardian_verified: true },
    ],
    chats: [{ id: 'ch-1', employerId: E1, userId: U1, messages: [] }],
    jobs: [
      { id: 'j-1', employerId: E1, userId: U1, title: 'วาดภาพ', status: 'completed', submittedAt: NOW, history: [{ action: 'create', actorId: E1, at: NOW }] },
      { id: 'j-2', employerId: E1, userId: U1, title: 'โลโก้', status: 'auto_closed', submittedAt: '2026-11-01T00:00:00Z', history: [{ action: 'autoClose', actorId: 'system', at: NOW }] },
    ],
    reviews: [
      { id: 'rv-1', jobId: 'j-1', fromId: E1, toId: U1, answers: { rehire: true, onTime: true, asAgreed: true }, status: 'active', at: NOW },
    ],
    notifications: [
      { id: 'n-1', to: U1, text: 'งานใหม่', href: '', read: false, at: NOW },
      { id: 'n-2', to: `guardian:${U1}`, text: 'ผู้ใช้ตกลงรับงาน: วาดภาพ', href: '', read: false, at: NOW },
    ],
  });
  assert.equal(s.jobs[1].history[0].actorId, 'system');
  const chatHtml = renderChat(s, 'ch-1', {}, NOW);
  assert.ok(chatHtml.includes('วาดภาพ') && chatHtml.includes('data-action="review"'));
  assert.ok(chatHtml.includes('ส่งงานแล้ว นายจ้างไม่ยืนยัน'));
  const noteHtml = renderNotifications(s);
  assert.ok(noteHtml.includes('งานใหม่') && noteHtml.includes('ถึงผู้ปกครอง') && noteHtml.includes('ผู้ใช้ตกลงรับงาน: วาดภาพ'));
});

test('Part 5: snapshotToState maps courses, problemReviews, audits, views, and kpiChatsCount for admin', () => {
  const s = snapshotToState({
    now: NOW,
    me: { id: U1, kind: 'user', name: 'ทีมงาน', age_group: 'adult', is_admin: true },
    people: [
      { id: U1, kind: 'user', name: 'ทีมงาน', age_group: 'adult', email: 'team@x.test', is_admin: true },
      { id: E1, kind: 'employer', name: 'บริษัททดสอบ', employer_type: 'juristic', verification: 'pending', email: 'e@x.test' },
    ],
    courses: [{ id: 'c-1', fieldId: 'software', title: 'คอร์สจริง', provider: 'Open', url: 'https://c.test', axes: [{ axisId: 'software.web', from: 0, to: 2 }], hours: 4, free: true }],
    problemReviews: { 'software.s1.base': true },
    audits: [{ id: 'au-1', kind: 'grade', refId: 'sub-1', verdict: 'ok', note: 'ดี', by: U1, at: NOW }],
    views: [{ employerId: E1, userId: U1, at: NOW }],
    kpiChatsCount: 7,
  });
  assert.equal(s.courses[0].title, 'คอร์สจริง');
  assert.equal(s.problemReviews['software.s1.base'], true);
  assert.equal(s.audits[0].by, `sb:${U1}`);
  assert.equal(s.views[0].employerId, `sb:${E1}`);
  const k = kpis(s, NOW);
  assert.equal(k.chatsStarted, 7);
  assert.equal(k.employerViews, 1);
  assert.equal(k.pendingEmployers, 1);

  const overview = renderAdmin(s, { tab: 'overview' }, NOW);
  assert.ok(overview.includes('7') && overview.includes('1'));
  const usersTab = renderAdmin(s, { tab: 'users' }, NOW);
  assert.ok(usersTab.includes('e@x.test') && usersTab.includes(`data-employer-id="sb:${E1}"`));
  const coursesTab = renderAdmin(s, { tab: 'courses' }, NOW);
  assert.ok(coursesTab.includes('คอร์สจริง'));
});

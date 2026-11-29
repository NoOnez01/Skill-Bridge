import { test } from 'node:test';
import { REVIEW_FORMS } from '../src/domain/review.js';
import assert from 'node:assert/strict';
import { seed } from '../src/data/seed.js';
import { renderHome } from '../src/ui/views/home.js';
import { renderLogin, renderSignup } from '../src/ui/views/auth.js';
import { renderDashboard } from '../src/ui/views/dashboard.js';
import { renderWorkshopList, renderWorkshopDetail } from '../src/ui/views/workshops.js';
import { renderProfile } from '../src/ui/views/profile.js';
import { renderChat, renderChatList, renderNotifications } from '../src/ui/views/chat.js';
import { createJob, applyAction, tick } from '../src/domain/hire.js';

const NOW = '2026-11-28T09:00:00Z';
const as = (id, mutate = (s) => s) => {
  const s = seed(NOW);
  s.session = id;
  for (const p of Object.values(s.people)) p.verified = p.kind === 'employer' ? p.verification !== 'pending' : p.guardianVerified;
  s.jobs = s.jobs.map((j) => tick(j, NOW));
  return mutate(s);
};
const WORKER_QS = REVIEW_FORMS.worker.questions.map(([, q]) => q);
const EMPLOYER_QS = REVIEW_FORMS.employer.questions.map(([, q]) => q);

test('every page starts with a hero', () => {
  const pages = [
    renderHome(as(null), {}, NOW), renderLogin(as(null), {}, NOW), renderSignup(as(null), {}),
    renderDashboard(as('u1'), {}, NOW), renderWorkshopList(as('u1'), NOW), renderWorkshopDetail(as('u1'), 'w1', NOW),
    renderProfile(as('u1'), 'u1', NOW), renderChat(as('u1'), 'ch1', {}, NOW), renderChatList(as('u1')), renderNotifications(as('u1')),
  ];
  for (const out of pages) assert.match(out.trimStart(), /^<header class="hero/);
});

test('landing shows the journey, age rules and open workshops; track tabs filter', () => {
  const out = renderHome(as(null), {}, NOW);
  assert.ok(out.includes('จากโจทย์แรก ถึงงานแรก'));
  for (const age of ['ต่ำกว่า 15', '15–17', '18–19', '20+']) assert.ok(out.includes(age));
  for (const id of ['w1', 'w2', 'w3']) assert.ok(out.includes(`href="#/workshops/${id}"`));
  const web = renderHome(as(null), { track: 'พัฒนาเว็บ' }, NOW);
  assert.ok(web.includes('href="#/workshops/w3"') && !web.includes('href="#/workshops/w1"'));
});

test('auth: password fields are never named, so they are never submitted', () => {
  for (const out of [renderLogin(as(null), {}, NOW), renderSignup(as(null), {})]) {
    assert.ok(out.includes('type="password"'));
    assert.ok(!/type="password"[^>]*name=|name="[^"]*"[^>]*type="password"/.test(out));
    assert.ok(!out.includes('@demo.test'));
  }
  assert.ok(!renderLogin(as(null), {}, NOW).includes('data-action="login"'));
  assert.ok(renderLogin(as(null), {}, NOW).includes('data-real="login-email"'));
  assert.ok(!renderSignup(as(null), {}).includes('value="employer"'), 'sign-up offers no employer role');
});

test('dashboard: employer sees results with sponsor priority; pending employer and guardian-pending user see a lock', () => {
  const e1 = renderDashboard(as('e1'), {}, NOW);
  assert.ok(e1.includes('class="card result priority"'));
  assert.ok(e1.includes('ทำจบรุ่นที่บริษัทคุณสนับสนุน'));
  assert.ok(e1.includes('ประเมินโดย AI'));
  assert.ok(e1.includes('ผู้ใช้ใหม่'));
  const e3 = renderDashboard(as('e3'), {}, NOW);
  assert.ok(e3.includes('class="locked"') && !e3.includes('data-action="approveEmployer"'));
  const u4 = renderDashboard(as('u4'), {}, NOW);
  assert.ok(u4.includes('class="locked"') && u4.includes('data-real="guardian-invite"') && !u4.includes('data-action="approveGuardian"'));
  assert.ok(!renderDashboard(as('u1'), {}, NOW).includes('id="search"'), 'talent search moved to the employer menu (#/search)');
  assert.ok(renderDashboard(as('e1'), { q: '<b>x' }, NOW).includes('&lt;b&gt;x'));
});

test('workshop detail: public rubric, versions, AI label, sponsor note, closed cohort', () => {
  const out = renderWorkshopDetail(as('u1'), 'w1', NOW);
  assert.ok(out.includes('เกณฑ์การให้คะแนน'));
  assert.ok(out.includes('ฉบับที่ 1 (ร่างแรก)') && out.includes('ฉบับที่ 2'));
  assert.ok(out.includes('ประเมินโดย AI'));
  assert.ok(out.includes('รุ่นนี้สนับสนุนโดย บริษัท ฟ้าใส สตูดิโอ จำกัด (สมมติ) ผู้ทำจบจะได้รับการพิจารณาจ้างก่อน'));
  assert.ok(out.includes('disabled'), 'latest version already graded → grade button disabled');
  assert.ok(renderWorkshopDetail(as('u2'), 'w1', '2027-06-01T00:00:00Z').includes('รุ่นนี้ปิดรับงานแล้ว'));
  assert.ok(renderWorkshopDetail(as('u4'), 'w1', NOW).includes('รอผู้ปกครองยืนยัน'));
  const xss = as('u1', (s) => { s.submissions[0].versions.push({ text: '<script>x</script>', at: NOW }); return s; });
  assert.ok(renderWorkshopDetail(xss, 'w1', NOW).includes('&lt;script&gt;'));
});

test('profile: new-user badge instead of 0, credit method, contact rules', () => {
  const u2 = renderProfile(as('e1'), 'u2', NOW);
  assert.ok(u2.includes('ผู้ใช้ใหม่') && !u2.includes('class="credit-score"'));
  const u1 = renderProfile(as('u1'), 'u1', NOW);
  assert.ok(u1.includes('วิธีคิดเครดิต') && u1.includes('คิดจากผู้รีวิว 2 รายที่ไม่ซ้ำกัน'));
  for (const q of WORKER_QS) assert.ok(u1.includes(q), q);
  assert.ok(u1.includes('review-comment'), 'written comments are shown');
  assert.ok(!u1.includes('data-action="block"'), 'no block on own profile');
  assert.ok(renderProfile(as('e1'), 'u1', NOW).includes('data-action="hire"'));
  assert.ok(renderProfile(as('e1'), 'u3', NOW).includes('ผู้ใช้อายุต่ำกว่า 18 ปี ดูผลงานได้อย่างเดียว'));
  assert.ok(renderProfile(as('e3'), 'u1', NOW).includes('ต้องยืนยันตัวตนนายจ้างก่อน'));
  const blocked = renderProfile(as('e1', (s) => { s.blocks.push(['e1', 'u1']); return s; }), 'u1', NOW);
  assert.ok(!blocked.includes('data-action="startChat"'));
  const e2 = renderProfile(as('u1'), 'e2', NOW);
  assert.ok(e2.includes('บุคคลธรรมดา') && e2.includes('ส่งงานแล้ว นายจ้างไม่ยืนยัน'));
});

test('chat: notice, party-specific buttons with data-from, stepper order, reviews, report, block', () => {
  const offered = (s) => { s.jobs.push(createJob({ id: 'jx', employerId: 'e1', userId: 'u1', title: 'งานทดสอบ' }, NOW)); return s; };
  const asUser = renderChat(as('u1', offered), 'ch1', {}, NOW);
  assert.ok(asUser.includes('ข้อความเก็บในระบบและเห็นเฉพาะคู่สนทนา'));
  assert.ok(asUser.includes('data-step="accept" data-from="offered"'));
  assert.ok(!renderChat(as('e1', offered), 'ch1', {}, NOW).includes('data-step="accept"'));
  const labels = [...asUser.slice(asUser.indexOf('class="stepper"')).matchAll(/<span class="step-label">([^<]+)</g)].slice(0, 5).map((m) => m[1]);
  assert.deepEqual(labels, ['ยืนยันจ้าง', 'รับงาน', 'ส่งงานแล้ว', 'ปิดงาน', 'ยืนยันปิดงาน']);
  const submitted = (s) => { let j = createJob({ id: 'jy', employerId: 'e1', userId: 'u1', title: 'ส่งแล้ว' }, NOW); j = applyAction(j, 'accept', 'u1', NOW).job; j = applyAction(j, 'submit', 'u1', NOW).job; s.jobs.push(j); return s; };
  assert.ok(renderChat(as('e1', submitted), 'ch1', {}, NOW).includes('นายจ้างมีเวลายืนยันอีก 14 วัน'));
  const unreviewed = renderChat(as('u1', (s) => { s.reviews = s.reviews.filter((r) => r.id !== 'r2'); return s; }), 'ch1', {}, NOW);
  for (const q of EMPLOYER_QS) assert.ok(unreviewed.includes(q), 'worker reviews the employer with the employer form');
  assert.ok(unreviewed.includes('name="comment"'));
  assert.ok(unreviewed.includes('data-action="review"'));
  assert.ok(renderChat(as('u5'), 'ch2', {}, NOW).includes('data-step="dispute"'));
  assert.equal((renderChat(as('u1'), 'ch1', { report: '1' }, NOW).match(/name="messageIndexes"/g) ?? []).length, 2);
  const blocked = renderChat(as('u1', (s) => { s.blocks.push(['u1', 'e1']); return s; }), 'ch1', {}, NOW);
  assert.ok(blocked.includes('คุณบล็อกผู้ใช้นี้แล้ว') && !blocked.includes('data-action="sendMessage"'));
  assert.ok(renderChat(as('u2'), 'ch1', {}, NOW).includes('ไม่พบแชทนี้'));
  const xss = as('u1', (s) => { s.chats[0].messages.push({ fromId: 'e1', text: '<img src=x onerror=alert(1)>', at: NOW }); return s; });
  assert.ok(renderChat(xss, 'ch1', {}, NOW).includes('&lt;img src=x onerror=alert(1)&gt;'));
});

test('notifications show guardian copies to the user', () => {
  const s = as('u2', (st) => { st.notifications.push({ to: 'guardian:u2', text: 'ผู้ใช้ตกลงรับงาน: โปสเตอร์', at: NOW, read: false }); return st; });
  const out = renderNotifications(s);
  assert.ok(out.includes('ถึงผู้ปกครอง') && out.includes('ผู้ใช้ตกลงรับงาน: โปสเตอร์'));
});

test('login offers LINE sign-in and has no demo persona picker', async () => {
  const out = renderLogin(as(null), {}, NOW);
  assert.ok(out.includes('data-real="line"'));
  assert.ok(out.includes('เข้าสู่ระบบด้วย LINE'));
  assert.ok(!out.includes('persona-pick'));
});

test('onboarding asks for name and birth date only (user account), prefilled and escaped', async () => {
  const { renderOnboarding } = await import('../src/ui/views/auth.js');
  const out = renderOnboarding(as(null), { name: '<b>LINE</b>', email: 'a@x.test' });
  assert.ok(out.includes('data-real="onboard"'));
  assert.ok(out.includes('name="kind" value="user"') && !out.includes('value="employer"'));
  assert.ok(out.includes('name="birthDate"') && !out.includes('name="employerType"'));
  assert.ok(out.includes('value="&lt;b&gt;LINE&lt;/b&gt;"'));
  assert.match(out.trimStart(), /^<header class="hero/);
});

test('guardian pages: invite link page and the guardian consent form', async () => {
  const { renderGuardianInvite, renderGuardianForm } = await import('../src/ui/views/guardian.js');
  const invite = renderGuardianInvite(as(null), { url: 'https://x.test/#/guardian?t=abc', expiresAt: NOW, status: 'ready' });
  assert.match(invite.trimStart(), /^<header class="hero/);
  assert.ok(invite.includes('https://x.test/#/guardian?t=abc'));
  assert.ok(invite.includes('https://line.me/R/share?text='));
  assert.ok(invite.includes('data-real="copy-invite"'));

  const form = renderGuardianForm(as(null), { status: 'ready', token: 'abc', info: { child_name: '<b>ลูก</b>', expires_at: NOW } });
  assert.ok(form.includes('&lt;b&gt;ลูก&lt;/b&gt;'));
  for (const f of ['guardianName', 'relationship', 'idNumber', 'birthDate', 'signedName', 'agree']) assert.ok(form.includes(`name="${f}"`), f);
  assert.ok(form.includes('data-real="guardian-sign"'));
  assert.ok(form.includes('ไม่เก็บเลขบัตรเต็มหรือรูปบัตร'));
  assert.ok(renderGuardianForm(as(null), { status: 'invalid' }).includes('ลิงก์นี้ใช้ไม่ได้'));
  assert.ok(renderGuardianForm(as(null), { status: 'done' }).includes('ยืนยันเรียบร้อย'));
});

test('profile shows bio editor only to the owner and removes demo buttons', () => {
  const own = renderProfile(as('u1'), 'u1', NOW);
  assert.ok(own.includes('data-real="update-bio"'));
  const other = renderProfile(as('e1'), 'u1', NOW);
  assert.ok(!other.includes('data-real="update-bio"'));
  const unverified = renderProfile(as('e3'), 'u1', NOW);
  assert.ok(!unverified.includes('data-action="approveEmployer"'));
  const ch = renderChat(as('u1'), 'ch1', {}, NOW);
  assert.ok(!ch.includes('advanceDays') && !ch.includes('demo-box'));
});

// ---------- skill assessment flow ----------
test('assessment flow renders each stage', async () => {
  const { renderAssessment } = await import('../src/ui/views/assessment.js');
  const draft = (d) => (s) => { s.drafts.u2 = { stage: 'part1', targetFieldId: null, part1: [], fieldId: null, part2: [], current: null, kind: 'full', axisId: null, ...d }; return s; };

  const start = renderAssessment(as('u2'), NOW);
  assert.match(start.trimStart(), /^<header class="hero/);
  assert.equal((start.match(/data-action="draftStart" data-target-field-id="[a-z]+"/g) ?? []).length, 12);
  assert.ok(start.includes('data-target-field-id=""'), 'AI-suggest button');
  assert.ok(start.includes('เหลือ 3 ครั้งในเดือนนี้'));
  assert.ok(start.includes('ข้อมูลตัวอย่าง'));

  const p1 = renderAssessment(as('u2', draft({})), NOW);
  assert.ok(p1.includes('ข้อ 1/8'));
  assert.equal((p1.match(/data-action="draftPart1"/g) ?? []).length, 2);

  const pick = renderAssessment(as('u2', draft({ stage: 'pick', part1: ['p1', 'p2', 'p3', 'p4', 'p5', 'p6', 'p7', 'p8'].map((itemId) => ({ itemId, choice: 0 })) })), NOW);
  assert.equal((pick.match(/data-action="draftPick"/g) ?? []).length, 3);

  const p2 = renderAssessment(as('u2', draft({ stage: 'part2', fieldId: 'software', current: 'software.s1.base' })), NOW);
  assert.ok(p2.includes('โจทย์ 1/3'));
  assert.ok(p2.includes('ร่าง ยังไม่ผ่านผู้เชี่ยวชาญ'));
  assert.ok(p2.includes('maxlength="200"'));
  assert.ok(p2.includes('data-action="draftPart2" data-problem-id="software.s1.base"'));
  assert.ok(p2.includes('data-action="draftCancel"'));
  // The reason box has a per-scenario id, so text typed in one scenario is not restored into the next one.
  assert.match(p2, /<input id="reason-software\.s1\.base" name="reason"/);
  const next = renderAssessment(as('u2', draft({ stage: 'part2', fieldId: 'software', current: 'software.s2.base', part2: [{ problemId: 'software.s1.base', choice: 0, reason: 'x' }] })), NOW);
  assert.doesNotMatch(next, /id="reason-software\.s1\.base"/);

  const done = renderAssessment(as('u2', draft({ stage: 'part2', fieldId: 'software', current: null, part2: [{ problemId: 'software.s1.base', choice: 0, reason: '' }] })), NOW);
  assert.ok(done.includes('กำลังวิเคราะห์'));
  for (const out of [p1, pick, p2, done]) assert.match(out.trimStart(), /^<header class="hero/);
});

// ---------- skill results, profile and dashboard ----------
test('skills page: radar, preliminary label, analysis per skill, evidence, references, recommendations, recheck', async () => {
  const { renderSkills } = await import('../src/ui/views/skills.js');
  const { mockAssess, nextProblem } = await import('../src/domain/assessment.js');
  const { problemById } = await import('../src/data/skills/problems.js');
  const part2 = [];
  for (let n = nextProblem('software', part2); n; n = nextProblem('software', part2)) part2.push({ problemId: n.problemId, choice: 0, reason: '<img src=x onload=alert(1)>' });
  const result = mockAssess({ fieldId: 'software', part1: [], part2 });
  const st = as('u1', (s) => {
    s.assessments.push({ id: 'as1', userId: 'u1', fieldId: 'software', kind: 'full', at: NOW, result });
    s.skillPrefs.u1 = { targetFieldId: 'software', hideGraph: false };
    return s;
  });
  const out = renderSkills(st, 'software', NOW);
  assert.match(out.trimStart(), /^<header class="hero/);
  assert.ok(out.includes('class="radar"'));
  assert.ok(out.includes('ประเมินเบื้องต้น'));
  assert.ok(out.includes('ข้อมูลตัวอย่าง'));
  assert.ok(/ddat-capability-framework|tpqi\.go\.th|onetonline\.org/.test(out));
  assert.ok(out.includes('&lt;img src=x onload=alert(1)&gt;'));
  assert.ok(!out.includes('<img src=x'));
  assert.ok(out.includes('ปิดช่องว่าง Programming: Unaware → Practitioner'));
  assert.ok(out.includes('data-kind="axis"'));
  assert.ok(!out.includes('setHideGraph') && !out.includes('ใครเห็นกราฟนี้'), 'privacy panel removed');
  assert.ok(out.includes('ผลวิเคราะห์ทักษะ') && out.includes('ระดับตอนนี้') && out.includes('level-meter'));

  const empty = renderSkills(as('u2'), null, NOW);
  assert.ok(empty.includes('href="#/assessment"'));

  const profileAsEmployer = renderProfile({ ...st, session: 'e1' }, 'u1', NOW);
  assert.ok(profileAsEmployer.includes('class="radar"'));
  const hidden = { ...st, skillPrefs: { u1: { targetFieldId: 'software', hideGraph: true } } };
  assert.ok(renderProfile({ ...hidden, session: 'e1' }, 'u1', NOW).includes('class="radar"'), 'the graph is always shown now');
  const own = renderProfile(hidden, 'u1', NOW);
  assert.ok(own.includes('class="radar"') && !own.includes('ซ่อนจากนายจ้างอยู่'));

  assert.ok(renderDashboard(as('u2'), {}, NOW).includes('href="#/assessment"'));
  assert.ok(renderDashboard(st, {}, NOW).includes('href="#/skills"'));
});

test('profile lets viewers switch between assessed fields', async () => {
  const { mockAssess } = await import('../src/domain/assessment.js');
  const add = (s, fieldId, at) => s.assessments.push({ id: `a-${fieldId}`, userId: 'u1', fieldId, kind: 'full', at, result: mockAssess({ fieldId, part1: [], part2: [] }) });
  const st = as('e1', (s) => { add(s, 'data', '2026-11-01T00:00:00Z'); add(s, 'design', '2026-11-02T00:00:00Z'); s.skillPrefs.u1 = { targetFieldId: 'data', hideGraph: false }; return s; });
  const def = renderProfile(st, 'u1', NOW);
  assert.ok(def.includes('ทักษะสายข้อมูลและวิเคราะห์'));
  assert.ok(def.includes('href="#/profile/u1?field=design"'));
  const other = renderProfile(st, 'u1', NOW, 'design');
  assert.ok(other.includes('ทักษะสายออกแบบและครีเอทีฟ'));
  assert.ok(!renderProfile(st, 'u1', NOW, 'nope').includes('ทักษะสายnope'));
  const hidden = { ...st, skillPrefs: { u1: { targetFieldId: 'data', hideGraph: true } } };
  assert.ok(renderProfile(hidden, 'u1', NOW, 'design').includes('class="radar"'));
});

test('boolean-ish ARIA attributes render as real attributes, not escaped text', () => {
  assert.ok(renderLogin(as(null), {}, NOW).includes('href="#/login" aria-current="page"'));
  assert.ok(renderHome(as(null), { track: 'กราฟิก' }, NOW).includes('aria-selected="true">กราฟิก'));
  const offered = (s) => { s.jobs.push(createJob({ id: 'jx', employerId: 'e1', userId: 'u1', title: 'x' }, NOW)); return s; };
  assert.ok(renderChat(as('u1', offered), 'ch1', {}, NOW).includes('aria-current="step"'));
  for (const out of [renderLogin(as(null), {}, NOW), renderHome(as(null), {}, NOW)]) assert.ok(!out.includes('=&quot;'));
});

test('attach step lists attached work, offers add/remove/finish; skills evidence links attached work safely', async () => {
  const { renderAssessment } = await import('../src/ui/views/assessment.js');
  const { renderSkills } = await import('../src/ui/views/skills.js');
  const { mockAssess, nextProblem } = await import('../src/domain/assessment.js');
  const att = [{ title: '<b>เว็บ</b>', url: 'https://github.com/x/cafe?a=1&b=2', note: 'n', axes: ['software.web'] }];
  const st = as('u2', (s) => { s.drafts.u2 = { stage: 'attach', targetFieldId: 'software', part1: [], fieldId: 'software', part2: [], current: null, kind: 'full', axisId: null, attachments: att }; return s; });
  const out = renderAssessment(st, NOW);
  assert.match(out.trimStart(), /^<header class="hero/);
  assert.ok(out.includes('data-action="draftAttach"'));
  assert.ok(out.includes('name="url"') && out.includes('type="url"'));
  assert.equal((out.match(/name="axes" value="software\./g) ?? []).length, 6);
  assert.ok(out.includes('&lt;b&gt;เว็บ&lt;/b&gt;'));
  assert.ok(out.includes('data-action="draftDetach" data-index="0"'));
  assert.ok(out.includes('data-action="draftFinish"'));
  assert.ok(out.includes('ไม่บังคับ'));

  const part2 = [];
  for (let n = nextProblem('software', part2); n; n = nextProblem('software', part2)) part2.push({ problemId: n.problemId, choice: 1, reason: '' });
  const result = mockAssess({ fieldId: 'software', part1: [], part2, attachments: att });
  const s2 = as('u2', (s) => { s.assessments.push({ id: 'a', userId: 'u2', fieldId: 'software', kind: 'full', at: NOW, result, attachments: att }); return s; });
  const skills = renderSkills(s2, 'software', NOW);
  assert.ok(skills.includes('href="https://github.com/x/cafe?a=1&amp;b=2"'));
  assert.ok(skills.includes('rel="noopener'));
});

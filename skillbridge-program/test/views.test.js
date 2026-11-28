import { test } from 'node:test';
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
const QUESTIONS = ['จะจ้างหรือทำงานกับคนนี้อีกไหม', 'ส่งงาน (หรือจ่ายงาน) ตรงเวลาไหม', 'งานตรงตามที่ตกลงไหม'];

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
  }
  assert.ok(renderLogin(as(null), {}, NOW).includes('data-action="login" data-person-id="u1"'));
  assert.ok(renderSignup(as(null), { kind: 'employer' }).includes('value="employer" checked'));
});

test('dashboard: employer sees results with sponsor priority; pending employer and guardian-pending user see a lock', () => {
  const e1 = renderDashboard(as('e1'), {}, NOW);
  assert.ok(e1.includes('class="card result priority"'));
  assert.ok(e1.includes('ทำจบรุ่นที่บริษัทคุณสนับสนุน'));
  assert.ok(e1.includes('ประเมินโดย AI'));
  assert.ok(e1.includes('ผู้ใช้ใหม่'));
  const e3 = renderDashboard(as('e3'), {}, NOW);
  assert.ok(e3.includes('class="locked"') && e3.includes('data-action="approveEmployer"'));
  const u4 = renderDashboard(as('u4'), {}, NOW);
  assert.ok(u4.includes('class="locked"') && u4.includes('data-action="approveGuardian"'));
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
  for (const q of QUESTIONS) assert.ok(u1.includes(q));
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
  assert.ok(asUser.includes('ข้อความเข้ารหัส ระบบอ่านไม่ได้ (จำลอง)'));
  assert.ok(asUser.includes('data-step="accept" data-from="offered"'));
  assert.ok(!renderChat(as('e1', offered), 'ch1', {}, NOW).includes('data-step="accept"'));
  const labels = [...asUser.slice(asUser.indexOf('class="stepper"')).matchAll(/<span class="step-label">([^<]+)</g)].slice(0, 5).map((m) => m[1]);
  assert.deepEqual(labels, ['ยืนยันจ้าง', 'รับงาน', 'ส่งงานแล้ว', 'ปิดงาน', 'ยืนยันปิดงาน']);
  const submitted = (s) => { let j = createJob({ id: 'jy', employerId: 'e1', userId: 'u1', title: 'ส่งแล้ว' }, NOW); j = applyAction(j, 'accept', 'u1', NOW).job; j = applyAction(j, 'submit', 'u1', NOW).job; s.jobs.push(j); return s; };
  assert.ok(renderChat(as('e1', submitted), 'ch1', {}, NOW).includes('นายจ้างมีเวลายืนยันอีก 14 วัน'));
  const unreviewed = renderChat(as('u1', (s) => { s.reviews = s.reviews.filter((r) => r.id !== 'r2'); return s; }), 'ch1', {}, NOW);
  for (const q of QUESTIONS) assert.ok(unreviewed.includes(q));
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

test('login offers LINE sign-in and keeps the demo accounts', async () => {
  const out = renderLogin(as(null), {}, NOW);
  assert.ok(out.includes('data-real="line"'));
  assert.ok(out.includes('เข้าสู่ระบบด้วย LINE'));
  assert.ok(out.includes('data-action="login" data-person-id="u1"'));
});

test('onboarding asks for role, name, birth date or employer type, prefilled and escaped', async () => {
  const { renderOnboarding } = await import('../src/ui/views/auth.js');
  const out = renderOnboarding(as(null), { name: '<b>LINE</b>', email: 'a@x.test' });
  assert.ok(out.includes('data-real="onboard"'));
  assert.ok(out.includes('name="kind" value="user"') && out.includes('name="kind" value="employer"'));
  assert.ok(out.includes('name="birthDate"') && out.includes('name="employerType"'));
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

test('real accounts get a guardian-invite button instead of the demo approval', () => {
  const real = as('sbx', (s) => {
    s.people.sbx = { id: 'sbx', kind: 'user', name: 'จริง', email: 'r@x.test', birthDate: '2009-01-01', guardianVerified: false, real: true, verified: false };
    return s;
  });
  for (const out of [renderDashboard(real, {}, NOW), renderWorkshopDetail(real, 'w1', NOW)]) {
    assert.ok(out.includes('data-real="guardian-invite"'));
    assert.ok(!out.includes('data-action="approveGuardian"'));
  }
});

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { createStore } from '../src/store.js';
import { seed } from '../src/data/seed.js';
import { sha256Hex } from '../src/domain/sha256.js';
import { qrMatrix, qrSvg } from '../src/ui/qr.js';
import { SCENARIOS } from '../src/data/discovery.js';
import { scoreScenarios, analyzeOpenText, discoveryProfile, discoveryInput, recommendWorkshops, discoveryComplete } from '../src/domain/discovery.js';
import { avatarSpec, isAvatarSpec } from '../src/domain/avatar.js';
import { avatarSvg, avatarOf } from '../src/ui/avatar-svg.js';
import { semanticSearch, tokenize, conceptsIn } from '../src/domain/semantic.js';
import { personalDeadline, fmtLeft, timerState } from '../src/domain/timer.js';
import { certificateHash, evidenceHash, certEligibility, isCode, verifyUrl } from '../src/domain/certificate.js';
import { checkAttached, checkPicked, fileKind, publicFileUrl } from '../src/domain/media.js';
import { xpOf, levelOf, streakOf, badgesOf, mascot, atRiskUsers, inProgress } from '../src/domain/gamify.js';
import { competencies, levelFromScore } from '../src/domain/competency.js';
import { renderDiscover } from '../src/ui/views/discover.js';
import { renderVerify } from '../src/ui/views/verify.js';
import { renderWorkshopDetail } from '../src/ui/views/workshops.js';
import { renderSettings } from '../src/ui/views/settings.js';
import { renderProfile } from '../src/ui/views/profile.js';
import { renderDashboard } from '../src/ui/views/dashboard.js';
import { renderAdmin } from '../src/ui/views/admin.js';
import { growthToState } from '../src/remote.js';

const NOW = '2026-11-28T09:00:00Z';
const DAY = 86_400_000;
const later = (days) => new Date(Date.parse(NOW) + days * DAY).toISOString();
const memoryStorage = () => { const data = {}; return { getItem: (k) => data[k] ?? null, setItem: (k, v) => { data[k] = String(v); } }; };
const make = (now = NOW) => createStore({ storage: memoryStorage(), now: () => now });
const as = (store, id) => assert.equal(store.dispatch({ type: 'login', personId: id }).ok, true);
const st = (id) => { const s = seed(NOW); s.session = id; return s; };
const allAnswers = (choice = 0) => Object.fromEntries(SCENARIOS.map((x) => [x.id, String(choice)]));

test('sha256 matches node:crypto, including Thai text and multi-block input', () => {
  for (const t of ['', 'abc', 'ใบรับรอง SkillBridge', 'x'.repeat(1000)]) {
    assert.equal(sha256Hex(t), createHash('sha256').update(t, 'utf8').digest('hex'));
  }
});

test('qr: version grows with length, finder patterns sit in three corners, too long throws', () => {
  const small = qrMatrix('HELLO');
  assert.equal(small.length, 21);
  const url = qrMatrix('https://noonez01.github.io/Skill-Bridge/#/verify/SB7KQ2M9XA');
  assert.ok(url.length > 21 && (url.length - 17) % 4 === 0);
  for (const [x, y] of [[0, 0], [url.length - 7, 0], [0, url.length - 7]]) {
    assert.equal(url[y][x], true);
    assert.equal(url[y + 1][x + 1], false);
    assert.equal(url[y + 3][x + 3], true);
  }
  assert.throws(() => qrMatrix('x'.repeat(300)), /qr_too_long/);
  assert.match(String(qrSvg('HELLO')), /^<svg class="qr"/);
});

test('discovery: story answers + open text (negation skipped) → profile, fit, avatar', () => {
  assert.equal(scoreScenarios([{ itemId: 'd1', choice: 2 }]).A, 1);
  const t = analyzeOpenText('ชอบวาดรูปและออกแบบโปสเตอร์ แต่ไม่ชอบขายของ');
  assert.ok(t.weights.A >= 2);
  assert.equal(t.weights.E, 0);
  assert.equal(discoveryComplete([{ itemId: 'd1', choice: 0 }]), false);
  const input = discoveryInput({ ...allAnswers(2), o1: 'ชอบวาดการ์ตูน' });
  assert.equal(input.answers.length, SCENARIOS.length);
  const prof = discoveryProfile(input);
  assert.equal(prof.fit.length, 3);
  assert.ok(isAvatarSpec(prof.avatar));
  assert.deepEqual(avatarSpec(prof.riasec), prof.avatar, 'same profile, same character');
  assert.ok(prof.keywords.some((k) => k.word === 'วาด'));
  assert.match(String(avatarSvg(prof.avatar)), /<svg class="avatar-svg"/);
});

test('discovery: hybrid recommendations skip workshops already started and explain why', () => {
  const s = st('u1');
  const d = s.discoveries.find((x) => x.userId === 'u1');
  const recs = recommendWorkshops(s, 'u1', d);
  assert.ok(recs.every((r) => !s.submissions.some((x) => x.userId === 'u1' && x.workshopId === r.workshopId)));
  assert.ok(recs.length && recs[0].reasons.length);
});

test('store: saveDiscovery needs every story answer and keeps only keywords, not the open text', () => {
  const store = make();
  as(store, 'u2');
  assert.deepEqual(store.dispatch({ type: 'saveDiscovery', d1: '0' }), { ok: false, error: 'discovery_incomplete' });
  assert.equal(store.dispatch({ type: 'saveDiscovery', ...allAnswers(1), o1: 'ชอบเขียนโค้ดและทดลอง' }).ok, true);
  const d = store.getState().discoveries.find((x) => x.userId === 'u2');
  assert.ok(d && isAvatarSpec(d.avatar));
  assert.ok(!JSON.stringify(d).includes('ชอบเขียนโค้ดและทดลอง'));
  as(store, 'e1');
  assert.deepEqual(store.dispatch({ type: 'saveDiscovery', ...allAnswers() }), { ok: false, error: 'wrong_role' });
});

test('avatarOf: character when a discovery exists, initial circle otherwise', () => {
  const s = st('u1');
  assert.match(String(avatarOf(s, s.people.u1, 'md')), /avatar art/);
  assert.match(String(avatarOf(s, s.people.u2, 'md')), /avatar usr/);
});

test('semantic search: synonyms find related work; empty need gives nothing', () => {
  const s = st('e1');
  assert.ok(conceptsIn('ทำโลโก้').includes('กราฟิก'));
  assert.ok(tokenize('โลโก้').includes('#กราฟิก'));
  const r = semanticSearch(s, 'อยากได้คนออกแบบโลโก้และป้ายร้าน', NOW);
  assert.equal(r[0].userId, 'u1');
  assert.ok(r[0].match > 0 && r[0].concepts.includes('กราฟิก'));
  const ads = semanticSearch(s, 'คนวางแผนโพสต์เฟซบุ๊กเพิ่มยอดขาย', NOW);
  assert.ok(ads.slice(0, 2).some((x) => x.userId === 'u5'));
  assert.deepEqual(semanticSearch(s, '  ', NOW), []);
});

test('timer: personal deadline is the earlier of start + limit and the cohort deadline', () => {
  const w = { timeLimitDays: 7 };
  assert.equal(personalDeadline(NOW, w, { deadline: later(30) }), later(7));
  assert.equal(personalDeadline(NOW, w, { deadline: later(3) }), later(3));
  assert.equal(fmtLeft(2 * DAY + 5 * 3_600_000), '2 วัน 5 ชม.');
  assert.equal(fmtLeft(-1), 'หมดเวลาแล้ว');
});

test('store: start clock, first version starts it too, time_up after the personal limit', () => {
  const store = make();
  as(store, 'u2');
  assert.equal(store.dispatch({ type: 'startWorkshop', workshopId: 'w1', cohortId: 'c1' }).ok, true);
  assert.equal(store.dispatch({ type: 'startWorkshop', workshopId: 'w1', cohortId: 'c1' }).ok, true, 'pressing again is harmless');
  assert.equal(store.getState().starts.filter((x) => x.userId === 'u2' && x.workshopId === 'w1').length, 1);
  store.dispatch({ type: 'advanceDays', days: 8 });
  assert.deepEqual(store.dispatch({ type: 'submitVersion', workshopId: 'w1', cohortId: 'c1', text: 'งาน' }), { ok: false, error: 'time_up' });
  assert.equal(store.dispatch({ type: 'submitVersion', workshopId: 'w2', cohortId: 'c2', text: 'กลุ่มเป้าหมาย' }).ok, true);
  assert.ok(store.getState().starts.some((x) => x.userId === 'u2' && x.workshopId === 'w2'));
});

test('store: attached files must sit in the owner folder, within count, size and type limits', () => {
  const store = make();
  as(store, 'u2');
  const ok = [{ path: 'u2/a.png', name: 'a.png', type: 'image/png', size: 1000 }];
  assert.equal(store.dispatch({ type: 'submitVersion', workshopId: 'w1', cohortId: 'c1', text: 'โปสเตอร์', files: ok }).ok, true);
  const sub = store.getState().submissions.find((x) => x.userId === 'u2' && x.workshopId === 'w1');
  assert.equal(sub.versions.at(-1).files[0].name, 'a.png');
  const bad = (files) => store.dispatch({ type: 'submitVersion', workshopId: 'w1', cohortId: 'c1', text: 'x', files }).error;
  assert.equal(bad([{ ...ok[0], path: 'u1/a.png' }]), 'file_type');
  assert.equal(bad([{ ...ok[0], type: 'text/html', name: 'a.html' }]), 'file_type');
  assert.equal(bad([{ ...ok[0], size: 60 * 1024 * 1024 }]), 'file_too_big');
  assert.equal(bad(Array(6).fill(ok[0])), 'too_many_files');
  assert.equal(checkPicked([{ name: 'x.svg', type: 'image/svg+xml', size: 10 }]).error, 'file_type');
  assert.equal(checkPicked([{ name: 'main.py', type: '', size: 10 }]).ok, true);
  assert.equal(checkAttached(undefined, 'u2').ok, true);
  assert.equal(fileKind({ type: 'video/mp4' }), 'video');
  assert.match(publicFileUrl('https://x.supabase.co', 'u/รูป 1.png'), /\/storage\/v1\/object\/public\/portfolio\/u\/%E0/);
});

test('certificates: seed hash recomputes; issue needs a finished workshop with 60+; revoked cannot be reissued', () => {
  const s = seed(NOW);
  const cert = s.certificates[0];
  assert.ok(isCode(cert.code));
  assert.equal(certificateHash(cert), cert.hash);
  assert.equal(cert.evidenceHash, evidenceHash(s.submissions.find((x) => x.id === 's1').versions[1].text));
  assert.notEqual(certificateHash({ ...cert, score: 100 - cert.score + 1 }), cert.hash, 'changing the score breaks the hash');
  assert.equal(verifyUrl('https://a.b/c/#/x', cert.code), `https://a.b/c/#/verify/${cert.code}`);

  const store = make();
  as(store, 'u1');
  assert.deepEqual(store.dispatch({ type: 'issueCertificate', submissionId: 's1' }), { ok: true, code: cert.code });
  const s2 = store.getState().submissions.find((x) => x.id === 's2');
  const elig = certEligibility(s2, store.getState().workshops.find((w) => w.id === 'w2'));
  const r = store.dispatch({ type: 'issueCertificate', submissionId: 's2' });
  assert.equal(r.ok, elig.ok);
  if (r.ok) {
    const c = store.getState().certificates.find((x) => x.code === r.code);
    assert.ok(isCode(c.code) && certificateHash(c) === c.hash);
  }
  as(store, 'u2');
  assert.deepEqual(store.dispatch({ type: 'issueCertificate', submissionId: 's1' }), { ok: false, error: 'wrong_role' });
  as(store, 'admin');
  assert.equal(store.dispatch({ type: 'adminRevokeCertificate', code: cert.code }).ok, true);
  as(store, 'u1');
  assert.deepEqual(store.dispatch({ type: 'issueCertificate', submissionId: 's1' }), { ok: false, error: 'cert_revoked' });
});

test('gamification: XP, level, streak, badges, mascot moods, drop-off risk', () => {
  const s = st('u1');
  const xp = xpOf(s, 'u1');
  assert.ok(xp > 0);
  assert.equal(levelOf(450).level, 3);
  assert.equal(streakOf(s, 'u1', NOW).days, 0);
  const earned = badgesOf(s, 'u1', NOW).filter((b) => b.earned).map((b) => b.id);
  for (const id of ['first-step', 'finisher', 'certified', 'self-aware']) assert.ok(earned.includes(id), id);
  assert.equal(mascot(s, 'u3', NOW).mood, 'worried', 'u3 started w2 six days ago with nothing sent: 1 day left');
  assert.equal(mascot(s, 'u4', NOW).mood, 'calm');
  const today = st('u2');
  today.submissions.find((x) => x.userId === 'u2').versions.push({ text: 'แก้', at: NOW });
  assert.equal(mascot(today, 'u2', NOW).mood, 'cheer');
  assert.equal(streakOf(today, 'u2', NOW).days, 1);
  const risk = atRiskUsers(s, NOW);
  assert.equal(risk[0].userId, 'u3');
  assert.equal(risk[0].level, 'high');
  assert.ok(inProgress(s, 'u3', NOW).length === 1);
});

test('competency profile: finished workshops map rubric scores to levels per axis', () => {
  assert.deepEqual([levelFromScore(90), levelFromScore(60), levelFromScore(30), levelFromScore(10)], [3, 2, 1, 0]);
  const list = competencies(seed(NOW), 'u1');
  assert.ok(list.some((c) => c.axisId === 'design.principles' && c.sources[0].workshopId === 'w1'));
});

test('views: discovery quiz then result; verify valid vs tampered; workshop timer + certificate', () => {
  const quiz = renderDiscover(st('u2'));
  assert.ok(quiz.includes('data-action="saveDiscovery"') && quiz.includes('name="d8"'));
  const res = renderDiscover(st('u1'));
  assert.ok(res.includes('คุณคือ') && res.includes('เวิร์กช็อปแนะนำ'));
  assert.ok(renderDiscover(st('u1'), { retake: '1' }).includes('data-action="saveDiscovery"'));

  const s = st(null);
  const cert = s.certificates[0];
  const work = s.submissions.find((x) => x.id === 's1').versions[1];
  const ok = renderVerify(s, { status: 'ready', code: cert.code, cert: { ...cert, work }, base: 'https://x/' });
  assert.ok(ok.includes('เกียรติบัตรนี้ถูกต้อง') && ok.includes('<svg class="qr"') && ok.includes(cert.hash));
  const bad = renderVerify(s, { status: 'ready', code: cert.code, cert: { ...cert, score: 1, work }, base: 'https://x/' });
  assert.ok(bad.includes('ข้อมูลไม่ตรงกัน'));
  assert.ok(renderVerify(s, { status: 'invalid', code: 'NOPE' }).includes('ไม่พบเกียรติบัตร'));

  const fresh = renderWorkshopDetail(st('u2'), 'w1', NOW);
  assert.ok(fresh.includes('data-action="startWorkshop"') && fresh.includes('type="file"'));
  const mine = renderWorkshopDetail(st('u1'), 'w1', NOW);
  assert.ok(mine.includes(`#/verify/${cert.code}`));
});

test('views: profile shows character, badges, skill profile, certificates; dashboard nudges; admin tabs', () => {
  const prof = renderProfile(st('e1'), 'u1', NOW);
  assert.ok(prof.includes('avatar art') && prof.includes('ทักษะจากผลงานจริง') && prof.includes('เกียรติบัตรดิจิทัล') && prof.includes('🎓'));
  const dash = renderDashboard(st('u3'), {}, NOW);
  assert.ok(dash.includes('mascot-card') && dash.includes('นับถอยหลังส่วนตัว'));
  const sem = renderDashboard(st('e1'), { need: 'ออกแบบโลโก้' }, NOW);
  assert.ok(sem.includes('ตรงกับงาน') && sem.includes('#/profile/u1'));
  assert.ok(renderAdmin(st('admin'), { tab: 'dropoff' }, NOW).includes('เสี่ยงสูง'));
  assert.ok(renderAdmin(st('admin'), { tab: 'certs' }, NOW).includes('data-action="adminRevokeCertificate"'));
});

test('remote: growth snapshot rows map to app ids; missing snapshot gives empty lists', () => {
  const g = growthToState({ discoveries: [{ userId: 'abc', riasec: { R: 1 } }], starts: [{ userId: 'abc' }], certificates: [{ userId: 'abc', code: 'X' }] });
  assert.equal(g.discoveries[0].userId, 'sb:abc');
  assert.equal(g.certificates[0].userId, 'sb:abc');
  assert.deepEqual(growthToState(null), { discoveries: [], starts: [], certificates: [], ageVerifiedIds: [], myConsent: null, myNotify: null, images: [], showcase: [], jobPayments: [], dataRequests: [] });
  assert.ok(timerState({ starts: [] }, 'u', { id: 'w' }, { id: 'c', deadline: later(1) }, NOW).started === false);
});

test('courses: online/onsite, workshops live in a course, owner rules decide what a version must contain', async () => {
  const { checkSubmission, normalizeRules, rulesOf, workshopsOf, courseOf } = await import('../src/domain/course.js');
  const { renderCourses, renderCourseDetail } = await import('../src/ui/views/courses.js');
  const s = st('u2');
  assert.ok(s.courses.some((c) => c.mode === 'onsite' && c.location) && s.courses.some((c) => c.mode === 'online'));
  assert.ok(s.workshops.every((w) => courseOf(s, w)), 'every workshop belongs to a course');
  assert.deepEqual(workshopsOf(s, 'c-design-1').map((w) => w.id), ['w1']);
  const list = renderCourses(s, {});
  assert.ok(list.includes('href="#/courses/c-design-1"') && !list.includes('href="#/courses/c-data-1"'));
  assert.ok(renderCourses(s, { all: '1' }).includes('href="#/courses/c-data-1"'));
  assert.ok(renderCourses(s, { mode: 'onsite', all: '1' }).includes('ออนไซต์'));
  assert.ok(renderCourseDetail(s, 'c-design-1', NOW).includes('href="#/workshops/w1"'));

  const r = normalizeRules({ text: 'off', link: 'required', files: 'off' });
  assert.equal(checkSubmission(r, { text: 'x', link: 'https://a.b' }).error, 'text_off');
  assert.equal(checkSubmission(r, {}).error, 'need_link');
  assert.equal(checkSubmission(r, { link: 'ftp://x' }).error, 'bad_url');
  assert.equal(checkSubmission(r, { link: 'https://a.b' }).ok, true);
  assert.equal(normalizeRules({ text: 'off', link: 'off', files: 'off' }).text, 'required', 'never nothing to send');
  assert.equal(checkSubmission(rulesOf(s.workshops[0]), { text: 'x', files: [{ name: 'a.mp4', type: 'video/mp4' }] }).error, 'file_kind');

  const store = make();
  as(store, 'u2');
  assert.equal(store.dispatch({ type: 'submitVersion', workshopId: 'w1', cohortId: 'c1', text: 'x', link: 'https://a.b' }).error, 'link_off');
  assert.equal(store.dispatch({ type: 'submitVersion', workshopId: 'w2', cohortId: 'c2', text: 'แผน', link: 'https://page.example' }).ok, true);
  assert.equal(store.getState().submissions.find((x) => x.userId === 'u2' && x.workshopId === 'w2').versions.at(-1).link, 'https://page.example');
  const ws = renderWorkshopDetail(st('u2'), 'w2', NOW);
  assert.ok(ws.includes('name="link"') && !ws.includes('type="file"') && ws.includes('สิ่งที่ต้องส่ง'));
});

test('roles: sign-up is user-only; users aged 20+ get the employer menu, hire and chat', async () => {
  const { canEmploy } = await import('../src/selectors.js');
  const { renderSidebar } = await import('../src/ui/views/sidebar.js');
  const s = st('u1');
  assert.equal(canEmploy(s, 'u1', NOW), true, '22 years old');
  assert.equal(canEmploy(s, 'u2', NOW), false, '18 years old');
  assert.ok(renderSidebar(s, 'dashboard', NOW).includes('href="#/search"'));
  assert.ok(!renderSidebar(st('u2'), 'dashboard', NOW).includes('href="#/search"'));
  const store = make();
  as(store, 'u5');
  assert.equal(store.dispatch({ type: 'startChat', userId: 'u1' }).ok, true);
  assert.equal(store.dispatch({ type: 'hire', userId: 'u1', title: 'ออกแบบโลโก้' }).ok, true);
  assert.equal(store.dispatch({ type: 'hire', userId: 'u5', title: 'x' }).error, 'wrong_role', 'not yourself');
  as(store, 'u2');
  // 18–19 (guardian OK) can open a chat with someone who can hire; that person becomes the chat's employer side.
  const opened = store.dispatch({ type: 'startChat', userId: 'u1' });
  assert.equal(opened.ok, true);
  assert.equal(store.getState().chats.find((c) => c.id === opened.chatId).employerId, 'u1');
  assert.equal(store.dispatch({ type: 'startChat', userId: 'u3' }).error, 'not_adult', 'neither side can hire');
  assert.equal(store.dispatch({ type: 'hire', userId: 'u1', title: 'x' }).error, 'not_adult');
  assert.ok(renderProfile(st('u5'), 'u1', NOW).includes('data-action="hire"'));
  assert.ok(!renderProfile(st('u2'), 'u1', NOW).includes('data-action="hire"'));
});

test('sign-in: LINE, Google and email only (no phone login)', async () => {
  const { renderLogin, renderSignup } = await import('../src/ui/views/auth.js');
  for (const page of [renderLogin(st(null), {}), renderSignup(st(null))]) {
    assert.ok(page.includes('data-real="google"') && page.includes('data-real="line"'));
    assert.ok(!page.includes('phone') && !page.includes('SMS'), 'phone sign-in removed');
  }
});

test('age check: 20+ must verify with a valid 13-digit ID before work, chat or hiring', async () => {
  const { renderVerifyAge } = await import('../src/ui/views/identity.js');
  const { canEmploy } = await import('../src/selectors.js');
  const store = make();
  as(store, 'u1');
  store.getState().people.u1.ageVerified = false; // simulate a fresh 20+ account
  const s = store.getState();
  assert.equal(canEmploy(s, 'u1', NOW), false);
  assert.ok(renderVerifyAge(s, NOW).includes('data-action="verifyAge"'));
  assert.ok(renderDashboard(s, {}, NOW).includes('href="#/verify-age"'));
  assert.equal(store.dispatch({ type: 'startChat', userId: 'u5' }).error, 'age_unverified');
  assert.equal(store.dispatch({ type: 'verifyAge', idNumber: '1234567890123' }).error, 'bad_id_number');
  assert.equal(store.dispatch({ type: 'verifyAge', idNumber: '1-1037-02345-67-9' }).ok, true, 'valid checksum');
  const p = store.getState().people.u1;
  assert.equal(p.ageVerified, true);
  assert.equal(p.idLast4, '5679');
  assert.ok(!JSON.stringify(store.getState()).includes('1103702345679'), 'full ID number never stored');
  assert.equal(store.dispatch({ type: 'startChat', userId: 'u5' }).ok, true);
  assert.equal(store.dispatch({ type: 'verifyAge', idNumber: '1103702345679' }).error, 'already_verified');
  as(store, 'u2');
  assert.equal(store.dispatch({ type: 'verifyAge', idNumber: '1103702345679' }).error, 'not_needed_age');
});

test('mock payment: amount on hire, pay only after the work is submitted, held → released on completion, frozen on dispute', async () => {
  const { paymentState, canPay, parseAmount, mockPayPayload } = await import('../src/domain/payment.js');
  const { renderChat } = await import('../src/ui/views/chat.js');
  assert.equal(parseAmount('1,500'), 1500);
  assert.equal(parseAmount('-5'), null);
  assert.equal(parseAmount('1.5'), null);
  const store = make();
  as(store, 'u5');
  assert.equal(store.dispatch({ type: 'hire', userId: 'u1', title: 'โลโก้', amount: 'abc' }).error, 'bad_amount');
  const { jobId } = store.dispatch({ type: 'hire', userId: 'u1', title: 'โลโก้', amount: '1200' });
  const job = () => store.getState().jobs.find((j) => j.id === jobId);
  assert.equal(paymentState(job()), 'unpaid');
  assert.equal(store.dispatch({ type: 'payJob', jobId }).error, 'cannot_pay', 'not before the worker accepts');
  as(store, 'u1');
  store.dispatch({ type: 'jobAction', jobId, action: 'accept', from: 'offered' });
  as(store, 'u5');
  assert.equal(store.dispatch({ type: 'payJob', jobId }).error, 'cannot_pay', 'accepted but not delivered yet');
  const chatId = store.dispatch({ type: 'startChat', userId: 'u1' }).chatId;
  assert.ok(!renderChat(store.getState(), chatId, {}, NOW).includes('data-action="payJob"'));
  assert.ok(renderChat(store.getState(), chatId, {}, NOW).includes('ชำระได้หลังผู้รับงานส่งงานแล้ว'));
  as(store, 'u1');
  store.dispatch({ type: 'jobAction', jobId, action: 'submit', from: 'accepted' });
  assert.equal(store.dispatch({ type: 'payJob', jobId }).error, 'wrong_role');
  as(store, 'u5');
  assert.equal(canPay(job(), 'u5'), true);
  assert.ok(renderChat(store.getState(), chatId, {}, NOW).includes('data-action="payJob"'));
  assert.equal(store.dispatch({ type: 'payJob', jobId }).ok, true);
  assert.equal(paymentState(job()), 'held');
  assert.match(job().payment.ref, /^MOCK-/);
  assert.equal(paymentState({ ...job(), status: 'completed' }), 'released');
  assert.equal(paymentState({ ...job(), status: 'disputed' }), 'frozen');
  assert.equal(paymentState({ amount: 0 }), 'none');
  assert.match(mockPayPayload(job()), /MOCK/);
});

test('PDPA: consent gate page, privacy notice, rights requests handled by the team', async () => {
  const { renderPrivacy, renderConsent } = await import('../src/ui/views/privacy.js');
  const { needsConsent, PDPA_VERSION } = await import('../src/domain/pdpa.js');
  assert.ok(renderPrivacy().includes('PDPA') && renderPrivacy().includes('สิทธิของคุณ'));
  const s = st('u1');
  assert.equal(needsConsent(s.people.u1), false, 'demo personas consented');
  assert.equal(needsConsent({ kind: 'user' }), true);
  assert.equal(needsConsent({ kind: 'admin' }), false);
  assert.ok(renderConsent(s).includes('data-action="acceptPdpa"'));
  const store = make();
  as(store, 'u2');
  store.getState().people.u2.pdpaVersion = null;
  assert.equal(store.dispatch({ type: 'acceptPdpa' }).error, 'consent_required');
  assert.equal(store.dispatch({ type: 'acceptPdpa', agree: 'on' }).ok, true);
  assert.equal(store.getState().people.u2.pdpaVersion, PDPA_VERSION);
  assert.equal(store.dispatch({ type: 'requestData', kind: 'delete', note: 'ลบบัญชี' }).ok, true);
  assert.equal(store.dispatch({ type: 'requestData', kind: 'delete' }).error, 'already_requested');
  assert.ok(renderSettings(store.getState(), NOW).includes('ข้อมูลของฉัน (PDPA)'));
  assert.ok(renderProfile(store.getState(), 'u2', NOW).includes('href="#/settings"'), 'own profile links to settings');
  as(store, 'admin');
  assert.ok(renderAdmin(store.getState(), { tab: 'pdpa' }, NOW).includes('data-action="adminCloseDataRequest"'));
  const id = store.getState().dataRequests[0].id;
  assert.equal(store.dispatch({ type: 'adminCloseDataRequest', id }).ok, true);
});

test('rollout: without the new database (no growth snapshot) the new gates stay off instead of locking people out', async () => {
  const { snapshotToState } = await import('../src/remote.js');
  const { needsConsent } = await import('../src/domain/pdpa.js');
  const { eligibility } = await import('../src/domain/age.js');
  const U = '00000000-0000-0000-0000-0000000000aa';
  const s = snapshotToState({ now: NOW, me: { id: U }, people: [{ id: U, kind: 'user', name: 'ก', age_group: 'adult', guardian_verified: false }] });
  const p = s.people[`sb:${U}`];
  assert.equal(needsConsent(p), false);
  assert.equal(eligibility(p, '2026-11-28').canChat, true);
  const withGrowth = snapshotToState({ now: NOW, me: { id: U }, people: [{ id: U, kind: 'user', name: 'ก', age_group: 'adult' }], growth: { ageVerified: [], myConsent: { version: null } } });
  assert.equal(needsConsent(withGrowth.people[`sb:${U}`]), true);
  assert.equal(eligibility(withGrowth.people[`sb:${U}`], '2026-11-28').canChat, false);
});

test('Gmail notifications: address choice, email content, opt-out from the profile', async () => {
  const { isEmail, emailTarget, recipientUserId, buildEmail, linkFor } = await import('../supabase/functions/_shared/email.js');
  assert.equal(isEmail('name@gmail.com'), true);
  assert.equal(isEmail('bad@'), false);
  assert.equal(isEmail('a b@x.com'), false);
  assert.equal(emailTarget({ loginEmail: 'me@gmail.com' }), 'me@gmail.com');
  assert.equal(emailTarget({ notifyEmail: 'other@gmail.com', loginEmail: 'me@gmail.com' }), 'other@gmail.com');
  assert.equal(emailTarget({ emailNotify: false, loginEmail: 'me@gmail.com' }), null);
  assert.equal(emailTarget({ loginEmail: '' }), null, 'phone/LINE sign-in without an address');
  assert.equal(recipientUserId('guardian:9b2f7c1e-1111-4222-8333-444455556666'), null, 'guardian copies are not emailed');
  assert.equal(recipientUserId('9B2F7C1E-1111-4222-8333-444455556666'), '9b2f7c1e-1111-4222-8333-444455556666');
  const mail = buildEmail({ body: 'มีข้อความใหม่ <script>x</script>', href: '#/chat/c1' }, { name: 'มิว' });
  assert.ok(mail.subject.startsWith('SkillBridge: '));
  assert.ok(!mail.html.includes('<script>'), 'body is escaped');
  assert.ok(mail.html.includes('#/chat/c1') && mail.text.includes('สวัสดีคุณมิว'));
  assert.ok(linkFor('javascript:alert(1)').endsWith('#/notifications'), 'only in-app links');
  assert.ok(!buildEmail({ body: 'a\r\nBcc: x@y.com' }).subject.includes('\n'), 'no header injection');

  const store = make();
  as(store, 'u2');
  assert.ok(renderSettings(store.getState(), NOW).includes('data-action="setEmailNotify"'));
  assert.equal(store.dispatch({ type: 'setEmailNotify', on: 'on', email: 'nope' }).error, 'bad_email');
  assert.equal(store.dispatch({ type: 'setEmailNotify', email: 'u2@gmail.com' }).ok, true);
  assert.equal(store.getState().people.u2.emailNotify, false, 'unchecked box turns email off');
  assert.equal(store.getState().people.u2.notifyEmail, 'u2@gmail.com');
  as(store, 'u1');
  assert.ok(!renderProfile(store.getState(), 'u2', NOW).includes('#/settings'), 'only the owner gets the settings link');
});

test('account settings page: name, identity status, Gmail, PDPA, sign-out; name edits are checked', async () => {
  const { renderSidebar } = await import('../src/ui/views/sidebar.js');
  const store = make();
  as(store, 'u1');
  const page = renderSettings(store.getState(), NOW);
  for (const part of ['data-action="updateName"', 'id="identity"', 'data-action="setEmailNotify"', 'data-action="requestData"', 'data-action="logout"']) assert.ok(page.includes(part), part);
  assert.ok(renderSidebar(store.getState(), 'settings', NOW).includes('href="#/settings"'));
  assert.equal(store.dispatch({ type: 'updateName', name: '   ' }).error, 'bad_name');
  assert.equal(store.dispatch({ type: 'updateName', name: 'มิ้นท์ใหม่' }).ok, true);
  assert.equal(store.getState().people.u1.name, 'มิ้นท์ใหม่');
  as(store, 'u4');
  assert.ok(renderSettings(store.getState(), NOW).includes('#/guardian-invite'), 'guardian pending → invite link');
  as(store, 'admin');
  assert.ok(!renderSettings(store.getState(), NOW).includes('setEmailNotify'));
});

test('reviews: employer and worker get different forms, both can write a comment; credit uses each form', async () => {
  const { REVIEW_FORMS, cleanAnswers, yesFraction, breakdownOf, formRoleFor } = await import('../src/domain/review.js');
  const { renderChat } = await import('../src/ui/views/chat.js');
  const job = { employerId: 'u5', userId: 'u1' };
  assert.equal(formRoleFor(job, 'u5'), 'worker', 'employer reviews the worker');
  assert.equal(formRoleFor(job, 'u1'), 'employer', 'worker reviews the employer');
  const a = cleanAnswers('worker', { quality: 'yes', onTime: true, clearBrief: true, comment: '  งานดี\n\nมาก  ' + 'x'.repeat(600) });
  assert.equal(a.role, 'worker');
  assert.equal(a.clearBrief, undefined, 'keys from the other form are dropped');
  assert.equal(a.communication, false);
  assert.ok(a.comment.startsWith('งานดี มาก') && a.comment.length === 500);
  assert.equal(yesFraction(a), 0.5);
  assert.equal(yesFraction({ rehire: true, onTime: false, asAgreed: true }), 2 / 3, 'old reviews still count');
  const groups = breakdownOf([{ answers: a }, { answers: cleanAnswers('employer', { workAgain: true }) }]);
  assert.deepEqual(groups.map((g) => g.role), ['worker', 'employer']);

  const store = make();
  as(store, 'u5');
  const { jobId } = store.dispatch({ type: 'hire', userId: 'u1', title: 'โปสเตอร์' });
  const chatId = store.dispatch({ type: 'startChat', userId: 'u1' }).chatId;
  as(store, 'u1');
  store.dispatch({ type: 'jobAction', jobId, action: 'accept', from: 'offered' });
  store.dispatch({ type: 'jobAction', jobId, action: 'submit', from: 'accepted' });
  as(store, 'u5');
  store.dispatch({ type: 'jobAction', jobId, action: 'close', from: 'submitted' });
  as(store, 'u1');
  store.dispatch({ type: 'jobAction', jobId, action: 'confirmClose', from: 'closed' });
  assert.equal(store.getState().jobs.find((j) => j.id === jobId).status, 'completed');
  as(store, 'u5');
  const page = renderChat(store.getState(), chatId, {}, NOW);
  assert.ok(page.includes(REVIEW_FORMS.worker.title) && page.includes('name="comment"'));
  assert.equal(store.dispatch({ type: 'review', jobId, answers: { quality: true, onTime: true, communication: true, rehire: true, comment: 'ส่งไว <b>ดี</b>' } }).ok, true);
  const r = store.getState().reviews.at(-1);
  assert.equal(r.answers.role, 'worker');
  assert.ok(renderChat(store.getState(), chatId, {}, NOW).includes('ส่งไว &lt;b&gt;ดี&lt;/b&gt;'), 'comment is escaped');
  as(store, 'u1');
  assert.ok(renderChat(store.getState(), chatId, {}, NOW).includes(REVIEW_FORMS.employer.title));
});

test('profile images: รูปหน้าปก = profile picture everywhere, ปกหลัง = portfolio cover; safe URLs only', async () => {
  const { fitBox, isImageUrl, ownsPath, imagePath, allowedSource } = await import('../src/domain/profile-images.js');
  const { renderProfile: profileView } = await import('../src/ui/views/profile.js');
  const { renderSidebar } = await import('../src/ui/views/sidebar.js');
  assert.deepEqual(fitBox(3000, 3000, 'cover'), { sx: 0, sy: 1000, sw: 3000, sh: 1000, dw: 1500, dh: 500 });
  assert.deepEqual(fitBox(1000, 500, 'avatar'), { sx: 250, sy: 0, sw: 500, sh: 500, dw: 400, dh: 400 });
  assert.equal(isImageUrl('https://x.supabase.co/storage/v1/object/public/profile-images/a/avatar-1.jpg'), true);
  assert.equal(isImageUrl('javascript:alert(1)'), false);
  assert.equal(isImageUrl('https://x.com/a.jpg" onerror="x'), false);
  assert.equal(isImageUrl('data:image/svg+xml;base64,PHN2Zz4='), false, 'no SVG');
  assert.equal(ownsPath('abc', imagePath('abc', 'avatar', 'k1')), true);
  assert.equal(ownsPath('abc', 'abc/background-k1.jpg'), false);
  assert.equal(ownsPath('abc', 'other/cover-k1.jpg'), false);
  assert.equal(allowedSource({ type: 'image/gif', size: 10 }), false);
  assert.equal(allowedSource({ type: 'image/png', size: 10 }), true);

  const store = make();
  as(store, 'u1');
  const page = renderSettings(store.getState(), NOW, { status: 'ready', identities: [{ provider: 'custom:line', email: '' }] });
  assert.ok(page.includes('รูปหน้าปก (รูปโปรไฟล์)') && page.includes('รูปปกหลัง (ปกพอร์ตโฟลิโอ)') && page.includes('type="file"'));
  assert.ok(page.includes('data-real="link-google"'), 'LINE account can link Google');
  const linked = renderSettings(store.getState(), NOW, { status: 'ready', identities: [{ provider: 'custom:line' }, { provider: 'google', email: 'me@gmail.com' }] });
  assert.ok(!linked.includes('data-real="link-google"') && linked.includes('me@gmail.com'));
  assert.ok(!renderSettings(store.getState(), NOW).includes('sign-in-methods'), 'demo accounts: no sign-in panel');

  assert.equal(store.dispatch({ type: 'setProfileImage', kind: 'cover', url: 'javascript:x' }).error, 'bad_image');
  assert.equal(store.dispatch({ type: 'setProfileImage', kind: 'background', url: '' }).error, 'bad_image', 'old kind gone');
  assert.equal(store.dispatch({ type: 'setProfileImage', kind: 'avatar', url: 'https://img.test/a.jpg' }).ok, true);
  assert.equal(store.dispatch({ type: 'setProfileImage', kind: 'cover', url: 'https://img.test/c.jpg' }).ok, true);
  const prof = profileView(store.getState(), 'u1', NOW);
  assert.ok(prof.includes('class="profile-cover" src="https://img.test/c.jpg"'), 'cover banner on the portfolio');
  assert.ok(prof.includes('avatar photo xl') && prof.includes('src="https://img.test/a.jpg"'), 'profile picture in the header');
  assert.ok(renderSidebar(store.getState(), 'dashboard', NOW).includes('src="https://img.test/a.jpg"'), 'profile picture in the sidebar too');
  assert.ok(!prof.includes('profile-backdrop'));
  assert.equal(store.dispatch({ type: 'setProfileImage', kind: 'cover', url: '' }).ok, true);
  assert.ok(!profileView(store.getState(), 'u1', NOW).includes('profile-cover'));
});

test('assessment: interest items and problems can be skipped; at least one problem must be answered', async () => {
  const { renderAssessment } = await import('../src/ui/views/assessment.js');
  const { PART1_ITEMS } = await import('../src/data/skills/part1.js');
  const { mockAssess } = await import('../src/domain/assessment.js');
  const store = make();
  as(store, 'u1');
  const { FIELDS } = await import('../src/data/skills/fields.js');
  assert.equal(store.dispatch({ type: 'draftStart', targetFieldId: FIELDS[0].id }).ok, true);
  const d = () => store.getState().drafts.u1;
  assert.ok(renderAssessment(store.getState(), NOW).includes('data-action="draftSkip"'));
  assert.equal(store.dispatch({ type: 'draftSkip', itemId: 'nope' }).error, 'stale');
  for (const item of PART1_ITEMS) assert.equal(store.dispatch({ type: 'draftSkip', itemId: item.id }).ok, true);
  assert.equal(d().stage, 'part2');
  assert.equal(store.dispatch({ type: 'draftSkip', problemId: d().current }).ok, true);
  assert.equal(store.dispatch({ type: 'draftSkip', problemId: d().current }).ok, true);
  assert.ok(renderAssessment(store.getState(), NOW).includes('ต้องตอบอย่างน้อย 1 โจทย์'));
  assert.equal(store.dispatch({ type: 'draftSkip', problemId: d().current }).error, 'need_answer');
  assert.equal(store.dispatch({ type: 'draftPart2', problemId: d().current, choice: 0, reason: '' }).ok, true);
  assert.equal(d().stage, 'attach');
  const result = mockAssess({ fieldId: d().fieldId, part1: d().part1, part2: d().part2 });
  assert.ok(result.axes.some((a) => a.level === null), 'skipped problems leave axes unmeasured');
  assert.ok(result.axes.some((a) => a.level !== null));
});

test('assessment attach step: skip button drops attached work and goes to the analysis', async () => {
  const { renderAssessment } = await import('../src/ui/views/assessment.js');
  const { FIELDS } = await import('../src/data/skills/fields.js');
  const store = make();
  as(store, 'u1');
  store.dispatch({ type: 'draftStart', targetFieldId: FIELDS[0].id, kind: 'axis', axisId: FIELDS[0].axes[0].id });
  const d = () => store.getState().drafts.u1;
  while (d().current) store.dispatch({ type: 'draftPart2', problemId: d().current, choice: 0 });
  if (d().stage === 'ready') {
    // re-checks skip the attach step; use a full assessment for this test
    store.dispatch({ type: 'draftCancel' });
    store.dispatch({ type: 'draftStart', targetFieldId: FIELDS[0].id });
    const { PART1_ITEMS } = await import('../src/data/skills/part1.js');
    for (const it of PART1_ITEMS) store.dispatch({ type: 'draftSkip', itemId: it.id });
    while (d().current) store.dispatch({ type: 'draftPart2', problemId: d().current, choice: 0 });
  }
  assert.equal(d().stage, 'attach');
  let page = renderAssessment(store.getState(), NOW);
  assert.ok(page.includes('data-action="draftFinish" data-skip="true"') && page.includes('ข้ามขั้นนี้'));
  assert.ok(!page.includes('วิเคราะห์ผล <'), 'nothing attached → only the skip button');
  store.dispatch({ type: 'draftAttach', title: 'เว็บ', url: 'https://ex.com', axes: FIELDS[0].axes[0].id });
  page = renderAssessment(store.getState(), NOW);
  assert.ok(page.includes('data-action="draftFinish">วิเคราะห์ผล'));
  assert.equal(store.dispatch({ type: 'draftFinish', skip: 'true' }).ok, true);
  assert.equal(d().stage, 'ready');
  assert.deepEqual(d().attachments, []);
});

test('skill analysis: level, meaning, gap to aim, next step, strengths and focus', async () => {
  const { analyzeSkills } = await import('../src/domain/skill-analysis.js');
  const { FIELDS } = await import('../src/data/skills/fields.js');
  const field = FIELDS[0];
  const [a0, a1, a2] = field.axes;
  const rec = Object.fromEntries(field.axes.map((a) => [a.id, { level: null, confidence: 'low' }]));
  rec[a0.id] = { level: a0.aim, confidence: 'mid' };
  rec[a1.id] = { level: 0, confidence: 'low' };
  rec[a2.id] = { level: Math.max(0, a2.aim - 1), confidence: 'low' };
  const an = analyzeSkills(rec, field);
  const by = Object.fromEntries(an.axes.map((x) => [x.axisId, x]));
  assert.equal(by[a0.id].status, 'reached');
  assert.equal(by[a0.id].now, a0.descriptors[a0.aim]);
  assert.equal(by[a1.id].gap, a1.aim);
  assert.equal(by[a1.id].next, a1.descriptors[1]);
  assert.equal(by[field.axes[3].id].status, 'unmeasured');
  assert.equal(an.measured, 3);
  assert.equal(an.reached, 1);
  assert.equal(an.strengths[0].axisId, a0.id);
  assert.equal(an.focus[0].axisId, a1.aim >= (a2.aim - rec[a2.id].level) ? a1.id : a2.id);
});

test('portfolio showcase: owner adds and removes work to show; visitors see it; inputs are checked and escaped', async () => {
  const { checkShowcase, MAX_ITEMS } = await import('../src/domain/showcase.js');
  const { renderProfile: profileView } = await import('../src/ui/views/profile.js');
  assert.equal(checkShowcase({ title: '  ' }).error, 'empty');
  assert.equal(checkShowcase({ title: 'x', url: 'javascript:alert(1)' }).error, 'bad_url');
  assert.equal(checkShowcase({ title: 'x' }, MAX_ITEMS).error, 'showcase_full');
  assert.deepEqual(checkShowcase({ title: ' เว็บ  ร้าน ', url: 'https://a.b' }).item, { title: 'เว็บ ร้าน', description: '', url: 'https://a.b' });

  const store = make();
  as(store, 'u1');
  let page = profileView(store.getState(), 'u1', NOW);
  assert.ok(page.includes('ผลงานที่อยากโชว์') && page.includes('data-action="addShowcase"'));
  assert.ok(page.includes('ชุดโปสเตอร์งานวัฒนธรรมคณะ'), 'seeded item');
  const { id } = store.dispatch({ type: 'addShowcase', title: '<b>แอปจดรายจ่าย</b>', description: 'React + Supabase', url: 'https://ex.com/app', imageUrl: 'https://img.test/app.jpg' });
  page = profileView(store.getState(), 'u1', NOW);
  assert.ok(page.includes('&lt;b&gt;แอปจดรายจ่าย&lt;/b&gt;') && page.includes('src="https://img.test/app.jpg"'));
  as(store, 'u5');
  const visitor = profileView(store.getState(), 'u1', NOW);
  assert.ok(visitor.includes('แอปจดรายจ่าย') && !visitor.includes('data-action="addShowcase"') && !visitor.includes('removeShowcase'));
  assert.equal(store.dispatch({ type: 'removeShowcase', id }).error, 'not_found', "can't delete someone else's work");
  as(store, 'u1');
  assert.equal(store.dispatch({ type: 'removeShowcase', id }).ok, true);
  assert.ok(!profileView(store.getState(), 'u1', NOW).includes('แอปจดรายจ่าย'));
});

test('courses: admin adds a picture and a short description; card and course page show them', async () => {
  const { renderAdmin } = await import('../src/ui/views/admin.js');
  const { renderCourses, renderCourseDetail } = await import('../src/ui/views/courses.js');
  const store = make();
  as(store, 'admin');
  const form = renderAdmin(store.getState(), { tab: 'courses' }, NOW);
  assert.ok(form.includes('name="summary"') && form.includes('type="file"') && form.includes('1. ข้อมูลคอร์ส'));
  const c0 = store.getState().courses[0];
  const base = { id: c0.id, fieldId: c0.fieldId, title: c0.title, provider: c0.provider, url: 'https://ex.com', hours: 6, axisId: c0.axes[0].axisId, from: 0, to: 2 };
  assert.equal(store.dispatch({ type: 'adminCourseSave', ...base, summary: 'x'.repeat(501) }).error, 'too_long');
  assert.equal(store.dispatch({ type: 'adminCourseSave', ...base, imageUrl: 'javascript:x' }).error, 'bad_image');
  assert.equal(store.dispatch({ type: 'adminCourseSave', ...base, summary: 'เรียนจัดหน้า <b>โปสเตอร์</b>', imageUrl: 'https://img.test/c.jpg' }).ok, true);
  const s = store.getState();
  const page = renderCourseDetail(s, c0.id, NOW);
  assert.ok(page.includes('class="course-cover-img" src="https://img.test/c.jpg"') && page.includes('&lt;b&gt;โปสเตอร์&lt;/b&gt;'));
  assert.ok(renderCourses(s, { all: '1' }).includes('course-card-img'));
  assert.equal(store.dispatch({ type: 'adminCourseSave', ...base, summary: 'ใหม่' }).ok, true);
  assert.equal(store.getState().courses.find((c) => c.id === c0.id).imageUrl, 'https://img.test/c.jpg', 'saving without a new picture keeps the old one');
});

test('admin AI tab: terminal lines and 24h numbers from ai_runs; no answer text', async () => {
  const { terminalLines, aiStats, runFromRow, clock } = await import('../src/domain/ai-log.js');
  const { renderAdmin } = await import('../src/ui/views/admin.js');
  assert.equal(clock('2026-11-29T05:04:03Z'), '12:04:03', 'Bangkok time');
  const rows = [
    { id: 'r1', user_id: 'u-1', task: 'assess', provider: 'anthropic', model: 'claude-opus-5-5', field_id: 'data', answers: 3, status: 'ok', detail: '',
      steps: [{ at: '2026-11-29T05:00:01Z', msg: 'ส่งให้ anthropic/claude-opus-5-5' }], levels: { 'data.sql': 2 }, input_tokens: 1200, output_tokens: 300,
      started_at: '2026-11-29T05:00:00Z', finished_at: '2026-11-29T05:00:04Z', duration_ms: 4200 },
    { id: 'r2', user_id: 'u-2', task: 'assess', provider: 'anthropic', model: 'claude-opus-5-5', field_id: 'design', answers: 3, status: 'error', detail: 'provider_500 <script>',
      steps: [], started_at: '2026-11-29T05:10:00Z', finished_at: '2026-11-29T05:10:02Z', duration_ms: 2000 },
    { id: 'r3', user_id: 'u-3', status: 'running', provider: 'anthropic', model: '', field_id: 'data', steps: [], started_at: '2026-11-29T05:20:00Z' },
  ].map(runFromRow);
  const lines = terminalLines(rows);
  assert.equal(lines[0].kind, 'start');
  assert.ok(lines.some((l) => l.kind === 'ok' && l.text.includes('4.2s') && l.text.includes('1200+300')));
  assert.equal(lines.at(-1).kind, 'running');
  const st = aiStats(rows, '2026-11-29T06:00:00Z');
  assert.deepEqual([st.total, st.ok, st.error, st.running, st.tokens, st.avgSeconds], [3, 1, 1, 1, 1500, 3.1]);
  const store = make();
  as(store, 'admin');
  const page = renderAdmin(store.getState(), { tab: 'ai' }, NOW, undefined, { status: 'ready', runs: rows, live: true });
  assert.ok(page.includes('class="terminal"') && page.includes('สด') && page.includes('provider_500 &lt;script&gt;'));
  assert.ok(renderAdmin(store.getState(), { tab: 'ai' }, NOW).includes('ยังไม่มีงาน AI'), 'demo: empty terminal with a note');
});

test('every course has a picture: generated cover per field and level, uploaded picture wins', async () => {
  const { courseArt, levelOf } = await import('../src/ui/course-art.js');
  const { renderCourses, renderCourseDetail } = await import('../src/ui/views/courses.js');
  const s = st('u1');
  const list = renderCourses(s, { all: '1' });
  assert.equal((list.match(/class="course-card-img/g) ?? []).length, s.courses.length, 'one picture per course');
  assert.ok(renderCourseDetail(s, s.courses[0].id, NOW).includes('class="course-art"'));
  const a = String(courseArt({ id: 'x', fieldId: 'data', title: 'ขั้นสูง: SQL' }));
  assert.ok(a.startsWith('<svg') && a.includes('#0891b2'));
  assert.equal(levelOf('พื้นฐาน: x'), 1);
  assert.equal(levelOf('ขั้นสูง: x'), 3);
  assert.ok(!String(courseArt({ id: '"><script>', fieldId: 'nope', title: '<b>' }, { label: '<i>' })).includes('<script>'), 'nothing user-supplied is injected');
  const withPic = { ...s, courses: s.courses.map((c, i) => (i === 0 ? { ...c, imageUrl: 'https://img.test/a.jpg' } : c)) };
  assert.ok(renderCourseDetail(withPic, s.courses[0].id, NOW).includes('src="https://img.test/a.jpg"') && !renderCourseDetail(withPic, s.courses[0].id, NOW).includes('course-art'));
});

test('admin edits an existing course: prefilled form, all fields, up to 3 skills kept, picture replace/remove', async () => {
  const { renderAdmin } = await import('../src/ui/views/admin.js');
  const { axesFromForm } = await import('../src/domain/course.js');
  const { fieldById } = await import('../src/data/skills/fields.js');
  const store = make();
  as(store, 'admin');
  const c = store.getState().courses.find((x) => x.axes.length >= 2);
  const list = renderAdmin(store.getState(), { tab: 'courses' }, NOW);
  assert.ok(list.includes(`href="#/admin?tab=courses&amp;edit=${c.id}"`) || list.includes(`edit=${encodeURIComponent(c.id)}`));
  const form = renderAdmin(store.getState(), { tab: 'courses', edit: c.id }, NOW);
  assert.ok(form.includes('แก้ไขคอร์ส') && form.includes(`name="id" value="${c.id}"`) && form.includes(`value="${c.title}"`));
  assert.ok(form.includes(`value="${c.axes[1].axisId}" selected`), 'second skill prefilled');
  const f = fieldById(c.fieldId);
  assert.equal(axesFromForm({ axisId: f.axes[0].id, from: 0, to: 2, axisId2: '', axisId3: f.axes[0].id, from3: 1, to3: 3 }, f).axes.length, 1, 'empty and duplicate rows dropped');
  assert.equal(axesFromForm({ axisId: f.axes[0].id, from: 3, to: 1 }, f).error, 'bad_range');
  const base = { id: c.id, fieldId: c.fieldId, title: 'ชื่อใหม่', provider: c.provider, url: 'https://ex.com/new', hours: 9, mode: 'onsite', location: 'ห้อง A',
    axisId: c.axes[0].axisId, from: 0, to: 2, axisId2: c.axes[1].axisId, from2: 1, to2: 3, summary: 'สรุป', imageUrl: 'https://img.test/x.jpg' };
  assert.equal(store.dispatch({ type: 'adminCourseSave', ...base }).ok, true);
  let saved = store.getState().courses.find((x) => x.id === c.id);
  assert.deepEqual([saved.title, saved.hours, saved.mode, saved.location, saved.axes.length, saved.imageUrl], ['ชื่อใหม่', 9, 'onsite', 'ห้อง A', 2, 'https://img.test/x.jpg']);
  assert.equal(store.getState().courses.length, make().getState().courses.length, 'edited in place, not added');
  assert.ok(renderAdmin(store.getState(), { tab: 'courses', edit: c.id }, NOW).includes('name="removeImage"'));
  store.dispatch({ type: 'adminCourseSave', ...base, imageUrl: '', removeImage: 'on' });
  saved = store.getState().courses.find((x) => x.id === c.id);
  assert.equal(saved.imageUrl, '', 'picture removed → generated cover again');
});

test('landing numbers come from the data: all courses, open workshops, career fields', async () => {
  const { renderHome, landingStats } = await import('../src/ui/views/home.js');
  const s = st(null);
  const n = landingStats(s, NOW);
  assert.equal(n.courses, s.courses.length);
  assert.equal(n.fields, new Set(s.courses.map((c) => c.fieldId)).size);
  assert.ok(n.openWorkshops <= s.workshops.length);
  const closed = { ...s, workshops: s.workshops.map((w) => ({ ...w, cohorts: w.cohorts.map((c) => ({ ...c, deadline: '2020-01-01' })) })) };
  assert.equal(landingStats(closed, NOW).openWorkshops, 0, 'closed rounds are not counted as open');
  const page = renderHome(s, {}, NOW);
  assert.ok(page.includes(`<dt>คอร์สทั้งหมด</dt><dd>${s.courses.length}</dd>`));
  assert.ok(page.includes(`<dt>สายงาน</dt><dd>${n.fields}</dd>`));
});

test('admin edits an existing workshop: prefilled form, all settings, deadline of the current round', async () => {
  const { renderAdmin } = await import('../src/ui/views/admin.js');
  const store = make();
  as(store, 'admin');
  const w = store.getState().workshops[0];
  const list = renderAdmin(store.getState(), { tab: 'workshops' }, NOW);
  assert.ok(list.includes(`edit=${encodeURIComponent(w.id)}`));
  const form = renderAdmin(store.getState(), { tab: 'workshops', edit: w.id }, NOW);
  assert.ok(form.includes('แก้ไขเวิร์กช็อป') && form.includes(`name="id" value="${w.id}"`) && form.includes(`value="${w.title}"`));
  assert.ok(form.includes(`${w.rubric[0].label}|${w.rubric[0].weight}|`), 'rubric prefilled as lines');
  assert.ok(form.includes(`value="${w.axes[0]}" checked`), 'skills as ticked boxes');
  const before = store.getState().workshops.length;
  const res = store.dispatch({ type: 'adminWorkshopSave', id: w.id, title: 'โจทย์ใหม่', track: 'กราฟิก', fieldId: w.fieldId, axes: w.axes, courseId: w.courseId,
    outcomes: 'ข้อ 1\nข้อ 2', rubric: 'ภาพ|70|กริด\nสี|30|โทนสี', deadline: '2027-01-31', timeLimitDays: 10, ruleText: 'required', ruleLink: 'optional', ruleFiles: 'required', kinds: ['image', 'pdf'], prompt: 'แนบไฟล์' });
  assert.equal(res.ok, true);
  const saved = store.getState().workshops.find((x) => x.id === w.id);
  assert.equal(store.getState().workshops.length, before, 'edited in place');
  assert.deepEqual([saved.title, saved.timeLimitDays, saved.learningOutcomes.length, saved.rubric.length], ['โจทย์ใหม่', 10, 2, 2]);
  assert.deepEqual(saved.submitRules.fileKinds, ['image', 'pdf'], 'every ticked file kind kept');
  assert.equal(saved.cohorts.at(-1).deadline, '2027-01-31T16:59:59Z');
  assert.equal(store.dispatch({ type: 'adminWorkshopSave', id: 'nope', title: 'x', track: 'x', fieldId: w.fieldId, courseId: w.courseId, rubric: 'a|100|b', deadline: '2027-01-01' }).error, 'not_found');
});

test('course lesson link is optional: saved as "#", course page says to learn through the workshops', async () => {
  const { renderAdmin } = await import('../src/ui/views/admin.js');
  const { renderCourseDetail } = await import('../src/ui/views/courses.js');
  const store = make();
  as(store, 'admin');
  const c = store.getState().courses[0];
  assert.ok(!/id="c-url"[^>]*required/.test(renderAdmin(store.getState(), { tab: 'courses', edit: c.id }, NOW)), 'link field not required');
  const base = { id: c.id, fieldId: c.fieldId, title: c.title, provider: c.provider, hours: 6, axisId: c.axes[0].axisId, from: 0, to: 2 };
  assert.equal(store.dispatch({ type: 'adminCourseSave', ...base, url: '' }).ok, true);
  assert.equal(store.getState().courses.find((x) => x.id === c.id).url, '#');
  assert.equal(store.dispatch({ type: 'adminCourseSave', ...base, url: 'not a link' }).error, 'bad_url');
  assert.ok(renderCourseDetail(store.getState(), c.id, NOW).includes('ไม่มีลิงก์บทเรียน'));
});

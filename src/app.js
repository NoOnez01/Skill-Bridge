// Browser entry: hash router, sign-in gate, account menu, banner, one delegated listener → store.dispatch.

import { createStore } from './store.js';
import { parseRoute } from './ui/router.js';
import { html } from './ui/html.js';
import { createClickGuard } from './ui/click-guard.js';
import { ERROR_TEXT, SUCCESS_TEXT } from './ui/format.js';
import { me, unreadCount, eligibilityOf, canEmploy } from './selectors.js';
import { renderHome } from './ui/views/home.js';
import { renderLogin, renderSignup, renderOnboarding } from './ui/views/auth.js';
import * as real from './auth/supabase-auth.js';
import { authReturnError, authErrorText } from './auth/callback.js';
import * as remote from './remote.js';
import { onboardingRow, displayNameFrom } from './auth/profile.js';
import { localDate } from './domain/age.js';
import { renderGuardianInvite, renderGuardianForm } from './ui/views/guardian.js';
import { guardianFormCheck, inviteUrl, CONSENT_VERSION } from './auth/guardian.js';
import { renderDashboard, renderSearch } from './ui/views/dashboard.js';
import { renderWorkshopList, renderWorkshopDetail } from './ui/views/workshops.js';
import { renderProfile } from './ui/views/profile.js';
import { renderChat, renderChatList, renderNotifications } from './ui/views/chat.js';
import { renderAssessment } from './ui/views/assessment.js';
import { renderSkills } from './ui/views/skills.js';
import { renderSidebar } from './ui/views/sidebar.js';
import { renderAdmin } from './ui/views/admin.js';
import { createAssessor } from './domain/assessor.js';
import { renderCourses, renderCourseDetail } from './ui/views/courses.js';
import { renderVerifyAge } from './ui/views/identity.js';
import { renderPrivacy, renderConsent } from './ui/views/privacy.js';
import { renderProfileSettings } from './ui/views/profile-settings.js';
import { renderSettings } from './ui/views/settings.js';
import { needsConsent, PDPA_VERSION } from './domain/pdpa.js';
import { isEmail } from '../supabase/functions/_shared/email.js';
import { renderVerify } from './ui/views/verify.js';
import { presetSpec } from './domain/avatar.js';
import { passwordProblem } from './domain/password.js';
import { checkPicked, contentTypeFor, safeFileName } from './domain/media.js';
import { certifiedVersion, isCode } from './domain/certificate.js';
import { mascot } from './domain/gamify.js';
import { fieldById } from './data/skills/fields.js';
import { runFromRow } from './domain/ai-log.js';
import { rulesOf, checkSubmission, COURSE_IMAGE, MAX_SUMMARY, axesFromForm } from './domain/course.js';
import { ALL_KEYS as REVIEW_KEYS } from './domain/review.js';
import { fitBox, isImageKind, allowedSource, imagePath } from './domain/profile-images.js';
import { checkShowcase, showcaseOf, IMAGE_SPEC as SHOWCASE_IMAGE } from './domain/showcase.js';
import { SUPABASE_URL, SUPABASE_ANON_KEY, LINE_PROVIDER, ASSESSOR_MODE, ASSESSOR_FUNCTION } from './config.js';

// Anti-clickjacking: GitHub Pages cannot send X-Frame-Options / CSP frame-ancestors, so refuse to run inside a frame.
if ((() => { try { return window.top !== window.self; } catch { return true; } })()) {
  document.body.textContent = 'SkillBridge ต้องเปิดในหน้าต่างของตัวเอง';
  throw new Error('SkillBridge refuses to run inside a frame');
}

const storage = (() => {
  try { return window.localStorage; } catch { return { getItem: () => null, setItem() {}, removeItem() {} }; }
})();
const store = createStore({ storage, initial: remote.emptyState, persist: false });
const $ = (s) => document.querySelector(s);

// name → [view(state, params, query, now), needsSignIn]
const ROUTES = {
  home: [(s, _p, q, now) => renderHome(s, q, now), false],
  login: [(s, _p, q, now) => renderLogin(s, q, now), false],
  signup: [(s, _p, q) => renderSignup(s, q), false],
  'profile-settings': [renderProfileSettings, true],
  settings: [(s, _p, _q, now) => renderSettings(s, now, linkedState), true],
  'verify-age': [(s, _p, _q, now) => renderVerifyAge(s, now), true],
  privacy: [renderPrivacy, false],
  consent: [(s) => renderConsent(s), true],
  dashboard: [(s, _p, q, now) => renderDashboard(s, q, now), true],
  search: [(s, _p, q, now) => renderSearch(s, q, now), true],
  workshops: [(s, [id], _q, now) => (id ? renderWorkshopDetail(s, id, now) : renderCourses(s, {})), true],
  courses: [(s, [id], q, now) => (id ? renderCourseDetail(s, id, now) : renderCourses(s, q)), false],
  profile: [(s, [id], q, now) => renderProfile(s, id ?? s.session, now, q.field ?? null), true],
  chats: [(s, _p, q) => renderChatList(s, q), true],
  chat: [(s, [id], q, now) => renderChat(s, id, q, now), true],
  notifications: [(s) => renderNotifications(s), true],
  'guardian-invite': [(s) => renderGuardianInvite(s, inviteState), true],
  guardian: [(s) => renderGuardianForm(s, guardianState), false],
  assessment: [(s, _p, _q, now) => renderAssessment(s, now), true],
  skills: [(s, [fieldId], _q, now) => renderSkills(s, fieldId ?? null, now), true],
  admin: [(s, _p, q, now) => renderAdmin(s, q, now, realAdminState, aiState), true],
  verify: [(s) => renderVerify(s, verifyState), false],
  onboarding: [(s) => renderOnboarding(s, { name: displayNameFrom(pendingUser), email: pendingUser?.email ?? '' }), false],
};

// ---------- Real accounts (Supabase Auth: LINE or email) ----------
let pendingUser = null; // signed in with Supabase but has no profile row yet
let inviteState = { status: 'loading' };   // the child's guardian link
let guardianState = { status: 'loading' }; // the guardian's form, keyed by token
let verifyState = { status: 'loading', code: null }; // public certificate check, keyed by code
let linkedState = { status: 'off', identities: [] }; // sign-in methods on the real account (settings page)

const LINK_KEY = 'sb-linking'; // provider being linked, kept across the round trip to LINE/Google

// Back from LINE/Google/an email link. A reported error is taken out of the address before the Supabase client
// starts: it would otherwise sign the user out when linking (not signing in) was cancelled or refused.
function handleAuthReturn() {
  const linking = sessionStorage.getItem(LINK_KEY);
  sessionStorage.removeItem(LINK_KEY);
  const failed = authReturnError(location.search, location.hash);
  if (failed) {
    history.replaceState(null, '', `${location.pathname}${linking ? '#/settings' : '#/login'}`);
    const cancelled = linking && failed.code === 'access_denied';
    return { linking, message: cancelled ? 'ยกเลิกการเชื่อมบัญชีแล้ว ลองใหม่ได้ทุกเมื่อ' : authErrorText(failed) };
  }
  if (!linking || !new URLSearchParams(location.search).has('code')) return { linking: null, message: '' };
  history.replaceState(null, '', `${location.pathname}${location.search}#/settings`);
  return { linking, message: '' };
}

async function loadIdentities() {
  const session = store.getState().session;
  if (!isRemoteSession()) { linkedState = { status: 'off', identities: [] }; return; }
  const request = { status: 'loading', identities: [], session };
  linkedState = request;
  let methods;
  try {
    methods = await real.signInMethods();
  } catch { /* Show a retry button instead of treating the account as unlinked. */ }
  if (linkedState !== request || session !== store.getState().session) return;
  linkedState = methods ? { status: 'ready', session, ...methods } : { status: 'error', session, identities: [] };
  if (parseRoute(location.hash).path[0] !== 'settings') return;
  render();
  if (methods && authReturn.linking && !authReturn.message) {
    const provider = authReturn.linking;
    authReturn.linking = null;
    const connected = methods.identities.some((i) => i.provider === provider);
    const label = provider === 'google' ? 'Google' : 'LINE';
    banner(connected ? `เชื่อม ${label} แล้ว ใช้เข้าสู่บัญชีนี้ได้เลย` : `ยังไม่ได้เชื่อม ${label} กรุณาลองใหม่`, !connected);
  }
}

// Resize to JPEG in the browser (drops EXIF/GPS). Cover: centre-crop 1500×500. Back cover: long side ≤ 1920.
async function resizeImage(file, kind) {
  const bitmap = await createImageBitmap(file);
  const box = fitBox(bitmap.width, bitmap.height, kind);
  const canvas = document.createElement('canvas');
  canvas.width = box.dw;
  canvas.height = box.dh;
  canvas.getContext('2d').drawImage(bitmap, box.sx, box.sy, box.sw, box.sh, 0, 0, box.dw, box.dh);
  bitmap.close?.();
  return new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('encode'))), 'image/jpeg', 0.85));
}
const appBase = () => `${location.origin}${location.pathname}`;

// Certificate lookup: the public RPC when Supabase is set up, otherwise the local (demo/test) data.
function localCertificate(code) {
  const st = store.getState();
  const cert = (st.certificates ?? []).find((c) => c.code === code);
  if (!cert) return null;
  const sub = st.submissions.find((x) => x.id === cert.submissionId);
  return { ...cert, work: certifiedVersion(sub)?.version ?? null };
}

async function loadVerify(code) {
  verifyState = { status: 'loading', code, base: appBase() };
  let cert = null;
  if (isCode(code)) {
    try { cert = real.isConfigured() ? await remote.verifyCertificate(code) : null; } catch { cert = null; }
    cert ??= localCertificate(code);
  }
  verifyState = cert ? { status: 'ready', code, cert, base: appBase() } : { status: 'invalid', code, base: appBase() };
  render();
}
const errText = (e) => ERROR_TEXT[e?.message] ?? realError(e);

async function makeInvite() {
  inviteState = { status: 'loading' };
  location.hash = '#/guardian-invite';
  render();
  try {
    const inv = await real.createGuardianInvite();
    inviteState = { status: 'ready', url: inviteUrl(`${location.origin}${location.pathname}`, inv.token), expiresAt: inv.expires_at };
  } catch (e) {
    inviteState = { status: 'error', error: errText(e) };
  }
  render();
}

async function loadGuardianForm(token) {
  guardianState = { status: 'loading', token };
  try {
    const info = token ? await real.guardianInviteInfo(token) : null;
    guardianState = info ? { status: 'ready', token, info } : { status: 'invalid', token };
  } catch {
    guardianState = { status: 'invalid', token };
  }
  render();
}

async function signGuardian(form) {
  const fields = Object.fromEntries(new FormData(form));
  const check = guardianFormCheck(fields, localDate(new Date().toISOString()));
  if (!check.ok) { banner(ERROR_TEXT[check.error], true); return; }
  try {
    await real.acceptGuardianInvite(form.dataset.token, fields, CONSENT_VERSION);
    guardianState = { status: 'done', token: form.dataset.token };
    render();
  } catch (e) { banner(errText(e), true); }
}
const REAL_ERRORS = {
  'Invalid login credentials': 'อีเมลหรือรหัสผ่านไม่ถูกต้อง',
  'Email not confirmed': 'ยืนยันอีเมลก่อน โดยกดลิงก์ที่เราส่งไปให้',
  'User already registered': 'อีเมลนี้มีบัญชีแล้ว (เช่น เคยเข้าด้วย LINE หรือ Google) ให้เข้าสู่ระบบด้วยวิธีเดิม แล้วตั้งรหัสผ่านในหน้าตั้งค่าบัญชี',
  'New password should be different from the old password.': 'รหัสผ่านใหม่ต้องไม่ซ้ำกับรหัสเดิม',
  'Password is known to be weak and easy to guess, please choose a different one.': 'รหัสผ่านนี้เคยหลุดหรือเดาง่าย ลองตั้งรหัสอื่น',
};
const realError = (e) => REAL_ERRORS[e?.message] ?? `เชื่อมต่อระบบไม่สำเร็จ: ${e?.message ?? e}`;

let realtimeStop = null;
let realtimeUserId = null;
let reloadTimer = null;
function ensureRealtime(userId) {
  if (realtimeUserId === userId) return;
  stopRealtime();
  realtimeUserId = userId;
  real.subscribeRealtime(() => {
    clearTimeout(reloadTimer);
    reloadTimer = setTimeout(() => { syncRealSession({ navigate: false }); }, 250);
  }).then((stop) => {
    if (realtimeUserId === userId) realtimeStop = stop;
    else stop?.();
  }).catch(() => {});
}

function stopRealtime() {
  clearTimeout(reloadTimer);
  realtimeUserId = null;
  const stop = realtimeStop;
  realtimeStop = null;
  try { stop?.(); } catch { /* ignore */ }
}

async function syncRealSession({ navigate = true } = {}) {
  if (!real.isConfigured()) return;
  try {
    const user = await real.currentUser();
    if (!user) {
      pendingUser = null;
      stopRealtime();
      const landing = await remote.loadPublicLanding().catch(() => null);
      if (landing) store.hydrate(remote.landingToState(landing, store.getState()));
      else if (store.getState().session) store.hydrate(remote.emptyState());
      return;
    }
    const snapshot = await remote.loadSnapshot();
    if (!snapshot?.me) {
      pendingUser = user;
      stopRealtime();
      if (parseRoute(location.hash).path[0] !== 'onboarding') location.hash = '#/onboarding'; else render();
      return;
    }
    pendingUser = null;
    store.hydrate(remote.snapshotToState(snapshot, store.getState()));
    ensureRealtime(user.id);
    if (navigate) {
      const at = parseRoute(location.hash).path[0];
      if (!at || ['login', 'signup', 'onboarding', 'home'].includes(at)) location.hash = returnTo(location.hash);
    }
  } catch (e) {
    banner(realError(e), true);
  }
}

async function realSignOut() {
  pendingUser = null;
  stopRealtime();
  try { await real.signOut(); } catch { /* already signed out */ }
}

const home = () => (store.getState().session ? '#/dashboard' : '#/home');

function renderAccount(state) {
  const p = me(state);
  if (!p) {
    $('#account').innerHTML = String(html`<a class="public-courses" href="#/courses?all=1">คอร์สทั้งหมด</a>
      <a class="public-login" href="#/login">เข้าสู่ระบบ</a>
      <a class="btn primary hdr-cta" href="#/signup">สมัครสมาชิก</a>`);
    return;
  }
  // Signed in: navigation lives in the sidebar; the top bar only keeps a menu button for small screens.
  const unread = unreadCount(state, p.id);
  $('#account').innerHTML = String(html`<button class="btn dark nav-toggle" type="button" data-local="toggle-nav" aria-label="เปิดเมนู">☰ เมนู${unread ? html` <span class="count">${unread}</span>` : ''}</button>`);
}

const SIDEBAR_W = 264;
const sidebarDocked = () => document.body.classList.contains('has-sidebar') && window.matchMedia('(min-width: 1024px)').matches;

function syncLayoutVars() {
  const root = document.documentElement;
  root.style.setProperty('--vw', `${root.clientWidth - (sidebarDocked() ? SIDEBAR_W : 0)}px`);
  root.style.setProperty('--hh', `${$('#topbar').offsetHeight}px`);
}

let lastRoute = '';
function render() {
  const state = store.getState();
  const { path, query } = parseRoute(location.hash);
  const name = path[0] ?? '';
  const route = Object.hasOwn(ROUTES, name) ? ROUTES[name] : null;
  if (!route) { location.replace(home()); return; }
  if (route[1] && !state.session) { location.replace(`#/login?return=${encodeURIComponent(location.hash)}`); return; }
  if ((name === 'login' || name === 'signup') && state.session) { location.replace(returnTo(location.hash)); return; }
  if (name === 'dashboard' && me(state)?.kind === 'admin') { location.replace('#/admin'); return; }
  if (name === 'onboarding' && !pendingUser) { location.replace(home()); return; }
  // PDPA: signed-in people accept the current privacy notice before using the app.
  if (state.session && needsConsent(me(state)) && !['consent', 'privacy', 'verify'].includes(name)) { location.replace('#/consent'); return; }
  if (name === 'guardian' && guardianState.token !== query.t) { guardianState = { status: 'loading', token: query.t }; loadGuardianForm(query.t); }
  if (name === 'guardian-invite' && !state.session?.startsWith('sb:')) { location.replace(home()); return; }
  if (name === 'settings' && (lastRoute !== location.hash || linkedState.session !== state.session)) loadIdentities();
  if (name === 'verify' && verifyState.code !== (path[1] ?? '').toUpperCase()) {
    verifyState = { status: 'loading', code: (path[1] ?? '').toUpperCase() };
    loadVerify(verifyState.code);
  }
  renderAccount(state);
  document.body.classList.toggle('has-sidebar', Boolean(state.session));
  const now = store.now();
  $('#sidebar').innerHTML = renderSidebar(state, name, now, query);
  // Realtime refreshes re-render the page: keep what the person was typing (and the focus) on the same route.
  const kept = location.hash === lastRoute ? keepFields() : null;
  $('#app').innerHTML = String(route[0](state, path.slice(1), query, now));
  if (kept) restoreFields(kept);
  if (name === 'chat' && !query.report) $('.messages')?.lastElementChild?.scrollIntoView({ block: 'nearest' });
  if (name === 'admin' && query.tab === 'ai') { const term = $('.terminal pre'); if (term) term.scrollTop = term.scrollHeight; }
  document.title = 'SkillBridge';
  syncLayoutVars();
  if (location.hash !== lastRoute) {
    lastRoute = location.hash;
    if (query.track && name === 'home') $('#courses')?.scrollIntoView();
    else window.scrollTo(0, 0);
  }
  if (name === 'notifications' && unreadCount(state, state.session)) queueMicrotask(() => markNotificationsRead());
  if (name === 'dashboard' && me(state)?.kind === 'user') queueMicrotask(() => browserNudge(state));
  if (name === 'assessment') maybeFinishAssessment();
  if (name === 'admin' && query.tab === 'real') loadRealAdmin();
  const onAiTab = name === 'admin' && query.tab === 'ai';
  if (onAiTab && lastRoute !== location.hash) { aiState = { ...aiState, status: aiState.runs.length ? aiState.status : 'loading' }; watchAiRuns(true).then(loadAiRuns); }
  if (!onAiTab && aiUnsub) watchAiRuns(false);
  // Spec §7 KPI: count once per visit when an employer opens a user's profile.
  const viewer = me(state);
  const viewKey = `${state.session}:${location.hash}`;
  if (name === 'profile' && viewer && canEmploy(state, viewer.id, now) && path[1] !== viewer.id && path[1] && state.people[path[1]]?.kind === 'user' && lastViewKey !== viewKey) {
    lastViewKey = viewKey;
    queueMicrotask(() => {
      if (isRemoteSession()) remote.trackView(path[1]).catch(() => {});
      else store.dispatch({ type: 'trackView', userId: path[1] });
    });
  }
}
let lastViewKey = '';

const KEEP = 'input[id]:not([type=password]):not([type=file]):not([type=checkbox]):not([type=radio]):not([type=hidden]), textarea[id]';
function keepFields() {
  const active = document.activeElement;
  return {
    values: [...document.querySelectorAll(`#app ${KEEP}`)].map((el) => [el.id, el.value]).filter(([, v]) => v),
    focus: active?.closest?.('#app') && active.id ? { id: active.id, start: active.selectionStart, end: active.selectionEnd } : null,
  };
}
function restoreFields({ values, focus }) {
  for (const [id, v] of values) { const el = document.getElementById(id); if (el && !el.value) el.value = v; }
  if (focus) {
    const el = document.getElementById(focus.id);
    if (el) { el.focus(); try { el.setSelectionRange(focus.start, focus.end); } catch { /* not a text field */ } }
  }
}

// Smart nudge as a browser notification: at most once a day, only if the user allowed it and the mascot has
// something to say (deadline close or the user has been away). LINE push needs the Messaging API (later phase).
function browserNudge(state) {
  try {
    if (!('Notification' in window) || Notification.permission !== 'granted') return;
    const m = mascot(state, state.session, store.now());
    if (m.mood !== 'worried' && m.mood !== 'miss') return;
    const key = `skillbridge-nudge:${state.session}`;
    const today = new Date().toISOString().slice(0, 10);
    if (storage.getItem(key) === today) return;
    storage.setItem(key, today);
    new Notification('SkillBridge · ปุยฟ้า', { body: m.text });
  } catch { /* notifications blocked: the dashboard card still shows the nudge */ }
}

// ---------- Admin: real Supabase accounts (only for real accounts flagged is_admin) ----------
let realAdminState = { status: 'need-real-admin' };

// Admin "AI ทำงาน" tab: the ai_runs log, refreshed live through Realtime while the tab is open.
let aiState = { status: 'off', runs: [], live: false };
let aiUnsub = null;
let aiReloadTimer = null;
async function loadAiRuns() {
  const p = me(store.getState());
  if (!(p?.real && p.admin && real.isConfigured())) { aiState = { status: 'demo', runs: [], live: false }; return; }
  try {
    const rows = await real.adminAiRuns();
    aiState = { status: 'ready', runs: rows.map(runFromRow), live: Boolean(aiUnsub), at: new Date().toISOString() };
  } catch (e) {
    aiState = { status: 'error', runs: [], error: errText(e), live: false };
  }
  if (location.hash.startsWith('#/admin') && location.hash.includes('tab=ai')) render();
}
async function watchAiRuns(on) {
  if (on && !aiUnsub && real.isConfigured()) {
    aiUnsub = await real.subscribeAiRuns(() => { clearTimeout(aiReloadTimer); aiReloadTimer = setTimeout(loadAiRuns, 300); }).catch(() => null);
  } else if (!on && aiUnsub) {
    aiUnsub(); aiUnsub = null;
  }
}
let realAdminLoading = false;
async function loadRealAdmin(force = false) {
  const p = me(store.getState());
  if (!(p?.real && p.admin && real.isConfigured())) { realAdminState = { status: 'need-real-admin' }; return; }
  if (realAdminLoading || (!force && realAdminState.status === 'ready')) return;
  realAdminLoading = true;
  realAdminState = { status: 'loading' };
  try {
    realAdminState = { status: 'ready', profiles: await real.adminListProfiles() };
  } catch (e) {
    realAdminState = { status: 'error', error: errText(e) };
  } finally {
    realAdminLoading = false;
  }
  render();
}

const isRemoteSession = () => real.isConfigured() && Boolean(store.getState().session?.startsWith('sb:'));

let readingNotes = false;
async function markNotificationsRead() {
  if (!isRemoteSession()) { store.dispatch({ type: 'readNotifications' }); return; }
  if (readingNotes) return;
  readingNotes = true;
  try {
    await remote.readNotifications();
    await syncRealSession({ navigate: false });
  } catch { /* ignore */ } finally {
    readingNotes = false;
  }
}

// ---------- Skill assessment: once all problems are answered, run the assessor (mock or real) once ----------
// Real accounts send their own access token; demo accounts have none, so 'auto' grades them with the mock.
const assessor = createAssessor({
  mode: ASSESSOR_MODE, baseUrl: SUPABASE_URL, anonKey: SUPABASE_ANON_KEY, functionName: ASSESSOR_FUNCTION,
  getToken: async () => (isRemoteSession() ? real.accessToken() : ''),
});
let assessing = false;
async function maybeFinishAssessment() {
  const d = store.getState().drafts?.[store.getState().session];
  if (!d || d.stage !== 'ready' || d.current !== null || assessing) return;
  assessing = true;
  try {
    const result = await assessor.assess({ fieldId: d.fieldId, part1: d.part1, part2: d.part2, attachments: d.attachments ?? [] });
    if (isRemoteSession()) {
      await remote.saveAssessment({
        fieldId: d.fieldId, kind: d.kind, axisId: d.axisId ?? null, result, attachments: d.attachments ?? [],
      });
      store.dispatch({ type: 'draftCancel' });
      await syncRealSession({ navigate: false });
      location.hash = `#/skills/${d.fieldId}`;
      return;
    }
    const saved = store.dispatch({ type: 'saveAssessment', result });
    if (!saved.ok) { banner(ERROR_TEXT[saved.error] ?? saved.error, true); return; }
    location.hash = `#/skills/${d.fieldId}`;
  } catch (e) {
    banner(e?.message && ERROR_TEXT[e.message] ? ERROR_TEXT[e.message] : 'วิเคราะห์ไม่สำเร็จ ลองกด "ลองวิเคราะห์อีกครั้ง"', true);
  } finally {
    assessing = false;
  }
}

function banner(text, isError) {
  const el = $('#banner');
  el.className = `banner ${isError ? 'error' : ''}`;
  el.innerHTML = String(html`<p>${text}</p><button class="banner-x" type="button" data-local="dismiss" aria-label="ปิดข้อความ">×</button>`);
  el.hidden = false;
  clearTimeout(banner.t);
  banner.t = setTimeout(() => { el.hidden = true; }, isError ? 7000 : 3500);
}

function payloadFrom(el, form) {
  const { action, step, then, ...data } = el.dataset;
  const payload = { type: action, ...data };
  if (step) payload.action = step; // data-action carries the type, so the job step travels as data-step
  if (form) {
    const fd = new FormData(form);
    for (const [k, v] of fd) if (k !== 'messageIndexes' && !(typeof File !== 'undefined' && v instanceof File)) payload[k] = v;
    payload.messageIndexes = fd.getAll('messageIndexes').map(Number);
    if (fd.has('axes')) payload.axes = fd.getAll('axes');
    if (fd.has('kinds')) payload.kinds = fd.getAll('kinds');
    if (action === 'review') {
      payload.answers = Object.fromEntries(REVIEW_KEYS.filter((k) => fd.has(k)).map((k) => [k, fd.get(k) === 'yes']));
      payload.answers.comment = String(fd.get('comment') ?? '');
    }
  }
  return { payload, then };
}

// `from` is the hash before the action: sign-in re-renders (and redirects) synchronously.
const returnTo = (from) => {
  const r = parseRoute(from).query.return;
  return r && r.startsWith('#/') ? r : '#/dashboard';
};
const AFTER = {
  login: (_r, then, _p, from) => { location.hash = then || (parseRoute(from).path[0] === 'login' ? returnTo(from) : '#/dashboard'); },
  loginEmail: (_r, _then, _p, from) => { location.hash = returnTo(from); },
  signup: () => { location.hash = '#/dashboard'; },
  logout: () => { realSignOut(); location.hash = '#/home'; },
  startChat: (r) => { location.hash = `#/chat/${r.chatId}`; },
  hire: (r, _then, payload) => {
    if (r.chatId) { location.hash = `#/chat/${r.chatId}`; return; }
    const chat = store.dispatch({ type: 'startChat', userId: payload.userId });
    if (chat.ok) location.hash = `#/chat/${chat.chatId}`;
  },
  report: (_r, _then, payload) => { if (payload.chatId) location.hash = `#/chat/${payload.chatId}`; },
  draftStart: () => { location.hash = '#/assessment'; },
  draftCancel: () => { location.hash = '#/assessment'; },
  issueCertificate: (r) => { if (r.code) location.hash = `#/verify/${r.code}`; },
  adminCourseSave: () => { if (location.hash.includes('edit=')) location.hash = '#/admin?tab=courses'; },
  adminWorkshopSave: () => { if (location.hash.includes('edit=')) location.hash = '#/admin?tab=workshops'; },
  acceptPdpa: () => { location.hash = returnTo(location.hash) === '#/dashboard' ? '#/dashboard' : returnTo(location.hash); },
};

// Uploads picked files to Storage (own folder), then returns their metadata for submit_version.
async function uploadPicked(form) {
  const input = form?.querySelector('input[type=file]');
  const picked = [...(input?.files ?? [])];
  if (!picked.length) return { ok: true, files: [] };
  const check = checkPicked(picked);
  if (!check.ok) return check;
  const folder = remote.toDbId(store.getState().session);
  const files = [];
  for (const f of picked) {
    const path = `${folder}/${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}-${safeFileName(f.name)}`;
    try { files.push(await real.uploadPortfolioFile(folder, f, path, contentTypeFor(f))); } catch { return { ok: false, error: 'upload_failed' }; }
  }
  return { ok: true, files };
}

const REMOTE_HANDLERS = {
  submitVersion: async ({ workshopId, cohortId, text = '', link = '' }, state, _now, form) => {
    const w = state.workshops.find((x) => x.id === workshopId);
    const up = await uploadPicked(form);
    if (!up.ok) return up;
    const okRules = checkSubmission(rulesOf(w), { text, link, files: up.files });
    if (!okRules.ok) return okRules;
    await remote.submitVersion(workshopId, cohortId, text, up.files, link);
    return { ok: true };
  },
  startWorkshop: async ({ workshopId, cohortId }) => {
    await remote.startWorkshop(workshopId, cohortId);
    return { ok: true };
  },
  // Picking a character replaces the uploaded profile photo (same rule as the local store).
  chooseAvatar: async ({ preset = '' }, state) => {
    const spec = preset ? presetSpec(preset) : null;
    if (preset && !spec) return { ok: false, error: 'bad_image' };
    await remote.setAvatar(spec);
    if (spec && state.people[state.session]?.avatarUrl) await remote.setProfileImage('avatar', null);
    return { ok: true };
  },
  issueCertificate: async ({ submissionId }) => {
    const code = await remote.issueCertificate(submissionId);
    return { ok: true, code };
  },
  adminRevokeCertificate: ({ code }) => remote.adminRevokeCertificate(code),
  payJob: async ({ jobId }) => {
    await remote.payJob(jobId);
    return { ok: true };
  },
  acceptPdpa: async ({ agree }) => {
    if (!agree) return { ok: false, error: 'consent_required' };
    await remote.acceptPdpa(PDPA_VERSION);
    return { ok: true };
  },
  addShowcase: async ({ title, description = '', url = '' }, state, _now, form) => {
    const check = checkShowcase({ title, description, url }, showcaseOf(state, state.session).length);
    if (!check.ok) return check;
    const file = form?.querySelector?.('input[type=file]')?.files?.[0];
    let imagePath = null;
    if (file) {
      if (!allowedSource(file)) return { ok: false, error: 'bad_image' };
      let blob;
      try { blob = await resizeImage(file, SHOWCASE_IMAGE); } catch { return { ok: false, error: 'bad_image' }; }
      imagePath = `${remote.toDbId(state.session)}/showcase-${Date.now().toString(36)}.jpg`;
      try { await remote.uploadShowcaseImage(imagePath, blob); } catch { return { ok: false, error: 'upload_failed' }; }
    }
    await remote.addShowcase({ ...check.item, imagePath });
    return { ok: true };
  },
  removeShowcase: async ({ id }) => {
    await remote.removeShowcase(id);
    return { ok: true };
  },
  setProfileImage: async ({ kind, url }, state, _now, form) => {
    if (!isImageKind(kind)) return { ok: false, error: 'bad_image' };
    const file = form?.querySelector?.('input[type=file]')?.files?.[0];
    if (!file) {
      if (url === '' || url === undefined) { await remote.setProfileImage(kind, null); return { ok: true }; }
      return { ok: false, error: 'bad_image' };
    }
    if (!allowedSource(file)) return { ok: false, error: 'bad_image' };
    let blob;
    try { blob = await resizeImage(file, kind); } catch { return { ok: false, error: 'bad_image' }; }
    const path = imagePath(remote.toDbId(state.session), kind, Date.now().toString(36));
    try { await remote.uploadProfileImage(path, blob); } catch { return { ok: false, error: 'upload_failed' }; }
    await remote.setProfileImage(kind, path);
    return { ok: true };
  },
  updateName: async ({ name }) => {
    const clean = String(name ?? '').trim();
    if (!clean || clean.length > 120) return { ok: false, error: 'bad_name' };
    await remote.updateName(clean);
    return { ok: true };
  },
  setEmailNotify: async ({ on, email }) => {
    if (String(email ?? '').trim() && !isEmail(email)) return { ok: false, error: 'bad_email' };
    await remote.setEmailNotify(on === 'on' || on === true, email);
    return { ok: true };
  },
  requestData: async ({ kind, note }) => {
    await remote.requestData(kind, note);
    return { ok: true };
  },
  adminCloseDataRequest: async ({ id }) => {
    await remote.adminCloseDataRequest(id);
    return { ok: true };
  },
  requestGrade: ({ submissionId }, state, now) => remote.requestGrade(submissionId, state, now),
  setTargetField: async ({ fieldId }) => {
    await remote.setTargetField(fieldId);
    return { ok: true };
  },
  setHideGraph: async ({ hide }) => {
    await remote.setHideGraph(hide === true || hide === 'true');
    return { ok: true };
  },
  startChat: async ({ userId }) => {
    const chatId = await remote.startChat(userId);
    return { ok: true, chatId };
  },
  sendMessage: async ({ chatId, text }) => {
    await remote.sendMessage(chatId, text);
    return { ok: true };
  },
  block: async ({ otherId }) => {
    await remote.blockUser(otherId);
    return { ok: true };
  },
  report: async ({ targetId, chatId, messageIndexes = [] }, state) => {
    const chat = chatId ? state.chats.find((c) => c.id === chatId) : null;
    const messageIds = chat ? [].concat(messageIndexes).map((i) => chat.messages[Number(i)]?.id).filter(Boolean) : [];
    await remote.reportUser({ targetId, chatId: chatId || null, messageIds });
    return { ok: true };
  },
  hire: async ({ userId, title, amount }) => {
    const { jobId, chatId } = await remote.hire(userId, title, amount);
    return { ok: true, jobId, chatId };
  },
  jobAction: async ({ jobId, action, from }) => {
    await remote.jobAction(jobId, action, from ?? null);
    return { ok: true };
  },
  review: async ({ jobId, answers }) => {
    await remote.addReview(jobId, answers ?? {});
    return { ok: true };
  },
  disputeReview: async ({ reviewId }) => {
    await remote.disputeReview(reviewId);
    return { ok: true };
  },
  adminApproveEmployer: ({ employerId }, state) => remote.adminApproveEmployer(employerId, state),
  adminSetGuardian: ({ userId, value }) => remote.adminSetGuardian(userId, value),
  adminCourseSave: async (payload, state, _now, form) => {
    if (String(payload.summary ?? '').trim().length > MAX_SUMMARY) return { ok: false, error: 'too_long' };
    const ax = axesFromForm(payload, fieldById(payload.fieldId));
    if (!ax.ok) return ax;
    payload = { ...payload, axes: ax.axes, axisId: ax.axes[0].axisId, from: ax.axes[0].from, to: ax.axes[0].to };
    const file = form?.querySelector?.('input[type=file]')?.files?.[0];
    if (file && !allowedSource(file)) return { ok: false, error: 'bad_image' };
    const saved = await remote.adminCourseSave(payload);
    let imagePath = null;
    if (file) {
      let blob;
      try { blob = await resizeImage(file, COURSE_IMAGE); } catch { return { ok: false, error: 'bad_image' }; }
      imagePath = `${remote.toDbId(state.session)}/course-${Date.now().toString(36)}.jpg`;
      try { await remote.uploadShowcaseImage(imagePath, blob); } catch { return { ok: false, error: 'upload_failed' }; }
    }
    const removeImage = payload.removeImage === 'on' || payload.removeImage === true;
    if (saved.id) await remote.adminCourseMedia(saved.id, String(payload.summary ?? '').trim(), imagePath ?? (removeImage ? '' : null));
    return { ok: true };
  },
  adminCourseDelete: ({ id }) => remote.adminCourseDelete(id),
  adminWorkshopSave: async (payload, state, _now, form) => {
    const file = form?.querySelector?.('input[type=file]')?.files?.[0];
    if (file && !allowedSource(file)) return { ok: false, error: 'bad_image' };
    const saved = await remote.adminWorkshopSave(payload);
    if (!saved.ok || !saved.workshopId) return saved;
    let imagePath = null;
    if (file) {
      let blob;
      try { blob = await resizeImage(file, COURSE_IMAGE); } catch { return { ok: false, error: 'bad_image' }; }
      imagePath = `${remote.toDbId(state.session)}/workshop-${Date.now().toString(36)}.jpg`;
      try { await remote.uploadShowcaseImage(imagePath, blob); } catch { return { ok: false, error: 'upload_failed' }; }
    }
    const removeImage = payload.removeImage === 'on' || payload.removeImage === true;
    if (imagePath || removeImage) await remote.adminWorkshopMedia(saved.workshopId, imagePath ?? '');
    return saved;
  },
  adminWorkshopClose: ({ id }) => remote.adminWorkshopClose(id),
  adminProblemReview: ({ problemId, reviewed }) => remote.adminProblemReview(problemId, reviewed),
  adminResolveJob: ({ jobId, outcome }) => remote.adminResolveJob(jobId, outcome),
  adminResolveReview: ({ reviewId, outcome }) => remote.adminResolveReview(reviewId, outcome),
  adminAudit: (payload) => remote.adminAudit(payload),
};

let inFlight = false;
async function run({ payload, then }, form) {
  const from = location.hash;
  if (isRemoteSession() && Object.hasOwn(REMOTE_HANDLERS, payload.type)) {
    if (inFlight) return false;
    inFlight = true;
    try {
      const result = await REMOTE_HANDLERS[payload.type](payload, store.getState(), store.now(), form);
      if (!result.ok) {
        banner(ERROR_TEXT[result.error] ?? `ทำรายการไม่สำเร็จ (${result.error})`, true);
        return false;
      }
      form?.reset(); // before the refresh, so keepFields() doesn't bring a sent message back
      await syncRealSession({ navigate: false });
      if (SUCCESS_TEXT[payload.type]) banner(SUCCESS_TEXT[payload.type], false);
      AFTER[payload.type]?.(result, then, payload, from);
      return true;
    } catch (e) {
      banner(errText(e), true);
      return false;
    } finally {
      inFlight = false;
    }
  }
  const result = store.dispatch(payload);
  if (!result.ok) { banner(ERROR_TEXT[result.error] ?? `ทำรายการไม่สำเร็จ (${result.error})`, true); return false; }
  if (SUCCESS_TEXT[payload.type]) banner(SUCCESS_TEXT[payload.type], false);
  form?.reset();
  AFTER[payload.type]?.(result, then, payload, from);
  return true;
}

// Re-render is synchronous, so a double-click's second click would land on the next step's button.
const guard = createClickGuard(500);

document.addEventListener('click', async (e) => {
  const realBtn = e.target.closest('button[data-real]');
  if (realBtn) {
    if (realBtn.dataset.real === 'line') {
      if (!real.isConfigured()) { banner('ยังไม่ได้ตั้งค่า Supabase', true); return; }
      const { error } = await real.signInWithLine().catch((err) => ({ error: err }));
      if (error) banner(realError(error), true);
    } else if (realBtn.dataset.real === 'google') {
      if (!real.isConfigured()) { banner('ยังไม่ได้ตั้งค่า Supabase', true); return; }
      const { error } = await real.signInWithGoogle().catch((err) => ({ error: err }));
      if (error) banner(realError(error), true);
    } else if (realBtn.dataset.real === 'link-google' || realBtn.dataset.real === 'link-line') {
      const viaLine = realBtn.dataset.real === 'link-line';
      if (!isRemoteSession() || linkedState.status !== 'ready') return;
      realBtn.disabled = true;
      const label = realBtn.textContent;
      if (viaLine) realBtn.textContent = 'กำลังเปิด LINE…';
      try {
        sessionStorage.setItem(LINK_KEY, viaLine ? LINE_PROVIDER : 'google');
        const { data, error } = await (viaLine ? real.linkLine() : real.linkGoogle());
        if (error || !data?.url) throw error ?? new Error('missing_provider_url');
      } catch (error) {
        realBtn.disabled = false;
        if (viaLine) realBtn.textContent = label;
        try { sessionStorage.removeItem(LINK_KEY); } catch { /* Browser storage is unavailable. */ }
        const message = /manual linking/i.test(error.message ?? '') ? ERROR_TEXT.linking_off
          : authErrorText({ code: error.code, description: error.message });
        banner(message, true);
      }
    } else if (realBtn.dataset.real === 'guardian-invite') {
      makeInvite();
    } else if (realBtn.dataset.real === 'admin-set') {
      try {
        await real.adminSetProfile(realBtn.dataset.id, realBtn.dataset.field, realBtn.dataset.value);
        banner('บันทึกแล้ว', false);
        loadRealAdmin(true);
        syncRealSession();
      } catch (err) { banner(errText(err), true); }
    } else if (realBtn.dataset.real === 'assess-retry') {
      maybeFinishAssessment();
    } else if (realBtn.dataset.real === 'copy-invite') {
      try { await navigator.clipboard.writeText(realBtn.dataset.url); banner('คัดลอกลิงก์แล้ว', false); } catch { banner('คัดลอกไม่ได้ กดค้างที่ลิงก์เพื่อคัดลอกเอง', true); }
    } else if (realBtn.dataset.real === 'signout') {
      await realSignOut();
      location.hash = '#/home';
      render();
    }
    return;
  }
  const local = e.target.closest('[data-local]');
  if (local?.dataset.local === 'retry-identities') {
    local.disabled = true;
    local.textContent = 'กำลังตรวจสอบ…';
    await loadIdentities();
    return;
  }
  if (local?.dataset.local === 'dismiss') { $('#banner').hidden = true; return; }
  if (local?.dataset.local === 'focus-email') { e.preventDefault(); $('#add-email')?.focus(); return; }
  if (local?.dataset.local === 'ai-refresh') { loadAiRuns(); return; }
  if (local?.dataset.local === 'toggle-nav') { document.body.classList.toggle('nav-open'); return; }
  if (local?.dataset.local === 'close-nav') { document.body.classList.remove('nav-open'); return; }
  if (local?.dataset.local === 'print') { window.print(); return; }
  if (local?.dataset.local === 'enable-notify') {
    if (!('Notification' in window)) { banner('เบราว์เซอร์นี้ไม่รองรับการแจ้งเตือน', true); return; }
    Notification.requestPermission().then((r) => banner(r === 'granted' ? 'เปิดแจ้งเตือนแล้ว ปุยฟ้าจะเตือนเมื่อใกล้หมดเวลา' : 'ยังไม่ได้อนุญาตการแจ้งเตือน', r !== 'granted'));
    return;
  }
  if (e.target.closest('.sidebar a')) document.body.classList.remove('nav-open');
  const go = e.target.closest('[data-go]');
  if (go) { location.hash = go.dataset.go; return; }
  const el = e.target.closest('button[data-action]');
  if (!el || el.closest('form[data-action]')) return;
  if (!guard.allow()) return;
  if (await run(payloadFrom(el))) guard.acted();
});

document.addEventListener('submit', async (e) => {
  const nav = e.target.closest('form[data-nav]');
  if (nav) { e.preventDefault(); location.hash = `#/${nav.dataset.nav}?${new URLSearchParams(new FormData(nav))}`; return; }
  const realForm = e.target.closest('form[data-real]');
  if (realForm) {
    e.preventDefault();
    const kind = realForm.dataset.real;
    if (kind === 'iapp') { await checkIapp(realForm); return; }
    const fields = Object.fromEntries(new FormData(realForm));
    if (kind === 'guardian-sign') { await signGuardian(realForm); return; }
    if (kind === 'onboard') { await finishOnboarding(realForm); return; }
    if (!real.isConfigured()) { banner('ยังไม่ได้ตั้งค่า Supabase', true); return; }
    if (kind === 'login-email') { await realPasswordLogin(realForm, fields); return; }
    if (kind === 'signup-email') { await realSignup(realForm, fields); return; }
    if (kind === 'set-password') { await realSetPassword(realForm, fields); return; }
    if (kind === 'add-email-password') { await realAddEmailPassword(realForm, fields); return; }
    if (kind === 'update-bio') { await saveBio(fields); return; }
    return;
  }
  const form = e.target.closest('form[data-action]');
  if (!form) return;
  e.preventDefault();
  run(payloadFrom(form, form), form);
});

const verificationErrors = {
  image: 'ใช้ภาพ JPG หรือ PNG ขนาดไม่เกินภาพละ 5 MB',
  card: 'อ่านบัตรไม่ครบ ลองถ่ายบัตรใหม่ในที่สว่างโดยไม่ให้มีแสงสะท้อน',
  expired: 'กรุณาใช้บัตรที่ยังไม่หมดอายุ',
  dob: 'วันเกิดไม่ตรงกับบัญชี ตรวจภาพหรือขอแก้ไขที่หน้าความเป็นส่วนตัว',
  liveness: 'ตรวจบุคคลจริงไม่ผ่าน กรุณาถ่ายเซลฟีใหม่ในที่สว่าง',
  face: 'เปรียบเทียบใบหน้าไม่ผ่าน กรุณาถ่ายหน้าตรงให้ชัดเจน',
  limit: 'ตรวจครบ 3 ครั้งแล้ว ลองอีกครั้งหลังครบ 24 ชั่วโมงนับจากครั้งแรก',
  review: 'ยืนยันบัตรนี้ไม่ได้ กรุณาติดต่อทีมงาน',
  signed_out: 'กรุณาเข้าสู่ระบบใหม่',
  ineligible: 'กรุณาตรวจสอบสถานะบัญชีและอายุก่อนยืนยัน',
  consent: 'โปรดยืนยันความยินยอมก่อนส่งภาพ',
  unavailable: 'ระบบตรวจสอบยังไม่พร้อม กรุณาลองใหม่ภายหลัง',
};

async function checkIapp(form) {
  if (inFlight || !isRemoteSession()) return banner('กรุณารอหรือเข้าสู่ระบบใหม่', true);
  const body = new FormData(form);
  const status = form.querySelector('[role=status]');
  const button = form.querySelector('button');
  for (const file of [body.get('card'), body.get('selfie')]) {
    if (!file?.size || file.size > 5 * 1024 * 1024 || !['image/jpeg', 'image/png'].includes(file.type)) {
      status.textContent = verificationErrors.image;
      return;
    }
  }
  const session = store.getState().session;
  inFlight = true;
  button.disabled = true;
  status.textContent = 'กำลังตรวจสอบ กรุณารอสักครู่…';
  try {
    const result = await real.verifyWithIapp(body);
    if (store.getState().session !== session) return;
    if (!result.verified) {
      const msg = Object.hasOwn(verificationErrors, result.error) ? verificationErrors[result.error] : verificationErrors.unavailable;
      if (form.isConnected) status.textContent = msg;
      else banner(msg, true);
      return;
    }
    form.reset();
    status.textContent = 'ผ่านการตรวจสอบแล้ว';
    await syncRealSession({ navigate: false });
    if (parseRoute(location.hash).path[0] === 'verify-age' && me(store.getState())?.ageVerified) location.hash = '#/dashboard';
  } catch { status.textContent = verificationErrors.unavailable; }
  finally { button.disabled = false; inFlight = false; }
}

async function saveBio({ bio }) {
  try {
    await remote.updateBio(bio);
    await syncRealSession();
    banner('บันทึกแนะนำตัวแล้ว', false);
  } catch (e) {
    banner(errText(e), true);
  }
}

// Passwords are read straight from the field and handed to Supabase only; they never reach the store.
async function realPasswordLogin(form, { email }) {
  const password = form.querySelector('input[type=password]')?.value ?? '';
  if (!password) { banner('กรอกรหัสผ่าน', true); return; }
  const { error } = await real.signInWithPassword(String(email).trim(), password);
  if (error) { banner(realError(error), true); return; }
  await syncRealSession();
}

// Settings: add a password to a LINE/Google account (or change it), so email + password sign-in reaches the same account.
async function realSetPassword(form, fields) {
  const problem = passwordProblem(fields.password, fields.confirm);
  if (problem) { banner(ERROR_TEXT[problem], true); return; }
  const { error } = await real.setPassword(fields.password).catch((e) => ({ error: e }));
  if (error) {
    banner(/reauthenticat/i.test(error.message ?? '') ? 'Supabase ขอให้ยืนยันตัวตนก่อนเปลี่ยนรหัสผ่าน ออกจากระบบแล้วเข้าใหม่ แล้วลองอีกครั้ง' : realError(error), true);
    return;
  }
  form.reset();
  banner(`ตั้งรหัสผ่านแล้ว ต่อไปเข้าสู่ระบบด้วยอีเมล ${linkedState.email || ''} และรหัสผ่านนี้ได้ (บัญชีเดิม ข้อมูลเดิม)`, false);
  loadIdentities();
}

async function realAddEmailPassword(form, fields) {
  const email = String(fields.email ?? '').trim();
  if (!isEmail(email)) { banner(ERROR_TEXT.bad_email ?? 'อีเมลไม่ถูกต้อง', true); return; }
  const problem = passwordProblem(fields.password, fields.confirm);
  if (problem) { banner(ERROR_TEXT[problem], true); return; }
  const { error } = await real.addEmailPassword(email, fields.password).catch((e) => ({ error: e }));
  if (error) {
    const taken = error.code === 'email_exists' || /already been registered|already registered/i.test(error.message ?? '');
    banner(taken ? 'อีเมลนี้ใช้กับอีกบัญชีหนึ่งแล้ว ใช้อีเมลอื่น หรือติดต่อทีมงานให้ช่วยรวมบัญชี' : realError(error), true);
    return;
  }
  form.reset();
  banner(`ตั้งรหัสผ่านแล้ว และส่งลิงก์ยืนยันไปที่ ${email} กดลิงก์ในอีเมลก่อน แล้วจึงเข้าสู่ระบบด้วยอีเมลและรหัสผ่านได้`, false);
  loadIdentities();
}

async function realSignup(form, fields) {
  const password = form.querySelector('input[type=password]')?.value ?? '';
  if (password.length < 6) { banner('รหัสผ่านต้องยาวอย่างน้อย 6 ตัวอักษร', true); return; }
  const check = onboardingRow({ id: 'check' }, fields, localDate(new Date().toISOString()));
  if (!check.ok) { banner(ERROR_TEXT[check.error] ?? check.error, true); return; }
  const { data, error } = await real.signUpWithPassword(String(fields.email).trim(), password, String(fields.name).trim());
  if (error) { banner(realError(error), true); return; }
  if (!data.session) { banner('ส่งลิงก์ยืนยันไปที่อีเมลแล้ว กดลิงก์แล้วกลับมาเข้าสู่ระบบ', false); location.hash = '#/login'; return; }
  try {
    await real.createProfile(onboardingRow(data.user, fields, localDate(new Date().toISOString())).row);
  } catch (e2) { banner(realError(e2), true); }
  await syncRealSession();
}

async function finishOnboarding(form) {
  if (!pendingUser) return;
  const r = onboardingRow(pendingUser, Object.fromEntries(new FormData(form)), localDate(new Date().toISOString()));
  if (!r.ok) { banner(ERROR_TEXT[r.error] ?? r.error, true); return; }
  try {
    await real.createProfile(r.row);
  } catch (e) { banner(realError(e), true); return; }
  await syncRealSession();
  const p = me(store.getState());
  if (p?.kind === 'user' && !p.guardianVerified && eligibilityOf(store.getState(), p.id, store.now()).needsGuardian) makeInvite();
}

store.subscribe(render);
window.addEventListener('hashchange', render);
// Back from the provider via browser history may restore a disabled link button.
window.addEventListener('pageshow', (e) => {
  if (e.persisted && parseRoute(location.hash).path[0] === 'settings') {
    sessionStorage.removeItem(LINK_KEY);
    loadIdentities();
  }
});
window.addEventListener('resize', syncLayoutVars);
const authReturn = real.isConfigured() ? handleAuthReturn() : { linking: null, message: '' };
render();
if (authReturn.message) banner(authReturn.message, true);
if (real.isConfigured()) {
  syncRealSession().then(() => {
    if (authReturn.message) banner(authReturn.message, true);
  });
  real.onAuthChange((event) => { if (event === 'SIGNED_IN' || event === 'SIGNED_OUT') syncRealSession(); }).catch(() => {});
}

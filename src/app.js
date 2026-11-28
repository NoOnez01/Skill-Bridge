// Browser entry: hash router, sign-in gate, account menu, banner, one delegated listener → store.dispatch.

import { createStore, STORAGE_KEY } from './store.js';
import { parseRoute } from './ui/router.js';
import { html } from './ui/html.js';
import { createClickGuard } from './ui/click-guard.js';
import { avatar, fmtDateTime, ERROR_TEXT, SUCCESS_TEXT } from './ui/format.js';
import { me, unreadCount, eligibilityOf } from './selectors.js';
import { renderHome } from './ui/views/home.js';
import { renderLogin, renderSignup, renderOnboarding } from './ui/views/auth.js';
import * as real from './auth/supabase-auth.js';
import { personFromProfile, onboardingRow, displayNameFrom } from './auth/profile.js';
import { localDate } from './domain/age.js';
import { renderGuardianInvite, renderGuardianForm } from './ui/views/guardian.js';
import { guardianFormCheck, inviteUrl, CONSENT_VERSION } from './auth/guardian.js';
import { renderDashboard } from './ui/views/dashboard.js';
import { renderWorkshopList, renderWorkshopDetail } from './ui/views/workshops.js';
import { renderProfile } from './ui/views/profile.js';
import { renderChat, renderChatList, renderNotifications } from './ui/views/chat.js';
import { renderAssessment } from './ui/views/assessment.js';
import { renderSkills } from './ui/views/skills.js';
import { renderSidebar } from './ui/views/sidebar.js';
import { renderAdmin } from './ui/views/admin.js';
import { createAssessor } from './domain/assessor.js';
import { SUPABASE_URL, SUPABASE_ANON_KEY, ASSESSOR_MODE, ASSESSOR_FUNCTION } from './config.js';

const storage = (() => {
  try { return window.localStorage; } catch { return { getItem: () => null, setItem() {}, removeItem() {} }; }
})();
const store = createStore({ storage });
const $ = (s) => document.querySelector(s);

// name → [view(state, params, query, now), needsSignIn]
const ROUTES = {
  home: [(s, _p, q, now) => renderHome(s, q, now), false],
  login: [(s, _p, q, now) => renderLogin(s, q, now), false],
  signup: [(s, _p, q) => renderSignup(s, q), false],
  dashboard: [(s, _p, q, now) => renderDashboard(s, q, now), true],
  search: [(s, _p, q, now) => renderDashboard(s, q, now), true],
  workshops: [(s, [id], _q, now) => (id ? renderWorkshopDetail(s, id, now) : renderWorkshopList(s, now)), true],
  profile: [(s, [id], q, now) => renderProfile(s, id ?? s.session, now, q.field ?? null), true],
  chats: [(s) => renderChatList(s), true],
  chat: [(s, [id], q, now) => renderChat(s, id, q, now), true],
  notifications: [(s) => renderNotifications(s), true],
  'guardian-invite': [(s) => renderGuardianInvite(s, inviteState), true],
  guardian: [(s) => renderGuardianForm(s, guardianState), false],
  assessment: [(s, _p, _q, now) => renderAssessment(s, now), true],
  skills: [(s, [fieldId], _q, now) => renderSkills(s, fieldId ?? null, now), true],
  admin: [(s, _p, q, now) => renderAdmin(s, q, now, realAdminState), true],
  onboarding: [(s) => renderOnboarding(s, { name: displayNameFrom(pendingUser), email: pendingUser?.email ?? '' }), false],
};

// ---------- Real accounts (Supabase Auth: LINE or email) ----------
let pendingUser = null; // signed in with Supabase but has no profile row yet
let inviteState = { status: 'loading' };   // the child's guardian link
let guardianState = { status: 'loading' }; // the guardian's form, keyed by token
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
const isDemoEmail = (email) => /@demo.test$/i.test(String(email).trim());
const REAL_ERRORS = {
  'Invalid login credentials': 'อีเมลหรือรหัสผ่านไม่ถูกต้อง',
  'Email not confirmed': 'ยืนยันอีเมลก่อน โดยกดลิงก์ที่เราส่งไปให้',
  'User already registered': 'อีเมลนี้มีบัญชีแล้ว ลองเข้าสู่ระบบแทน',
};
const realError = (e) => REAL_ERRORS[e?.message] ?? `เชื่อมต่อระบบเข้าสู่ระบบไม่สำเร็จ: ${e?.message ?? e}`;

async function syncRealSession() {
  if (!real.isConfigured()) return;
  try {
    const user = await real.currentUser();
    if (!user) {
      pendingUser = null;
      if (store.getState().session?.startsWith('sb:')) store.dispatch({ type: 'logout' });
      return;
    }
    const profile = await real.loadProfile(user.id);
    if (!profile) {
      pendingUser = user;
      if (parseRoute(location.hash).path[0] !== 'onboarding') location.hash = '#/onboarding'; else render();
      return;
    }
    pendingUser = null;
    store.dispatch({ type: 'externalLogin', person: personFromProfile(user, profile) });
    const at = parseRoute(location.hash).path[0];
    if (!at || ['login', 'signup', 'onboarding', 'home'].includes(at)) location.hash = '#/dashboard';
  } catch (e) {
    banner(realError(e), true);
  }
}

async function realSignOut() {
  pendingUser = null;
  try { await real.signOut(); } catch { /* already signed out */ }
}

const home = () => (store.getState().session ? '#/dashboard' : '#/home');

function renderAccount(state) {
  const p = me(state);
  if (!p) {
    $('#account').innerHTML = String(html`<a class="btn primary hdr-cta" href="#/login">เข้าสู่ระบบ</a>`);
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
  if ((name === 'login' || name === 'signup') && state.session) { location.replace('#/dashboard'); return; }
  if (name === 'dashboard' && me(state)?.kind === 'admin') { location.replace('#/admin'); return; }
  if (name === 'onboarding' && !pendingUser) { location.replace(home()); return; }
  if (name === 'guardian' && guardianState.token !== query.t) { guardianState = { status: 'loading', token: query.t }; loadGuardianForm(query.t); }
  if (name === 'guardian-invite' && !state.session?.startsWith('sb:')) { location.replace(home()); return; }
  renderAccount(state);
  document.body.classList.toggle('has-sidebar', Boolean(state.session));
  $('#sidebar').innerHTML = renderSidebar(state, name);
  const now = store.now();
  $('#app').innerHTML = String(route[0](state, path.slice(1), query, now));
  $('#clock').textContent = `เวลาในต้นแบบ ${fmtDateTime(now)}`;
  document.title = `SkillBridge ต้นแบบ`;
  syncLayoutVars();
  if (location.hash !== lastRoute) {
    lastRoute = location.hash;
    if (name === 'search') $('#search')?.scrollIntoView();
    else if (query.track && name === 'home') $('#courses')?.scrollIntoView();
    else window.scrollTo(0, 0);
  }
  if (name === 'notifications' && unreadCount(state, state.session)) queueMicrotask(() => store.dispatch({ type: 'readNotifications' }));
  if (name === 'assessment') maybeFinishAssessment();
  if (name === 'admin' && query.tab === 'real') loadRealAdmin();
  // Spec §7 KPI: count once per visit when an employer opens a user's profile.
  const viewer = me(state);
  const viewKey = `${state.session}:${location.hash}`;
  if (name === 'profile' && viewer?.kind === 'employer' && path[1] && state.people[path[1]]?.kind === 'user' && lastViewKey !== viewKey) {
    lastViewKey = viewKey;
    queueMicrotask(() => store.dispatch({ type: 'trackView', userId: path[1] }));
  }
}
let lastViewKey = '';

// ---------- Admin: real Supabase accounts (only for real accounts flagged is_admin) ----------
let realAdminState = { status: 'need-real-admin' };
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

// ---------- Skill assessment: once all problems are answered, run the assessor (mock or real) once ----------
const assessor = createAssessor({ mode: ASSESSOR_MODE, baseUrl: SUPABASE_URL, anonKey: SUPABASE_ANON_KEY, functionName: ASSESSOR_FUNCTION });
let assessing = false;
async function maybeFinishAssessment() {
  const d = store.getState().drafts?.[store.getState().session];
  if (!d || d.stage !== 'ready' || d.current !== null || assessing) return;
  assessing = true;
  try {
    const result = await assessor.assess({ fieldId: d.fieldId, part1: d.part1, part2: d.part2, attachments: d.attachments ?? [] });
    const saved = store.dispatch({ type: 'saveAssessment', result });
    if (!saved.ok) { banner(ERROR_TEXT[saved.error] ?? saved.error, true); return; }
    location.hash = `#/skills/${d.fieldId}`;
  } catch {
    banner('วิเคราะห์ไม่สำเร็จ ลองกด "ลองวิเคราะห์อีกครั้ง"', true);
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
    for (const [k, v] of fd) if (k !== 'messageIndexes') payload[k] = v;
    payload.messageIndexes = fd.getAll('messageIndexes').map(Number);
    if (fd.has('axes')) payload.axes = fd.getAll('axes');
    if (action === 'review') payload.answers = Object.fromEntries(['rehire', 'onTime', 'asAgreed'].map((k) => [k, fd.get(k) === 'yes']));
  }
  return { payload, then };
}

// `from` is the hash before the action: sign-in re-renders (and redirects) synchronously.
const returnTo = (from) => parseRoute(from).query.return || '#/dashboard';
const AFTER = {
  login: (_r, then, _p, from) => { location.hash = then || (parseRoute(from).path[0] === 'login' ? returnTo(from) : '#/dashboard'); },
  loginEmail: (_r, _then, _p, from) => { location.hash = returnTo(from); },
  signup: () => { location.hash = '#/dashboard'; },
  logout: () => { realSignOut(); location.hash = '#/home'; },
  startChat: (r) => { location.hash = `#/chat/${r.chatId}`; },
  hire: (_r, _then, payload) => {
    const chat = store.dispatch({ type: 'startChat', userId: payload.userId });
    if (chat.ok) location.hash = `#/chat/${chat.chatId}`;
  },
  report: (_r, _then, payload) => { if (payload.chatId) location.hash = `#/chat/${payload.chatId}`; },
  draftStart: () => { location.hash = '#/assessment'; },
  draftCancel: () => { location.hash = '#/assessment'; },
};

function run({ payload, then }, form) {
  const from = location.hash;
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
    } else if (realBtn.dataset.real === 'guardian-invite') {
      makeInvite();
    } else if (realBtn.dataset.real === 'admin-set') {
      try {
        await real.adminSetProfile(realBtn.dataset.id, realBtn.dataset.field, realBtn.dataset.value);
        banner('บันทึกแล้ว', false);
        loadRealAdmin(true);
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
  if (local?.dataset.local === 'dismiss') { $('#banner').hidden = true; return; }
  if (local?.dataset.local === 'toggle-nav') { document.body.classList.toggle('nav-open'); return; }
  if (local?.dataset.local === 'close-nav') { document.body.classList.remove('nav-open'); return; }
  if (e.target.closest('.sidebar a')) document.body.classList.remove('nav-open');
  const go = e.target.closest('[data-go]');
  if (go) { location.hash = go.dataset.go; return; }
  const el = e.target.closest('button[data-action]');
  if (!el || el.closest('form[data-action]')) return;
  if (el.dataset.action === 'reset') {
    try { storage.removeItem(STORAGE_KEY); } catch { /* ignore */ }
    location.hash = '#/home';
    location.reload();
    return;
  }
  if (!guard.allow()) return;
  if (run(payloadFrom(el))) guard.acted();
});

document.addEventListener('submit', (e) => {
  const nav = e.target.closest('form[data-nav]');
  if (nav) { e.preventDefault(); location.hash = `#/${nav.dataset.nav}?${new URLSearchParams(new FormData(nav))}`; return; }
  const sign = e.target.closest('form[data-real="guardian-sign"]');
  if (sign) { e.preventDefault(); signGuardian(sign); return; }
  const onboard = e.target.closest('form[data-real="onboard"]');
  if (onboard) { e.preventDefault(); finishOnboarding(onboard); return; }
  const form = e.target.closest('form[data-action]');
  if (!form) return;
  e.preventDefault();
  const fields = Object.fromEntries(new FormData(form));
  // Real accounts go to Supabase; @demo.test emails stay with the mock personas.
  if (real.isConfigured() && form.dataset.action === 'loginEmail' && !isDemoEmail(fields.email)) { realPasswordLogin(form, fields); return; }
  if (real.isConfigured() && form.dataset.action === 'signup' && !isDemoEmail(fields.email)) { realSignup(form, fields); return; }
  run(payloadFrom(form, form), form);
});

// Passwords are read straight from the field and handed to Supabase only; they never reach the store.
async function realPasswordLogin(form, { email }) {
  const password = form.querySelector('input[type=password]')?.value ?? '';
  if (!password) { banner('กรอกรหัสผ่าน', true); return; }
  const { error } = await real.signInWithPassword(String(email).trim(), password);
  if (error) { banner(realError(error), true); return; }
  await syncRealSession();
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

document.addEventListener('change', (e) => {
  if (e.target.id === 'switch') {
    store.dispatch({ type: 'login', personId: e.target.value });
    location.hash = '#/dashboard';
  }
});

store.subscribe(render);
window.addEventListener('hashchange', render);
window.addEventListener('resize', syncLayoutVars);
render();
if (real.isConfigured()) {
  syncRealSession();
  real.onAuthChange((event) => { if (event === 'SIGNED_IN' || event === 'SIGNED_OUT') syncRealSession(); }).catch(() => {});
}

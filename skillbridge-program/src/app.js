// Browser entry: hash router, sign-in gate, account menu, banner, one delegated listener → store.dispatch.

import { createStore } from './store.js';
import { parseRoute } from './ui/router.js';
import { html } from './ui/html.js';
import { createClickGuard } from './ui/click-guard.js';
import { ERROR_TEXT, SUCCESS_TEXT } from './ui/format.js';
import { me, unreadCount, eligibilityOf } from './selectors.js';
import { renderHome } from './ui/views/home.js';
import { renderLogin, renderSignup, renderOnboarding } from './ui/views/auth.js';
import * as real from './auth/supabase-auth.js';
import * as remote from './remote.js';
import { onboardingRow, displayNameFrom } from './auth/profile.js';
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
const store = createStore({ storage, initial: remote.emptyState, persist: false });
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
const REAL_ERRORS = {
  'Invalid login credentials': 'อีเมลหรือรหัสผ่านไม่ถูกต้อง',
  'Email not confirmed': 'ยืนยันอีเมลก่อน โดยกดลิงก์ที่เราส่งไปให้',
  'User already registered': 'อีเมลนี้มีบัญชีแล้ว ลองเข้าสู่ระบบแทน',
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
  document.title = 'SkillBridge';
  syncLayoutVars();
  if (location.hash !== lastRoute) {
    lastRoute = location.hash;
    if (name === 'search') $('#search')?.scrollIntoView();
    else if (query.track && name === 'home') $('#courses')?.scrollIntoView();
    else window.scrollTo(0, 0);
  }
  if (name === 'notifications' && unreadCount(state, state.session)) queueMicrotask(() => markNotificationsRead());
  if (name === 'assessment') maybeFinishAssessment();
  if (name === 'admin' && query.tab === 'real') loadRealAdmin();
  // Spec §7 KPI: count once per visit when an employer opens a user's profile.
  const viewer = me(state);
  const viewKey = `${state.session}:${location.hash}`;
  if (name === 'profile' && viewer?.kind === 'employer' && path[1] && state.people[path[1]]?.kind === 'user' && lastViewKey !== viewKey) {
    lastViewKey = viewKey;
    queueMicrotask(() => {
      if (isRemoteSession()) remote.trackView(path[1]).catch(() => {});
      else store.dispatch({ type: 'trackView', userId: path[1] });
    });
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
const assessor = createAssessor({ mode: ASSESSOR_MODE, baseUrl: SUPABASE_URL, anonKey: SUPABASE_ANON_KEY, functionName: ASSESSOR_FUNCTION });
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
    for (const [k, v] of fd) if (k !== 'messageIndexes') payload[k] = v;
    payload.messageIndexes = fd.getAll('messageIndexes').map(Number);
    if (fd.has('axes')) payload.axes = fd.getAll('axes');
    if (action === 'review') payload.answers = Object.fromEntries(['rehire', 'onTime', 'asAgreed'].map((k) => [k, fd.get(k) === 'yes']));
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
};

const REMOTE_HANDLERS = {
  submitVersion: async ({ workshopId, cohortId, text }) => {
    await remote.submitVersion(workshopId, cohortId, text);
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
  hire: async ({ userId, title }) => {
    const { jobId, chatId } = await remote.hire(userId, title);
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
  adminCourseSave: (payload) => remote.adminCourseSave(payload),
  adminCourseDelete: ({ id }) => remote.adminCourseDelete(id),
  adminWorkshopSave: (payload) => remote.adminWorkshopSave(payload),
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
      const result = await REMOTE_HANDLERS[payload.type](payload, store.getState(), store.now());
      if (!result.ok) {
        banner(ERROR_TEXT[result.error] ?? `ทำรายการไม่สำเร็จ (${result.error})`, true);
        return false;
      }
      await syncRealSession({ navigate: false });
      if (SUCCESS_TEXT[payload.type]) banner(SUCCESS_TEXT[payload.type], false);
      form?.reset();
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
  if (local?.dataset.local === 'dismiss') { $('#banner').hidden = true; return; }
  if (local?.dataset.local === 'toggle-nav') { document.body.classList.toggle('nav-open'); return; }
  if (local?.dataset.local === 'close-nav') { document.body.classList.remove('nav-open'); return; }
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
    const fields = Object.fromEntries(new FormData(realForm));
    if (kind === 'guardian-sign') { await signGuardian(realForm); return; }
    if (kind === 'onboard') { await finishOnboarding(realForm); return; }
    if (!real.isConfigured()) { banner('ยังไม่ได้ตั้งค่า Supabase', true); return; }
    if (kind === 'login-email') { await realPasswordLogin(realForm, fields); return; }
    if (kind === 'signup-email') { await realSignup(realForm, fields); return; }
    if (kind === 'update-bio') { await saveBio(fields); return; }
    return;
  }
  const form = e.target.closest('form[data-action]');
  if (!form) return;
  e.preventDefault();
  run(payloadFrom(form, form), form);
});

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
window.addEventListener('resize', syncLayoutVars);
render();
if (real.isConfigured()) {
  syncRealSession();
  real.onAuthChange((event) => { if (event === 'SIGNED_IN' || event === 'SIGNED_OUT') syncRealSession(); }).catch(() => {});
}

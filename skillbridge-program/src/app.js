// Browser entry: hash router, sign-in gate, account menu, banner, one delegated listener → store.dispatch.

import { createStore, STORAGE_KEY } from './store.js';
import { parseRoute } from './ui/router.js';
import { html } from './ui/html.js';
import { createClickGuard } from './ui/click-guard.js';
import { avatar, fmtDateTime, ERROR_TEXT, SUCCESS_TEXT } from './ui/format.js';
import { me, unreadCount } from './selectors.js';
import { renderHome } from './ui/views/home.js';
import { renderLogin, renderSignup } from './ui/views/auth.js';
import { renderDashboard } from './ui/views/dashboard.js';
import { renderWorkshopList, renderWorkshopDetail } from './ui/views/workshops.js';
import { renderProfile } from './ui/views/profile.js';
import { renderChat, renderChatList, renderNotifications } from './ui/views/chat.js';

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
  profile: [(s, [id], _q, now) => renderProfile(s, id ?? s.session, now), true],
  chats: [(s) => renderChatList(s), true],
  chat: [(s, [id], q, now) => renderChat(s, id, q, now), true],
  notifications: [(s) => renderNotifications(s), true],
};

const home = () => (store.getState().session ? '#/dashboard' : '#/home');

function renderAccount(state) {
  const p = me(state);
  if (!p) {
    $('#account').innerHTML = String(html`<a class="btn primary hdr-cta" href="#/login">เข้าสู่ระบบ</a>`);
    return;
  }
  const unread = unreadCount(state, p.id);
  const open = $('#account details')?.open;
  $('#account').innerHTML = String(html`<details class="account" ${open ? 'open' : ''}>
    <summary aria-label="เมนูบัญชี">${avatar(p)}<span class="acc-name">${p.name}</span><span class="caret" aria-hidden="true">▾</span>
      ${unread ? html`<span class="dot-count">${unread}</span>` : ''}</summary>
    <div class="menu">
      <div class="menu-head">${avatar(p, 'md')}<span><strong>${p.name}</strong><span class="muted small">${p.email}</span></span></div>
      <a class="menu-link" href="#/dashboard">หน้าหลัก</a>
      ${p.kind === 'employer' ? html`<a class="menu-link" href="#/search">ค้นหาคนเก่ง</a>` : ''}
      <a class="menu-link" href="#/workshops">เวิร์กช็อป</a>
      <a class="menu-link" href="#/profile/${p.id}">${p.kind === 'user' ? 'พอร์ตของฉัน' : 'โปรไฟล์บริษัท'}</a>
      <a class="menu-link" href="#/chats">แชทและงาน</a>
      <a class="menu-link" href="#/notifications">การแจ้งเตือน ${unread ? html`<span class="count">${unread}</span>` : ''}</a>
      <label class="menu-label" for="switch">สลับบัญชีตัวอย่าง</label>
      <select id="switch">${Object.values(state.people).map((x) => html`<option value="${x.id}" ${x.id === p.id ? 'selected' : ''}>${x.name}</option>`)}</select>
      <button class="menu-link danger" type="button" data-action="logout">ออกจากระบบ</button>
    </div></details>`);
}

function syncLayoutVars() {
  const root = document.documentElement;
  root.style.setProperty('--vw', `${root.clientWidth}px`);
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
  renderAccount(state);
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
  logout: () => { location.hash = '#/home'; },
  startChat: (r) => { location.hash = `#/chat/${r.chatId}`; },
  hire: (_r, _then, payload) => {
    const chat = store.dispatch({ type: 'startChat', userId: payload.userId });
    if (chat.ok) location.hash = `#/chat/${chat.chatId}`;
  },
  report: (_r, _then, payload) => { if (payload.chatId) location.hash = `#/chat/${payload.chatId}`; },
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

document.addEventListener('click', (e) => {
  const local = e.target.closest('[data-local]');
  if (local?.dataset.local === 'dismiss') { $('#banner').hidden = true; return; }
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
  const form = e.target.closest('form[data-action]');
  if (!form) return;
  e.preventDefault();
  run(payloadFrom(form, form), form);
});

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

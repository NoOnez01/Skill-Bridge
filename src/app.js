// Browser entry: store + hash router + one delegated listener for every data-action element.

import { createStore, STORAGE_KEY, actorId } from './store.js';
import { parseRoute } from './ui/router.js';
import { html } from './ui/html.js';
import { ERROR_TEXT, SUCCESS_TEXT } from './ui/messages.js';
import { createClickGuard } from './ui/click-guard.js';

const safeStorage = (() => {
  try { return window.localStorage; } catch { return { getItem: () => null, setItem() {}, removeItem() {} }; }
})();

const store = createStore({ storage: safeStorage });
const $ = (sel) => document.querySelector(sel);

import { routes as workshopRoutes } from './ui/views/workshops.js';
import { routes as profileRoutes } from './ui/views/profile.js';
import { routes as searchRoutes } from './ui/views/search.js';
import { routes as chatRoutes } from './ui/views/chat.js';
import { renderHome } from './ui/views/home.js';

// First path segment → (state, params, query, now) → string.
const routes = {
  home: (state, _path, _query, now) => renderHome(state, now),
  ...workshopRoutes, ...profileRoutes, ...searchRoutes, ...chatRoutes,
};

const NAV = {
  user: [['home', 'หน้าหลัก'], ['workshops', 'Workshop'], ['profile', 'พอร์ตของฉัน'], ['chats', 'แชท'], ['notifications', 'การแจ้งเตือน']],
  employer: [['home', 'หน้าหลัก'], ['search', 'ค้นหาผู้สมัคร'], ['profile', 'โปรไฟล์บริษัท'], ['chats', 'แชท'], ['notifications', 'การแจ้งเตือน']],
};
const defaultRoute = (role) => (role === 'employer' ? '#/search' : '#/workshops');

function renderChrome(state, current) {
  for (const span of document.querySelectorAll('.role-toggle [data-role]')) {
    span.classList.toggle('is-active', span.dataset.role === state.role);
  }
  const me = actorId(state);
  $('#persona').innerHTML = String(html`${Object.values(state.people)
    .filter((p) => p.kind === state.role)
    .map((p) => html`<option value="${p.id}" ${p.id === me ? 'selected' : ''}>${p.name}</option>`)}`);
  $('#nav').innerHTML = String(html`${NAV[state.role].map(([name, label]) => {
    const href = name === 'profile' ? `#/profile/${me}` : `#/${name}`;
    return html`<a href="${href}" ${current === name ? 'aria-current="page"' : ''}>${label}</a>`;
  })}`);
}

function render() {
  const state = store.getState();
  const { path, query } = parseRoute(location.hash);
  const name = path[0] ?? 'home';
  renderChrome(state, name);
  document.body.dataset.page = name;
  const view = routes[name];
  $('#app').innerHTML = view
    ? String(view(state, path.slice(1), query, store.now()))
    : String(html`<h1>ไม่พบหน้านี้</h1><p><a href="#/home">กลับหน้าหลัก</a></p>`);
}

function showBanner(text, isError) {
  $('#banner').innerHTML = String(html`<div class="banner ${isError ? 'is-error' : ''}">
    <span>${text}</span><button type="button" data-local="dismiss" aria-label="ปิดข้อความ">×</button></div>`);
}

// Turns a clicked element or submitted form into a store action.
function payloadFrom(el, form) {
  const { action, ...data } = el.dataset;
  const payload = { type: action, ...data };
  if (data.step) payload.action = data.step; // data-action is taken by the type
  if (form) {
    const fd = new FormData(form);
    for (const [k, v] of fd) if (k !== 'messageIndexes') payload[k] = v;
    payload.messageIndexes = fd.getAll('messageIndexes').map(Number);
    if (action === 'review') {
      payload.answers = Object.fromEntries(['rehire', 'onTime', 'asAgreed'].map((k) => [k, fd.get(k) === 'yes']));
    }
  }
  return payload;
}

const AFTER = {
  startChat: (r) => { location.hash = `#/chat/${r.chatId}`; },
  hire: (r, payload) => {
    const chat = store.dispatch({ type: 'startChat', userId: payload.userId });
    if (chat.ok) location.hash = `#/chat/${chat.chatId}`;
  },
};

function run(payload, form) {
  const result = store.dispatch(payload);
  if (!result.ok) { showBanner(ERROR_TEXT[result.error] ?? `ทำรายการไม่สำเร็จ (${result.error})`, true); return false; }
  if (SUCCESS_TEXT[payload.type]) showBanner(SUCCESS_TEXT[payload.type], false);
  else $('#banner').innerHTML = '';
  form?.reset();
  AFTER[payload.type]?.(result, payload);
  return true;
}

const clickGuard = createClickGuard(500);

const LOCAL = {
  toggleRole() {
    const role = store.getState().role === 'user' ? 'employer' : 'user';
    store.dispatch({ type: 'setRole', role });
    location.hash = defaultRoute(role);
  },
  goAs(el) {
    store.dispatch({ type: 'setRole', role: el.dataset.role });
    location.hash = el.dataset.href;
  },
  dismiss() { $('#banner').innerHTML = ''; },
  resetDemo() {
    try { safeStorage.removeItem(STORAGE_KEY); } catch { /* ignore */ }
    location.hash = '';
    location.reload();
  },
};

document.addEventListener('click', (e) => {
  const local = e.target.closest('[data-local]');
  if (local) { LOCAL[local.dataset.local]?.(local); return; }
  const el = e.target.closest('button[data-action]');
  if (!el || el.closest('form[data-action]')) return;
  if (!clickGuard.allow()) return;
  if (run(payloadFrom(el))) clickGuard.acted();
});

document.addEventListener('submit', (e) => {
  const nav = e.target.closest('form[data-nav]');
  if (nav) {
    e.preventDefault();
    location.hash = `#/${nav.dataset.nav}?${new URLSearchParams(new FormData(nav))}`;
    return;
  }
  const form = e.target.closest('form[data-action]');
  if (!form) return;
  e.preventDefault();
  run(payloadFrom(form, form), form);
});

document.addEventListener('change', (e) => {
  if (e.target.id === 'persona') {
    const { role } = store.getState();
    store.dispatch({ type: 'setActingAs', role, id: e.target.value });
    location.hash = defaultRoute(role);
  }
});

store.subscribe(render);
window.addEventListener('hashchange', () => { $('#banner').innerHTML = ''; render(); $('#app').focus(); });

render();

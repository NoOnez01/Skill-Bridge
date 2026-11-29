import { test } from 'node:test';
import assert from 'node:assert/strict';
import { seed } from '../src/data/seed.js';
import { renderSidebar } from '../src/ui/views/sidebar.js';

const as = (id, mutate = (s) => s) => { const s = seed(); s.session = id; return mutate(s); };

test('user sidebar: main links, current route marked, unread count', () => {
  const s = as('u1', (st) => { st.notifications.push({ to: 'u1', text: 'x', at: '2026-11-28T00:00:00Z', read: false }); return st; });
  const out = renderSidebar(s, 'skills');
  for (const href of ['#/dashboard', '#/skills', '#/courses', '#/profile/u1', '#/chats', '#/notifications']) assert.ok(out.includes(`href="${href}"`), href);
  assert.ok(out.includes('href="#/skills" aria-current="page"'));
  assert.ok(out.includes('<span class="count">1</span>'));
  assert.ok(!out.includes('href="#/admin"'));
  assert.ok(!out.includes('href="#/discover"'), 'the discovery quiz was removed');
  assert.ok(out.includes('data-action="logout"'));
  assert.ok(!out.includes('id="switch"'));
});

test('employer sidebar has talent search; admin sidebar has the admin page', () => {
  assert.ok(renderSidebar(as('e1'), 'dashboard').includes('href="#/search"'));
  const admin = renderSidebar(as('admin'), 'admin');
  assert.ok(admin.includes('href="#/admin" aria-current="page"'));
});

test('signed out renders nothing; names are escaped', () => {
  assert.equal(renderSidebar(as(null), 'home'), '');
  const out = renderSidebar(as('u1', (st) => { st.people.u1.name = '<b>x</b>'; return st; }), 'dashboard');
  assert.ok(out.includes('&lt;b&gt;x&lt;/b&gt;'));
});

test('real accounts flagged admin also get the admin link', () => {
  const out = renderSidebar(as('u1', (st) => { st.people.u1.admin = true; return st; }), 'dashboard');
  assert.ok(out.includes('href="#/admin"'));
  assert.ok(out.includes('href="#/skills"'));
});

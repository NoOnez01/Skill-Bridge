import { test } from 'node:test';
import assert from 'node:assert/strict';
import { seed } from '../src/data/seed.js';
import { searchTalent } from '../src/domain/search.js';
import { renderSearch } from '../src/ui/views/search.js';

const NOW = '2026-11-28T09:00:00Z';
const asEmployer = (id = 'e1') => {
  const s = seed();
  s.role = 'employer';
  s.actingAs.employer = id;
  return s;
};

test('sponsor-cohort completers come first, then by best score', () => {
  const results = searchTalent(asEmployer('e1'), {}, NOW);
  assert.deepEqual(results.map((r) => [r.userId, r.sponsorPriority]), [['u1', true], ['u3', true], ['u2', false]]);
  assert.equal(results[0].bestScore, 90);
});

test('without sponsorship the order is by best score', () => {
  assert.deepEqual(searchTalent(asEmployer('e2'), {}, NOW).map((r) => r.userId), ['u1', 'u2', 'u3']);
});

test('track filter keeps only users with completed work in that track', () => {
  assert.deepEqual(searchTalent(asEmployer(), { track: 'พัฒนาเว็บ' }, NOW).map((r) => r.userId), ['u2']);
});

test('minScore filters out lower and unscored users', () => {
  assert.deepEqual(searchTalent(asEmployer(), { minScore: 101 }, NOW), []);
  assert.deepEqual(searchTalent(asEmployer('e2'), { minScore: '80' }, NOW).map((r) => r.userId), ['u1', 'u2']);
});

test('query matches name or workshop title, trimmed and case-insensitive', () => {
  assert.deepEqual(searchTalent(asEmployer(), { query: '   ' }, NOW).length, 3);
  assert.deepEqual(searchTalent(asEmployer(), { query: 'RESPONSIVE' }, NOW).map((r) => r.userId), ['u2']);
  assert.deepEqual(searchTalent(asEmployer(), { query: 'ปวีณา' }, NOW).map((r) => r.userId), ['u1']);
});

test('users who cannot use the platform are excluded', () => {
  const s = asEmployer();
  s.people.u3.guardianVerified = false;
  assert.ok(!searchTalent(s, {}, NOW).some((r) => r.userId === 'u3'));
});

test('results carry new-user status and credit', () => {
  const byId = Object.fromEntries(searchTalent(asEmployer(), {}, NOW).map((r) => [r.userId, r]));
  assert.equal(byId.u2.isNew, true);
  assert.equal(byId.u1.isNew, false);
  assert.equal(byId.u1.credit, 83);
});

test('view shows cards with links, AI label, new badge and sponsor badge', () => {
  const out = renderSearch(asEmployer(), {}, NOW);
  assert.ok(out.includes('href="#/profile/u1"'));
  assert.ok(out.includes('ประเมินโดย AI'));
  assert.ok(out.includes('ผู้ใช้ใหม่'));
  assert.ok(out.includes('ทำจบรุ่นที่บริษัทคุณสนับสนุน'));
});

test('view escapes the query in the no-results message', () => {
  const out = renderSearch(asEmployer(), { q: '<b>' }, NOW);
  assert.ok(out.includes('&lt;b&gt;'));
  assert.ok(!out.includes('<b>'));
});

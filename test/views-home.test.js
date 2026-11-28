import { test } from 'node:test';
import assert from 'node:assert/strict';
import { seed } from '../src/data/seed.js';
import { renderHome } from '../src/ui/views/home.js';

const NOW = '2026-11-28T09:00:00Z';

test('hero tells the journey in order', () => {
  const out = renderHome(seed(), NOW);
  const journey = out.slice(out.indexOf('class="journey'), out.indexOf('</ol>', out.indexOf('class="journey')));
  const labels = [...journey.matchAll(/<strong>([^<]+)<\/strong>/g)].map((m) => m[1]);
  assert.deepEqual(labels, ['เรียนคอร์ส', 'ทำ workshop', 'AI ตรวจตามเกณฑ์', 'ผลงานขึ้นพอร์ต', 'นายจ้างทักและจ้าง']);
});

test('both audiences get a call to action that switches role', () => {
  const out = renderHome(seed(), NOW);
  assert.ok(out.includes('data-local="goAs" data-role="user" data-href="#/workshops"'));
  assert.ok(out.includes('data-local="goAs" data-role="employer" data-href="#/search"'));
});

test('open workshops are listed with deadline and sponsor', () => {
  const out = renderHome(seed(), NOW);
  for (const id of ['w1', 'w2', 'w3']) assert.ok(out.includes(`href="#/workshops/${id}"`), id);
  assert.ok(out.includes('มีบริษัทสนับสนุน'));
});

test('portfolio preview shows eligible people with AI-labelled scores', () => {
  const s = seed();
  s.people.u3.guardianVerified = false;
  const out = renderHome(s, NOW);
  assert.ok(out.includes('href="#/profile/u1"'));
  assert.ok(!out.includes('href="#/profile/u3"'));
  assert.ok(out.includes('ประเมินโดย AI'));
});

test('trust section explains credit, verification and auto-close', () => {
  const out = renderHome(seed(), NOW);
  assert.ok(out.includes('นับจากนายจ้างที่ไม่ซ้ำกัน'));
  assert.ok(out.includes('นิติบุคคล') && out.includes('บุคคลธรรมดา'));
  assert.ok(out.includes('14 วัน'));
});

test('names are escaped', () => {
  const s = seed();
  s.people.u1.name = '<img src=x>';
  assert.ok(renderHome(s, NOW).includes('&lt;img src=x&gt;'));
});

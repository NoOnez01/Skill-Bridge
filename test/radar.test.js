import { test } from 'node:test';
import assert from 'node:assert/strict';
import { radarSvg } from '../src/ui/radar.js';

const axes = ['Programming', 'Statistics', 'Databases', 'Projects', 'Web', 'Versioning'].map((label, i) => ({ label, current: i % 5, aim: 3 }));

test('six axes draw six spokes and two polygons with finite points', () => {
  const svg = String(radarSvg({ axes, title: 'ทักษะ' }));
  assert.ok(svg.startsWith('<figure'));
  assert.equal((svg.match(/class="radar-spoke"/g) ?? []).length, 6);
  assert.equal((svg.match(/<polygon /g) ?? []).length, 2 + 5, 'aim, current and five level rings');
  assert.ok(svg.includes('class="radar-aim"') && svg.includes('class="radar-current"'));
  for (const m of svg.matchAll(/points="([^"]+)"/g)) {
    for (const n of m[1].split(/[ ,]/)) assert.ok(Number.isFinite(Number(n)), m[1]);
  }
  assert.ok(svg.includes('role="img"') && svg.includes('aria-label="ทักษะ"'));
});

test('an unmeasured axis is drawn dashed at the centre and listed as not measured', () => {
  const svg = String(radarSvg({ axes: axes.map((a, i) => (i === 4 ? { ...a, current: null } : a)), title: 't' }));
  assert.ok(svg.includes('class="radar-unmeasured"'));
  assert.ok(svg.includes('ยังไม่ได้วัด'));
});

test('labels are escaped and the hidden table lists every axis', () => {
  const svg = String(radarSvg({ axes: [{ label: '<b>x</b>', current: 1, aim: 2 }, { label: 'y', current: 2, aim: 2 }, { label: 'z', current: 0, aim: 4 }], title: 't' }));
  assert.ok(svg.includes('&lt;b&gt;x&lt;/b&gt;'));
  assert.ok(!svg.includes('<b>x'));
  assert.equal((svg.match(/<tr>/g) ?? []).length, 4, 'header + 3 axes');
});

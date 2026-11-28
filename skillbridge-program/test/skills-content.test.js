import { test } from 'node:test';
import assert from 'node:assert/strict';
import { FIELDS, LEVELS, LEVEL_TH, fieldById } from '../src/data/skills/fields.js';
import { PART1_ITEMS } from '../src/data/skills/part1.js';
import { PROBLEMS, problemsFor } from '../src/data/skills/problems.js';
import { COURSES } from '../src/data/skills/courses.js';

const IDS = ['software', 'data', 'design', 'marketing', 'content', 'business', 'sales', 'tourism', 'education', 'health', 'engineering', 'agrifood'];
const REF_URLS = ['https://ddat-capability-framework.service.gov.uk/', 'https://www.tpqi.go.th/', 'https://www.onetonline.org/'];
const RIASEC = ['R', 'I', 'A', 'S', 'E', 'C'];

test('levels', () => {
  assert.deepEqual(LEVELS, ['Unaware', 'Aware', 'Working', 'Practitioner', 'Expert']);
  assert.deepEqual(LEVEL_TH, ['ยังไม่รู้จัก', 'รู้จัก', 'ทำงานได้', 'ชำนาญ', 'เชี่ยวชาญ']);
});

test('12 fields, 6 unique axes each, complete descriptors and references', () => {
  assert.deepEqual(FIELDS.map((f) => f.id), IDS);
  for (const f of FIELDS) {
    assert.equal(fieldById(f.id), f);
    assert.ok(f.name);
    for (const k of RIASEC) assert.ok(f.riasec[k] >= 0 && f.riasec[k] <= 1, `${f.id} riasec ${k}`);
    assert.equal(f.axes.length, 6, f.id);
    assert.equal(new Set(f.axes.map((a) => a.id)).size, 6, f.id);
    for (const a of f.axes) {
      assert.ok(a.id.startsWith(`${f.id}.`), a.id);
      assert.ok(Number.isInteger(a.aim) && a.aim >= 0 && a.aim <= 4, a.id);
      assert.ok(a.aimNote, a.id);
      assert.equal(a.descriptors.length, 5, a.id);
      assert.ok(a.descriptors.every((d) => typeof d === 'string' && d.trim()), a.id);
      assert.ok(['DDaT', 'TPQI', 'O*NET'].includes(a.ref.framework), a.id);
      assert.ok(REF_URLS.includes(a.ref.url), a.id);
    }
  }
  assert.deepEqual(fieldById('software').axes.map((a) => a.name), ['Programming', 'Statistics', 'Databases', 'Projects', 'Web', 'Versioning']);
  assert.equal(fieldById('nope'), undefined);
});

test('part 1: 8 forced-choice items covering every RIASEC letter', () => {
  assert.equal(PART1_ITEMS.length, 8);
  const seen = new Set();
  for (const item of PART1_ITEMS) {
    assert.ok(item.id && item.text);
    assert.equal(item.options.length, 2, item.id);
    for (const o of item.options) {
      assert.ok(o.label);
      for (const [k, v] of Object.entries(o.riasec)) { assert.ok(RIASEC.includes(k)); assert.ok(v > 0); seen.add(k); }
    }
  }
  assert.deepEqual([...seen].sort(), [...RIASEC].sort());
});

test('problem bank: 3 slots × 2 variants per field; every adaptive path covers every axis', () => {
  assert.equal(new Set(PROBLEMS.map((p) => p.id)).size, PROBLEMS.length, 'unique ids');
  for (const f of FIELDS) {
    const ps = problemsFor(f.id);
    assert.equal(ps.length, 6, f.id);
    const axisIds = new Set(f.axes.map((a) => a.id));
    const covered = new Set();
    for (const slot of [1, 2, 3]) {
      const base = ps.find((p) => p.slot === slot && p.variant === 'base');
      const hard = ps.find((p) => p.slot === slot && p.variant === 'hard');
      assert.ok(base && hard, `${f.id} slot ${slot}`);
      assert.deepEqual([...base.axes].sort(), [...hard.axes].sort(), `${f.id} slot ${slot} same axes`);
      const baseMin = Math.min(...base.options.flatMap((o) => Object.values(o.levels)));
      for (const p of [base, hard]) {
        assert.equal(p.reviewed, false, p.id);
        assert.ok(p.text && p.reasonPrompt, p.id);
        assert.ok(p.axes.length >= 2 && p.axes.length <= 3, p.id);
        assert.ok(p.options.length >= 3 && p.options.length <= 4, p.id);
        for (const a of p.axes) {
          assert.ok(axisIds.has(a), `${p.id} axis ${a}`);
          assert.ok(Array.isArray(p.keywords[a]) && p.keywords[a].length >= 3, `${p.id} keywords ${a}`);
          covered.add(a);
        }
        for (const o of p.options) {
          assert.ok(o.label, p.id);
          assert.deepEqual(Object.keys(o.levels).sort(), [...p.axes].sort(), `${p.id} option levels`);
          for (const v of Object.values(o.levels)) assert.ok(Number.isInteger(v) && v >= 0 && v <= 4, p.id);
        }
      }
      for (const o of hard.options) for (const v of Object.values(o.levels)) assert.ok(v >= baseMin, `${hard.id} below base`);
    }
    assert.deepEqual([...covered].sort(), [...axisIds].sort(), `${f.id} coverage`);
  }
});

test('mock courses: 3–5 per field, axes belong to the field, from < to', () => {
  for (const f of FIELDS) {
    const cs = COURSES.filter((c) => c.fieldId === f.id);
    assert.ok(cs.length >= 3 && cs.length <= 5, f.id);
    const axisIds = new Set(f.axes.map((a) => a.id));
    for (const c of cs) {
      assert.ok(c.id && c.title && c.provider && c.url && c.hours > 0 && typeof c.free === 'boolean', c.id);
      assert.ok(c.axes.length >= 1);
      for (const a of c.axes) { assert.ok(axisIds.has(a.axisId), `${c.id} ${a.axisId}`); assert.ok(a.from < a.to && a.from >= 0 && a.to <= 4); }
    }
  }
});

test('keywords are specific enough for substring matching (3+ characters, no generic words)', () => {
  const generic = ['แกน', 'ระดับ', 'ทุก', 'ตอบ', 'ข้อ', 'เชี่ยวชาญ', 'expert'];
  for (const p of PROBLEMS) for (const [axis, words] of Object.entries(p.keywords)) {
    for (const w of words) {
      assert.ok([...w].length >= 3, `${p.id} ${axis} keyword too short: ${w}`);
      assert.ok(!generic.includes(w.toLowerCase()), `${p.id} generic keyword: ${w}`);
    }
  }
});

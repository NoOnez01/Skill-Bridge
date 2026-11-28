import { test } from 'node:test';
import assert from 'node:assert/strict';
import { seed } from '../src/data/seed.js';
import { renderProfile } from '../src/ui/views/profile.js';

const NOW = '2026-11-28T09:00:00Z';
const view = (role, actingId, profileId, mutate = (s) => s) => {
  const s = seed();
  s.role = role;
  s.actingAs[role] = actingId;
  return renderProfile(mutate(s), profileId, NOW);
};

test('a user with no reviews shows ผู้ใช้ใหม่ and workshop scores instead of a credit number', () => {
  const out = view('employer', 'e1', 'u2');
  assert.ok(out.includes('ผู้ใช้ใหม่'));
  assert.ok(!out.includes('class="credit-score"'));
  assert.ok(out.includes('ประเมินโดย AI'));
  assert.ok(out.includes('ทำหน้าเว็บแนะนำร้านแบบ responsive'));
});

test('a reviewed user shows the credit method and per-question breakdown', () => {
  const out = view('user', 'u1', 'u1');
  assert.ok(out.includes('class="credit-score"'));
  assert.ok(out.includes('วิธีคิดเครดิต'));
  assert.ok(out.includes('คิดจากผู้รีวิว 2 รายที่ไม่ซ้ำกัน'));
  for (const q of ['จะจ้างหรือทำงานกับคนนี้อีกไหม', 'ส่งงาน (หรือจ่ายงาน) ตรงเวลาไหม', 'งานตรงตามที่ตกลงไหม']) {
    assert.ok(out.includes(q), q);
  }
  assert.ok(out.includes('ออกแบบเมนูร้านกาแฟสาขาใหม่'), 'hire history');
});

test('employer profile shows verification type and auto-closed jobs', () => {
  const out = view('user', 'u1', 'e2', (s) => {
    s.jobs = s.jobs.map((j) => (j.id === 'j2' ? { ...j, status: 'auto_closed' } : j));
    return s;
  });
  assert.ok(out.includes('บุคคลธรรมดา'));
  assert.ok(out.includes('ส่งงานแล้ว นายจ้างไม่ยืนยัน'));
  assert.ok(out.includes('งานที่ปิดอัตโนมัติเพราะนายจ้างไม่ยืนยัน 1 งาน'));
  assert.ok(view('user', 'u1', 'e1').includes('นิติบุคคล'));
  assert.ok(view('user', 'u1', 'e3').includes('รอตรวจเอกสาร'));
});

test('employers can chat with and hire eligible users only', () => {
  const adult = view('employer', 'e1', 'u1');
  assert.ok(adult.includes('data-action="startChat"'));
  assert.ok(adult.includes('data-action="hire"'));
  assert.ok(adult.includes('ยืนยันจ้าง'));
  const minor = view('employer', 'e1', 'u3');
  assert.ok(!minor.includes('ทักแชท'));
  assert.ok(!minor.includes('data-action="hire"'));
  assert.ok(minor.includes('ผู้ใช้อายุต่ำกว่า 18 ปี ดูผลงานได้อย่างเดียว'));
});

test('an unverified employer is told why they cannot chat or hire', () => {
  const out = view('employer', 'e3', 'u1');
  assert.ok(!out.includes('data-action="startChat"'));
  assert.ok(out.includes('ต้องยืนยันตัวตนนายจ้างก่อน'));
});

test('report and block appear on other people\'s profiles only', () => {
  const other = view('employer', 'e1', 'u1');
  assert.ok(other.includes('data-action="report"') && other.includes('data-action="block"'));
  const own = view('user', 'u1', 'u1');
  assert.ok(!own.includes('data-action="block"'));
});

test('review authors and subjects can dispute a review from the profile', () => {
  assert.ok(view('user', 'u1', 'u1').includes('data-action="disputeReview"'));
  assert.ok(!view('employer', 'e3', 'u1').includes('data-action="disputeReview"'));
});

test('names are escaped and unknown ids render not-found', () => {
  const out = view('user', 'u1', 'u2', (s) => { s.people.u2.name = '<img src=x>'; return s; });
  assert.ok(out.includes('&lt;img src=x&gt;'));
  assert.ok(view('user', 'u1', 'zz').includes('ไม่พบ'));
});

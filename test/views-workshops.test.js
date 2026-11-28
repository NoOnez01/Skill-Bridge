import { test } from 'node:test';
import assert from 'node:assert/strict';
import { seed } from '../src/data/seed.js';
import { renderWorkshopList, renderWorkshopDetail } from '../src/ui/views/workshops.js';

const NOW = '2026-11-28T09:00:00Z';
const asUser = (id, mutate = (s) => s) => {
  const s = seed();
  s.role = 'user';
  s.actingAs.user = id;
  return mutate(s);
};

test('list groups workshops by track and links to each', () => {
  const out = renderWorkshopList(asUser('u1'), NOW);
  for (const track of ['กราฟิก', 'การตลาดดิจิทัล', 'พัฒนาเว็บ']) assert.ok(out.includes(track), track);
  assert.ok(out.includes('href="#/workshops/w1"'));
  assert.ok(out.includes('ประเมินโดย AI'), 'graded workshops show the AI label in the list');
});

test('detail shows rubric, version history and AI-labelled grade', () => {
  const out = renderWorkshopDetail(asUser('u1'), 'w1', NOW);
  assert.ok(out.includes('เกณฑ์การให้คะแนน'));
  assert.ok(out.includes('ฉบับที่ 1 (ร่างแรก)'));
  assert.ok(out.includes('ฉบับที่ 2'));
  assert.ok(out.includes('ประเมินโดย AI'));
  assert.ok(out.includes('เหลือ 2 ครั้ง'));
  assert.ok(out.includes('พบประเด็น'), 'per-criterion reasons are shown');
  assert.ok(out.includes('data-action="submitVersion"'));
});

test('sponsored cohort shows the sponsor priority line and peer count', () => {
  const out = renderWorkshopDetail(asUser('u1'), 'w1', NOW);
  assert.ok(out.includes('รุ่นนี้สนับสนุนโดย บริษัท ตัวอย่างครีเอทีฟ จำกัด ผู้ทำจบจะได้รับการพิจารณาจ้างก่อน'));
  assert.ok(out.includes('ทำพร้อมเพื่อนในรุ่น 2 คน'));
});

test('submission text is escaped', () => {
  const s = asUser('u1');
  s.submissions[0].versions.push({ text: '<script>x</script>', at: NOW });
  const out = renderWorkshopDetail(s, 'w1', NOW);
  assert.ok(out.includes('&lt;script&gt;x&lt;/script&gt;'));
  assert.ok(!out.includes('<script>x'));
});

test('a user waiting for guardian approval sees no form', () => {
  const s = asUser('u3', (st) => { st.people.u3.guardianVerified = false; return st; });
  const out = renderWorkshopDetail(s, 'w1', NOW);
  assert.ok(out.includes('รอผู้ปกครองยืนยัน'));
  assert.ok(!out.includes('data-action="submitVersion"'));
});

test('employers see the workshop but no submission form', () => {
  const s = seed();
  s.role = 'employer';
  assert.ok(!renderWorkshopDetail(s, 'w1', NOW).includes('data-action="submitVersion"'));
});

test('unknown workshop renders a not-found message', () => {
  assert.ok(renderWorkshopDetail(asUser('u1'), 'nope', NOW).includes('ไม่พบ workshop นี้'));
});

test('a closed cohort says so instead of offering the form', () => {
  const out = renderWorkshopDetail(asUser('u2'), 'w1', '2027-06-01T00:00:00Z');
  assert.ok(out.includes('รุ่นนี้ปิดรับงานแล้ว'));
  assert.ok(!out.includes('data-action="submitVersion"'));
});

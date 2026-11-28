import { test } from 'node:test';
import assert from 'node:assert/strict';
import { seed } from '../src/data/seed.js';
import { createJob, applyAction } from '../src/domain/hire.js';
import { renderChat, renderChatList, renderNotifications } from '../src/ui/views/chat.js';

const NOW = '2026-11-28T09:00:00Z';
const state = (role, id, mutate = (s) => s) => {
  const s = seed();
  s.role = role;
  s.actingAs[role] = id;
  return mutate(s);
};
const withJob = (status) => (s) => {
  let job = createJob({ id: 'jx', employerId: 'e1', userId: 'u1', title: 'งานทดสอบ' }, NOW);
  const steps = { accepted: ['accept'], submitted: ['accept', 'submit'] }[status] ?? [];
  for (const a of steps) job = applyAction(job, a, 'u1', NOW).job;
  s.jobs.push(job);
  return s;
};

test('the chat always shows the encryption and off-platform notice', () => {
  const out = renderChat(state('user', 'u1'), 'ch1', {}, NOW);
  assert.ok(out.includes('ข้อความเข้ารหัส ระบบอ่านไม่ได้ (จำลอง) หากเปลี่ยนเครื่อง ประวัติแชทจะหายไป การคุยหรือจ้างนอกแพลตฟอร์มไม่อยู่ในความรับผิดชอบของระบบ'));
});

test('hire buttons appear only for the party whose turn it is', () => {
  const asUser = renderChat(state('user', 'u1', withJob('offered')), 'ch1', {}, NOW);
  assert.ok(asUser.includes('data-step="accept"'));
  assert.ok(asUser.includes('>รับงาน<'));
  const asEmployer = renderChat(state('employer', 'e1', withJob('offered')), 'ch1', {}, NOW);
  assert.ok(!asEmployer.includes('data-step="accept"'));
});

test('the woven stepper lists the five spec steps in order', () => {
  const out = renderChat(state('user', 'u1', withJob('offered')), 'ch1', {}, NOW);
  const steps = ['ยืนยันจ้าง', 'รับงาน', 'ส่งงานแล้ว', 'ปิดงาน', 'ยืนยันปิดงาน'];
  const weave = out.slice(out.indexOf('class="weave"'), out.indexOf('</ol>', out.indexOf('class="weave"')));
  const labels = [...weave.matchAll(/<li[^>]*>([^<]+)<\/li>/g)].map((m) => m[1].trim());
  assert.deepEqual(labels, steps);
  assert.ok(weave.includes('class="done"') && weave.includes('class="current"'));
});

test('submitted jobs show the employer countdown', () => {
  const out = renderChat(state('employer', 'e1', withJob('submitted')), 'ch1', {}, NOW);
  assert.ok(out.includes('นายจ้างมีเวลายืนยันอีก 14 วัน'));
  assert.ok(out.includes('data-step="close"'));
});

test('a completed job offers the three review questions to a party who has not reviewed', () => {
  const s = state('user', 'u1', (st) => { st.reviews = st.reviews.filter((r) => r.id !== 'r2'); return st; });
  const out = renderChat(s, 'ch1', {}, NOW);
  for (const q of ['จะจ้างหรือทำงานกับคนนี้อีกไหม', 'ส่งงาน (หรือจ่ายงาน) ตรงเวลาไหม', 'งานตรงตามที่ตกลงไหม']) {
    assert.ok(out.includes(q), q);
  }
  assert.ok(out.includes('data-action="review"'));
  assert.ok(!renderChat(state('user', 'u1'), 'ch1', {}, NOW).includes('data-action="review"'));
});

test('auto-closed jobs show the spec label and a dispute button', () => {
  const s = state('user', 'u1', (st) => {
    st.jobs = st.jobs.map((j) => (j.id === 'j2' ? { ...j, status: 'auto_closed' } : j));
    return st;
  });
  const out = renderChat(s, 'ch2', {}, NOW);
  assert.ok(out.includes('ส่งงานแล้ว นายจ้างไม่ยืนยัน'));
  assert.ok(out.includes('data-step="dispute"'));
});

test('report mode lets the user pick messages to attach', () => {
  const out = renderChat(state('user', 'u1'), 'ch1', { report: '1' }, NOW);
  assert.ok(out.includes('data-action="report"'));
  assert.equal((out.match(/name="messageIndexes"/g) ?? []).length, 2);
});

test('a blocked chat hides the send form', () => {
  const s = state('user', 'u1', (st) => { st.blocks.push(['u1', 'e1']); return st; });
  const out = renderChat(s, 'ch1', {}, NOW);
  assert.ok(out.includes('คุณบล็อกผู้ใช้นี้แล้ว'));
  assert.ok(!out.includes('data-action="sendMessage"'));
});

test('messages are escaped and outsiders cannot open the chat', () => {
  const s = state('user', 'u1', (st) => { st.chats[0].messages.push({ fromId: 'e1', text: '<img src=x onerror=alert(1)>', at: NOW }); return st; });
  assert.ok(renderChat(s, 'ch1', {}, NOW).includes('&lt;img src=x onerror=alert(1)&gt;'));
  assert.ok(renderChat(state('user', 'u2'), 'ch1', {}, NOW).includes('ไม่พบแชทนี้'));
});

test('chat list shows only my chats; demo time-skip button is present in a chat', () => {
  const list = renderChatList(state('employer', 'e1'), NOW);
  assert.ok(list.includes('href="#/chat/ch1"'));
  assert.ok(!list.includes('href="#/chat/ch2"'));
  assert.ok(renderChatList(state('user', 'u3'), NOW).includes('ยังไม่มีแชท'));
  assert.ok(renderChat(state('user', 'u1'), 'ch1', {}, NOW).includes('ข้ามเวลา 14 วัน'));
});

test('notifications page lists guardian notices and reports', () => {
  const s = state('user', 'u2', (st) => {
    st.notifications.push({ to: 'guardian:u2', text: 'ผู้ใช้ตกลงรับงาน: โปสเตอร์', at: NOW });
    st.reports.push({ byId: 'u2', targetId: 'e1', chatId: null, messages: [], at: NOW });
    return st;
  });
  const out = renderNotifications(s, NOW);
  assert.ok(out.includes('ผู้ใช้ตกลงรับงาน: โปสเตอร์'));
  assert.ok(out.includes('รายงาน'));
});

test('job and time-skip buttons carry the state they were rendered from', () => {
  const out = renderChat(state('user', 'u1', withJob('offered')), 'ch1', {}, NOW);
  assert.ok(out.includes('data-step="accept" data-from="offered"'));
  assert.ok(out.includes('data-days="14" data-from-offset="0"'));
});

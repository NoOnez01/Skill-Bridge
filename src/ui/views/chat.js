// Mock chat with the two-sided hire flow, reviews, disputes, report and block (spec §5).

import { html } from '../html.js';
import { fmtDateTime, notFound, avatar, REVIEW_QUESTIONS } from '../format.js';
import { nextActions, daysLeft, ACTION_LABEL, STATUS_LABEL } from '../../domain/hire.js';
import { actorId, isBlocked } from '../../store.js';

const STEPS = ['ยืนยันจ้าง', 'รับงาน', 'ส่งงานแล้ว', 'ปิดงาน', 'ยืนยันปิดงาน'];
// How many steps each status has finished, and which step is waiting (null = none).
const PROGRESS = {
  offered: [1, 1], accepted: [2, 2], submitted: [3, 3], closed: [4, 4], completed: [5, null],
  declined: [1, null], auto_closed: [3, null], disputed: [3, null],
};
const BAD = new Set(['auto_closed', 'disputed', 'declined']);

export const ENCRYPTION_NOTICE =
  'ข้อความเข้ารหัส ระบบอ่านไม่ได้ (จำลอง) หากเปลี่ยนเครื่อง ประวัติแชทจะหายไป การคุยหรือจ้างนอกแพลตฟอร์มไม่อยู่ในความรับผิดชอบของระบบ';

function weave(status) {
  const [done, current] = PROGRESS[status];
  return html`<ol class="weave" aria-label="ขั้นตอนการจ้าง">${STEPS.map((label, i) => {
    const cls = i < done ? 'done' : i === current ? 'current' : 'todo';
    return html`<li class="${cls}" ${i === current ? 'aria-current="step"' : ''}>${label}</li>`;
  })}</ol>`;
}

function reviewForm(job) {
  return html`<form data-action="review" data-job-id="${job.id}" class="stack">
    <h3>รีวิวงานนี้</h3>
    ${REVIEW_QUESTIONS.map(([key, q]) => html`<fieldset>
      <legend>${q}</legend>
      <label><input type="radio" name="${key}" value="yes" required> ใช่</label>
      <label><input type="radio" name="${key}" value="no"> ไม่</label>
    </fieldset>`)}
    <div class="row"><button class="btn" type="submit">ส่งรีวิว</button>
      <span class="muted">รีวิวจะขึ้นโปรไฟล์และใช้คิดเครดิต</span></div>
  </form>`;
}

function jobPanel(state, job, me, now) {
  const actions = nextActions(job, me);
  const left = daysLeft(job, now);
  const reviews = state.reviews.filter((r) => r.jobId === job.id);
  const reviewedByMe = reviews.some((r) => r.fromId === me);
  return html`<section class="panel">
    <h2>${job.title}</h2>
    ${weave(job.status)}
    <p class="job-status ${BAD.has(job.status) ? 'bad' : ''}">${STATUS_LABEL[job.status]}</p>
    ${left !== null ? html`<p class="muted">นายจ้างมีเวลายืนยันอีก ${left} วัน ถ้าไม่ตอบ งานจะปิดอัตโนมัติเป็น "${STATUS_LABEL.auto_closed}"</p>` : ''}
    ${job.status === 'auto_closed' ? html`<p class="muted">นับเป็นข้อมูลลบต่อเครดิตนายจ้าง ทั้งสองฝ่ายกดโต้แย้งได้ ทีมงานจะตัดสิน</p>` : ''}
    ${actions.length ? html`<div class="row">${actions.map((a) => html`<button type="button"
      class="btn ${a === 'decline' || a === 'dispute' ? 'secondary' : ''}"
      data-action="jobAction" data-job-id="${job.id}" data-step="${a}" data-from="${job.status}">${ACTION_LABEL[a]}</button>`)}</div>` : ''}
    ${reviews.length ? html`<ul class="credit-method">${reviews.map((r) => html`<li>
      ${state.people[r.fromId]?.name ?? '-'} รีวิว: ${REVIEW_QUESTIONS.filter(([k]) => r.answers[k]).length}/3 ข้อตอบว่าใช่
      ${r.status === 'disputed' ? html`<span class="badge warn">อยู่ระหว่างโต้แย้ง</span>`
        : html`<button class="linklike" type="button" data-action="disputeReview" data-review-id="${r.id}">โต้แย้ง</button>`}
    </li>`)}</ul>` : ''}
    ${job.status === 'completed' && !reviewedByMe ? reviewForm(job) : ''}
  </section>`;
}

export function renderChat(state, chatId, query = {}, now = new Date().toISOString()) {
  const chat = state.chats.find((c) => c.id === chatId);
  const me = actorId(state);
  if (!chat || (me !== chat.employerId && me !== chat.userId)) return String(notFound('แชทนี้'));

  const otherId = me === chat.employerId ? chat.userId : chat.employerId;
  const other = state.people[otherId];
  const blocked = isBlocked(state, me, otherId);
  const iBlocked = state.blocks.some(([a, b]) => a === me && b === otherId);
  const jobs = state.jobs.filter((j) => j.employerId === chat.employerId && j.userId === chat.userId).reverse();
  const reporting = query.report === '1';

  const messageItems = chat.messages.map((m, i) => html`<li class="${m.fromId === me ? 'mine' : ''}">
    ${reporting ? html`<label><input type="checkbox" name="messageIndexes" value="${i}"><span>${m.text}</span></label>` : m.text}
    <time datetime="${m.at}">${fmtDateTime(m.at)}</time>
  </li>`);

  return String(html`
    <p class="muted"><a href="#/chats">แชททั้งหมด</a></p>
    <div class="person-head">${avatar(other, 'lg')}<h1><a href="#/profile/${otherId}">${other?.name ?? '-'}</a></h1></div>
    <p class="notice">${ENCRYPTION_NOTICE}</p>

    ${jobs.map((j) => jobPanel(state, j, me, now))}

    ${reporting
      ? html`<form data-action="report" data-target-id="${otherId}" data-chat-id="${chat.id}">
          <p>เลือกข้อความที่ต้องการแนบไปกับรายงาน ระบบอ่านแชทเองไม่ได้ จึงส่งเฉพาะข้อความที่คุณเลือก</p>
          <ul class="messages">${messageItems}</ul>
          <div class="row"><button class="btn" type="submit">ส่งรายงาน</button><a class="btn secondary" href="#/chat/${chat.id}">ยกเลิก</a></div>
        </form>`
      : html`<ul class="messages">${messageItems}</ul>
        ${chat.messages.length === 0 ? html`<p class="muted">ยังไม่มีข้อความ เริ่มทักทายและคุยรายละเอียดงานได้เลย</p>` : ''}
        ${blocked
          ? html`<p class="notice">${iBlocked ? 'คุณบล็อกผู้ใช้นี้แล้ว' : 'อีกฝ่ายบล็อกคุณ จึงส่งข้อความไม่ได้'}</p>`
          : html`<form data-action="sendMessage" data-chat-id="${chat.id}" class="send">
              <label class="visually-hidden" for="msg">ข้อความ</label>
              <input id="msg" type="text" name="text" required autocomplete="off" placeholder="พิมพ์ข้อความ">
              <button class="btn" type="submit">ส่ง</button>
            </form>`}`}

    <div class="row chat-tools">
      ${reporting ? '' : html`<a class="btn secondary" href="#/chat/${chat.id}?report=1">รายงาน</a>`}
      ${iBlocked ? '' : html`<button class="btn danger" type="button" data-action="block" data-other-id="${otherId}">บล็อก</button>`}
      <button class="btn secondary" type="button" data-action="advanceDays" data-days="14" data-from-offset="${state.clockOffsetDays ?? 0}" title="ใช้ตอนสาธิตเท่านั้น">ข้ามเวลา 14 วัน</button>
    </div>
  `);
}

export function renderChatList(state, now = new Date().toISOString()) {
  const me = actorId(state);
  const chats = state.chats.filter((c) => c.employerId === me || c.userId === me);
  return String(html`
    <h1>แชท</h1>
    ${chats.length === 0
      ? html`<p class="lede">ยังไม่มีแชท ${state.role === 'employer' ? 'เปิดโปรไฟล์ผู้สมัครแล้วกด "ทักแชท"' : 'เมื่อนายจ้างทักมาจะขึ้นที่นี่'}</p>`
      : html`<ul class="entry-list">${chats.map((c) => {
        const other = state.people[c.employerId === me ? c.userId : c.employerId];
        const last = c.messages.at(-1);
        const open = state.jobs.filter((j) => j.employerId === c.employerId && j.userId === c.userId && nextActions(j, me).length).length;
        return html`<li class="with-avatar">${avatar(other, 'lg')}<div>
          <a class="title" href="#/chat/${c.id}">${other?.name ?? '-'}</a>
          <span class="muted">${last ? last.text : 'ยังไม่มีข้อความ'}</span>
          ${open ? html`<span><span class="badge priority">รอคุณดำเนินการ ${open} งาน</span></span>` : ''}
        </div></li>`;
      })}</ul>`}
  `);
}

export function renderNotifications(state, now = new Date().toISOString()) {
  return String(html`
    <h1>การแจ้งเตือน</h1>
    <p class="lede">ในต้นแบบนี้ แสดงข้อความที่ระบบส่งถึงผู้ปกครองและรายงานที่ส่งถึงทีมงาน เพื่อให้เห็นว่าเกิดอะไรขึ้นบ้าง</p>
    <h2>ถึงผู้ปกครอง</h2>
    ${state.notifications.length
      ? html`<ul class="entry-list">${[...state.notifications].reverse().map((n) => html`<li>
          <strong>${n.text}</strong>
          <span class="muted">ผู้ปกครองของ ${state.people[n.to.replace('guardian:', '')]?.name ?? '-'}, ${fmtDateTime(n.at)}</span></li>`)}</ul>`
      : html`<p class="muted">ยังไม่มี ผู้ปกครองจะได้รับแจ้งทุกครั้งที่ผู้ใช้อายุต่ำกว่า 20 ปีกดรับงาน</p>`}
    <h2>รายงานถึงทีมงาน</h2>
    ${state.reports.length
      ? html`<ul class="entry-list">${[...state.reports].reverse().map((r) => html`<li>
          <strong>${state.people[r.byId]?.name ?? '-'} รายงาน ${state.people[r.targetId]?.name ?? '-'}</strong>
          <span class="muted">แนบ ${r.messages.length} ข้อความ, ${fmtDateTime(r.at)}</span></li>`)}</ul>`
      : html`<p class="muted">ยังไม่มีรายงาน</p>`}
  `);
}

export const routes = {
  chats: (state, _path, _query, now) => renderChatList(state, now),
  chat: (state, [id], query, now) => renderChat(state, id, query, now),
  notifications: (state, _path, _query, now) => renderNotifications(state, now),
};

// Mock chat with the two-sided hire flow, reviews, disputes, report/block; chat list; notifications.

import { html } from '../html.js';
import { fmtDateTime, avatar, back, notFound, reviewAnswers } from '../format.js';
import { REVIEW_FORMS, formRoleFor, MAX_COMMENT } from '../../domain/review.js';
import { me, personOf, isBlocked, iBlocked, chatsOf, otherPartyId, jobsBetween, myNotifications } from '../../selectors.js';
import { nextActions, daysLeft, ACTION_LABEL, STATUS_LABEL } from '../../domain/hire.js';
import { paymentState, canPay, breakdown, fmtBaht, mockPayPayload, PAY_LABEL, waitingForWork } from '../../domain/payment.js';
import { qrSvg } from '../qr.js';

const STEPS = ['ยืนยันจ้าง', 'รับงาน', 'ส่งงานแล้ว', 'ปิดงาน', 'ยืนยันปิดงาน'];
// Steps finished and the step now waiting (null = none) per status.
const PROGRESS = {
  offered: [1, 1], accepted: [2, 2], submitted: [3, 3], closed: [4, 4], completed: [5, null],
  declined: [1, null], auto_closed: [3, null], disputed: [3, null],
};
export const E2E_NOTICE = 'ข้อความเก็บในระบบและเห็นเฉพาะคู่สนทนา ส่งแล้วแก้ไม่ได้ ใช้เป็นหลักฐานได้เมื่อมีการรายงาน การคุยหรือจ่ายเงินนอกแพลตฟอร์มไม่อยู่ในความรับผิดชอบของระบบ';

function stepper(status) {
  const [done, current] = PROGRESS[status];
  const skipped = ['auto_closed', 'disputed', 'declined'].includes(status);
  return html`<ol class="stepper" aria-label="ขั้นตอนการจ้าง">${STEPS.map((label, i) => {
    const cls = i < done ? 'done' : i === current ? 'current' : skipped && i === done ? 'skipped' : '';
    return html`<li class="${cls}" ${i === current ? html`aria-current="step"` : ''}><span class="dot">${i < done ? '✓' : i + 1}</span><span class="step-label">${label}</span></li>`;
  })}</ol>`;
}

// The employer gets the "worker" form, the worker gets the "employer" form; both can add their own words.
function reviewForm(job, uid) {
  const role = formRoleFor(job, uid);
  const form = REVIEW_FORMS[role];
  return html`<form class="review-form ${role}" data-action="review" data-job-id="${job.id}"><strong>${form.title}</strong>
    ${form.questions.map(([k, q]) => html`<fieldset><legend>${q}</legend>
      <label class="radio"><input type="radio" name="${k}" value="yes" required> ใช่</label>
      <label class="radio"><input type="radio" name="${k}" value="no"> ไม่</label></fieldset>`)}
    <label for="review-comment-${job.id}">เขียนรีวิวเพิ่มเติม (ไม่บังคับ)</label>
    <textarea id="review-comment-${job.id}" name="comment" rows="3" maxlength="${MAX_COMMENT}" placeholder="${form.placeholder}"></textarea>
    <p class="muted small">รีวิวจะแสดงในโปรไฟล์ของอีกฝ่าย ห้ามใส่เบอร์โทร ที่อยู่ หรือข้อมูลส่วนตัว</p>
    <button class="btn primary" type="submit">ส่งรีวิว</button></form>`;
}

// Mock escrow: amount, state, and (for the employer, once the worker accepted) a mock QR + pay button.
function paymentBox(state, job) {
  const st = paymentState(job);
  if (st === 'none') return '';
  const b = breakdown(job.amount);
  return html`<div class="pay-box ${st}">
    <div class="row between wrap"><strong>ค่าจ้าง ${fmtBaht(job.amount)}</strong><span class="chip ${st === 'released' ? 'done' : st === 'unpaid' ? '' : 'doing'}">${PAY_LABEL[st]}</span></div>
    <p class="muted small">ระบบจำลอง: ยังไม่มีการตัดเงินจริง · ค่าธรรมเนียมช่วงนำร่อง ${fmtBaht(b.fee)} · ผู้รับงานได้ ${fmtBaht(b.toWorker)}</p>
    ${canPay(job, state.session) ? html`<div class="pay-qr"><div class="qr-box">${qrSvg(mockPayPayload(job), 'QR จำลองสำหรับชำระค่าจ้าง')}</div>
      <div><p class="small">สแกนจ่ายไม่ได้จริง (QR จำลอง) กดปุ่มเพื่อจำลองการชำระ เงินจะถูกถือไว้จนปิดงาน</p>
      <button class="btn primary" type="button" data-action="payJob" data-job-id="${job.id}">ชำระค่าจ้าง (จำลอง)</button></div></div>` : ''}
    ${job.payment?.ref ? html`<p class="muted small">เลขอ้างอิง ${job.payment.ref}</p>` : ''}
    ${waitingForWork(job) && state.session === job.employerId ? html`<p class="muted small">ชำระได้หลังผู้รับงานส่งงานแล้ว</p>` : ''}
    ${waitingForWork(job) && state.session === job.userId ? html`<p class="muted small">ผู้จ้างจะชำระเข้าระบบหลังคุณส่งงาน ระบบถือเงินไว้จนปิดงานแล้วโอนให้คุณ</p>` : ''}
  </div>`;
}

function jobCard(state, job, now) {
  const uid = state.session;
  const actions = nextActions(job, uid);
  const left = daysLeft(job, now);
  const reviews = state.reviews.filter((r) => r.jobId === job.id);
  return html`<div class="job-card">
    <div class="row between wrap"><strong>${job.title}</strong><span class="status ${job.status}">${STATUS_LABEL[job.status]}</span></div>
    ${stepper(job.status)}
    ${paymentBox(state, job)}
    ${left !== null ? html`<p class="countdown">นายจ้างมีเวลายืนยันอีก ${left} วัน<span class="muted">ถ้าไม่ตอบ งานจะปิดอัตโนมัติเป็น "${STATUS_LABEL.auto_closed}"</span></p>` : ''}
    ${job.status === 'auto_closed' ? html`<p class="muted small">นับเป็นข้อมูลลบต่อเครดิตนายจ้าง ทั้งสองฝ่ายกดโต้แย้งได้ ทีมงานจะตัดสิน</p>` : ''}
    ${actions.length ? html`<div class="row wrap">${actions.map((a) => html`<button type="button"
      class="btn ${a === 'decline' || a === 'dispute' ? 'warn' : 'primary'}" data-action="jobAction" data-job-id="${job.id}" data-step="${a}" data-from="${job.status}">${ACTION_LABEL[a]}</button>`)}</div>` : ''}
    ${reviews.length || job.status === 'completed' ? html`<div class="reviews-box">
      ${reviews.map((r) => html`<div class="review"><div class="row between wrap"><span>${personOf(state, r.fromId)?.name ?? '-'} รีวิวแล้ว</span>
        ${r.status === 'disputed' ? html`<span class="badge warn">อยู่ระหว่างโต้แย้ง</span>` : html`<button class="linkish" type="button" data-action="disputeReview" data-review-id="${r.id}">โต้แย้ง</button>`}</div>
        ${reviewAnswers(r)}</div>`)}
      ${job.status === 'completed' && !reviews.some((r) => r.fromId === uid) ? reviewForm(job, uid) : ''}</div>` : ''}
  </div>`;
}

export function renderChat(state, chatId, query = {}, now) {
  const chat = state.chats.find((c) => c.id === chatId);
  const uid = state.session;
  if (!chat || (uid !== chat.employerId && uid !== chat.userId)) return String(notFound('แชทนี้'));
  const otherId = otherPartyId(chat, uid);
  const other = personOf(state, otherId);
  const blocked = isBlocked(state, uid, otherId);
  const reporting = query.report === '1';
  const jobs = jobsBetween(state, chat.employerId, chat.userId).slice().reverse();

  const items = chat.messages.map((m, i) => html`<li class="msg ${m.fromId === uid ? 'me' : 'them'}">
    ${reporting ? html`<label class="pick"><span class="sr">แนบข้อความนี้</span><input type="checkbox" name="messageIndexes" value="${i}"></label>` : ''}
    <div class="bubble"><p>${m.text}</p><time datetime="${m.at}">${fmtDateTime(m.at)}</time></div></li>`);

  return String(html`
    <header class="hero chat-hero">${back('#/chats', 'แชททั้งหมด')}
      <div class="chat-head"><a class="row who" href="#/profile/${otherId}">${avatar(other, 'md')}<span><span class="eyebrow">${otherId === chat.employerId ? 'ผู้จ้าง' : 'ผู้รับงาน'}</span><strong>${other?.name ?? '-'}</strong></span></a></div>
    </header>
    <p class="e2e-notice">${E2E_NOTICE}</p>
    <div class="chat-layout">
      <section class="thread" aria-label="ข้อความ">
        ${reporting ? html`<form class="report-form" data-action="report" data-target-id="${otherId}" data-chat-id="${chat.id}">
            <p class="notice">เลือกข้อความที่จะแนบไปกับรายงาน ระบบอ่านแชทเองไม่ได้ จึงส่งเฉพาะข้อความที่คุณเลือก</p>
            <ul class="messages">${items}</ul>
            <div class="row wrap"><button class="btn warn" type="submit">ส่งรายงาน</button><a class="btn ghost" href="#/chat/${chat.id}">ยกเลิก</a></div></form>`
          : html`<ul class="messages">${items.length ? items : html`<li class="msg sys"><div class="bubble">ยังไม่มีข้อความ เริ่มทักทายและคุยรายละเอียดงานได้เลย</div></li>`}</ul>
            ${blocked ? html`<p class="notice warn">${iBlocked(state, uid, otherId) ? 'คุณบล็อกผู้ใช้นี้แล้ว' : 'อีกฝ่ายบล็อกคุณ จึงส่งข้อความไม่ได้'}</p>`
              : html`<form class="send-form" data-action="sendMessage" data-chat-id="${chat.id}"><label class="sr" for="msg">ข้อความ</label>
                  <input id="msg" name="text" required autocomplete="off" placeholder="พิมพ์ข้อความ"><button class="btn primary" type="submit">ส่ง</button></form>`}
            <div class="row wrap safety"><a class="btn small ghost" href="#/chat/${chat.id}?report=1">รายงาน</a>
              ${iBlocked(state, uid, otherId) ? '' : html`<button class="btn small warn" type="button" data-action="block" data-other-id="${otherId}">บล็อก</button>`}</div>`}
      </section>
      <aside class="hire-panel"><h2>การจ้างงาน</h2>
        ${jobs.length ? jobs.map((j) => jobCard(state, j, now)) : html`<p class="muted">ยังไม่มีงานระหว่างกัน ${uid === chat.employerId ? 'กด "ยืนยันจ้าง" ได้ที่โปรไฟล์ของอีกฝ่าย' : 'เมื่ออีกฝ่ายยืนยันจ้าง งานจะขึ้นที่นี่'}</p>`}
      </aside>
    </div>`);
}

// ?as=employer lists only chats where I am the one hiring (the sidebar's employer menu links here).
export function renderChatList(state, query = {}) {
  const uid = state.session;
  const hiring = query.as === 'employer';
  const chats = chatsOf(state, uid).filter((c) => !hiring || c.employerId === uid);
  return String(html`
    <header class="hero"><p class="eyebrow">${hiring ? 'เมนูนายจ้าง' : 'งานและแชท'}</p><h1>${hiring ? 'งานที่ฉันจ้าง' : 'แชท'}</h1><p class="lede">คุยรายละเอียดงานและยืนยันการจ้างในระบบ</p>
      <nav class="tabs" aria-label="กรองแชท"><a href="#/chats" ${hiring ? '' : html`aria-current="page"`}>ทั้งหมด</a><a href="#/chats?as=employer" ${hiring ? html`aria-current="page"` : ''}>ที่ฉันจ้าง</a></nav></header>
    ${chats.length === 0 ? html`<p class="empty">ยังไม่มีแชท ${hiring ? 'ค้นหาคนเก่งแล้วกด "ทักแชท" ที่โปรไฟล์' : 'เมื่อมีคนทักมาจะขึ้นที่นี่'}</p>`
      : html`<ul class="chat-list">${chats.map((c) => {
        const o = personOf(state, otherPartyId(c, uid));
        const last = c.messages.at(-1);
        const waiting = jobsBetween(state, c.employerId, c.userId).filter((j) => nextActions(j, uid).length).length;
        return html`<li><a class="card chat-row" href="#/chat/${c.id}">${avatar(o, 'md')}
          <span class="grow"><strong>${o?.name ?? '-'}</strong><p class="clip muted small">${last ? last.text : 'ยังไม่มีข้อความ'}</p></span>
          ${waiting ? html`<span class="badge new">รอคุณ ${waiting} งาน</span>` : ''}</a></li>`;
      })}</ul>`}`);
}

export function renderNotifications(state) {
  const uid = state.session;
  const notes = myNotifications(state, uid).slice().reverse();
  return String(html`
    <header class="hero"><p class="eyebrow">การแจ้งเตือน</p><h1>การแจ้งเตือน</h1>
      <p class="lede">ความเคลื่อนไหวของงานและรีวิว รวมถึงสำเนาข้อความที่ส่งถึงผู้ปกครอง (จำลอง)</p></header>
    ${notes.length === 0 ? html`<p class="empty">ยังไม่มีการแจ้งเตือน</p>`
      : html`<ul class="notes">${notes.map((n) => html`<li class="card note">
        <div class="row between wrap">${n.to.startsWith('guardian:') ? html`<span class="badge">ถึงผู้ปกครอง</span>` : n.read ? html`<span class="muted small">อ่านแล้ว</span>` : html`<span class="badge new">ใหม่</span>`}
          <span class="muted small">${fmtDateTime(n.at)}</span></div><p>${n.text}</p></li>`)}</ul>`}`);
}

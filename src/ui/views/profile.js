// User and employer profiles: portfolio, hire history, transparent credit, and contact/hire/report controls.

import { html } from '../html.js';
import { fmtDate, scoreStamp, notFound, avatar, REVIEW_QUESTIONS, VERIFICATION_LABEL } from '../format.js';
import { computeCredit } from '../../domain/credit.js';
import { bestGrade, isComplete } from '../../domain/workshop.js';
import { STATUS_LABEL } from '../../domain/hire.js';
import { actorId, userEligibility, isBlocked } from '../../store.js';

const BAD_STATUS = new Set(['auto_closed', 'disputed', 'declined']);

function completedWork(state, userId) {
  return state.submissions
    .filter((s) => s.userId === userId)
    .map((s) => {
      const workshop = state.workshops.find((w) => w.id === s.workshopId);
      const cohort = workshop?.cohorts.find((c) => c.id === s.cohortId);
      return { s, workshop, done: Boolean(cohort && isComplete(s, cohort)), best: bestGrade(s) };
    })
    .filter((x) => x.workshop && x.done);
}

function creditPanel(state, person) {
  const credit = computeCredit(person.id, state);
  const reviews = state.reviews.filter((r) => r.toId === person.id && r.status !== 'removed');
  const me = actorId(state);

  if (credit.isNew) {
    const work = person.kind === 'user' ? completedWork(state, person.id) : [];
    return html`<aside class="panel">
      <h2>เครดิต</h2>
      <p><span class="badge new">${person.kind === 'user' ? 'ผู้ใช้ใหม่' : 'ยังไม่มีรีวิว'}</span></p>
      ${person.kind === 'user'
        ? html`<p class="muted">ยังไม่มีรีวิวจากการจ้างงาน ดูคะแนน workshop เป็นสัญญาณหลักแทน</p>
          <ul class="credit-method">${work.map((x) => html`<li>${x.workshop.title}: ${x.best} คะแนน (ประเมินโดย AI)</li>`)}</ul>`
        : html`<p class="muted">เครดิตจะขึ้นหลังมีผู้ใช้รีวิวหรือมีงานที่ปิดแล้ว</p>`}
    </aside>`;
  }

  return html`<aside class="panel">
    <h2>เครดิต</h2>
    <p class="row"><span class="credit-score"><span class="score"><b>${credit.score}</b><small>จาก 100</small></span></span></p>
    ${credit.breakdown ? html`<div class="stack">${REVIEW_QUESTIONS.map(([key, q]) => html`
      <div><div class="q"><span>${q}</span><span>ใช่ ${credit.breakdown[key]}%</span></div>
      <div class="meter"><span style="width:${credit.breakdown[key]}%"></span></div></div>`)}</div>` : ''}
    <h3>วิธีคิดเครดิต</h3>
    <ul class="credit-method">${credit.explanation.map((line) => html`<li>${line}</li>`)}</ul>
    ${reviews.length ? html`
      <h3>รีวิวที่ได้รับ</h3>
      <ul class="credit-method">${reviews.map((r) => html`<li>
        ${state.people[r.fromId]?.name ?? 'ผู้ใช้ที่ลบบัญชีแล้ว'}: ${REVIEW_QUESTIONS.filter(([k]) => r.answers[k]).length}/3 ข้อตอบว่าใช่
        ${r.status === 'disputed' ? html`<span class="badge warn">อยู่ระหว่างโต้แย้ง</span>`
          : (me === r.fromId || me === r.toId)
            ? html`<button class="linklike" type="button" data-action="disputeReview" data-review-id="${r.id}">โต้แย้ง</button>` : ''}
      </li>`)}</ul>` : ''}
  </aside>`;
}

function historyList(state, person) {
  const key = person.kind === 'user' ? 'userId' : 'employerId';
  const otherKey = person.kind === 'user' ? 'employerId' : 'userId';
  const jobs = state.jobs.filter((j) => j[key] === person.id && j.status !== 'offered');
  if (!jobs.length) return html`<p class="muted">ยังไม่มีประวัติการจ้าง</p>`;
  return html`<ul class="entry-list">${jobs.map((j) => {
    const other = state.people[j[otherKey]];
    return html`<li>
      <strong>${j.title}</strong>
      <span class="row muted"><a href="#/profile/${other?.id ?? ''}">${other?.name ?? '-'}</a>
        <span>${fmtDate(j.history[0].at)}</span></span>
      <span class="job-status ${BAD_STATUS.has(j.status) ? 'bad' : ''}">${STATUS_LABEL[j.status]}</span>
    </li>`;
  })}</ul>`;
}

function contactControls(state, person, now) {
  const me = actorId(state);
  if (me === person.id) return '';
  const safety = html`<div class="row" style="margin-top:12px">
    <button class="btn secondary" type="button" data-action="report" data-target-id="${person.id}">รายงาน</button>
    ${isBlocked(state, me, person.id)
      ? html`<span class="badge warn">บล็อกแล้ว</span>`
      : html`<button class="btn danger" type="button" data-action="block" data-other-id="${person.id}">บล็อก</button>`}
  </div>`;

  if (state.role !== 'employer' || person.kind !== 'user') return html`<div class="panel">${safety}</div>`;
  if (!state.people[me].verified) {
    return html`<div class="panel"><p>ต้องยืนยันตัวตนนายจ้างก่อนจึงทักแชทหรือจ้างงานได้ ทีมงานกำลังตรวจเอกสารของคุณ</p>${safety}</div>`;
  }
  const elig = userEligibility(state, person.id, now);
  if (!elig.canChat || !elig.canAcceptJobs) {
    return html`<div class="panel"><p>ผู้ใช้อายุต่ำกว่า 18 ปี ดูผลงานได้อย่างเดียว</p>${safety}</div>`;
  }
  return html`<div class="panel">
    <h2>ติดต่อและจ้างงาน</h2>
    <div class="row"><button class="btn secondary" type="button" data-action="startChat" data-user-id="${person.id}">ทักแชท</button></div>
    <form data-action="hire" data-user-id="${person.id}" class="stack" style="margin-top:12px">
      <label class="field-label" for="hire-title">งานที่จะจ้าง</label>
      <input id="hire-title" type="text" name="title" required placeholder="เช่น ออกแบบโปสเตอร์งานเปิดร้าน">
      <div class="row"><button class="btn" type="submit">ยืนยันจ้าง</button>
        <span class="muted">ผู้ใช้ต้องกดรับงานก่อน งานจึงเริ่ม</span></div>
    </form>
    ${safety}
  </div>`;
}

function userProfile(state, person, now) {
  const elig = userEligibility(state, person.id, now);
  const work = completedWork(state, person.id);
  return html`
    <div class="person-head">${avatar(person, 'xl')}<h1>${person.name}</h1></div>
    <p class="row"><span class="badge verified">ยืนยันอายุด้วยบัตรประชาชนแล้ว</span>
      ${elig.needsGuardian ? html`<span class="badge">${person.guardianVerified ? 'ผู้ปกครองยืนยันแล้ว' : 'รอผู้ปกครองยืนยัน'}</span>` : ''}</p>
    <p class="lede">${person.bio}</p>
    <div class="profile">
      <div>
        <h2>ผลงาน</h2>
        ${work.length ? html`<ul class="entry-list">${work.map((x) => html`<li>
          <a class="title" href="#/workshops/${x.workshop.id}">${x.workshop.title}</a>
          <span class="row muted"><span>${x.workshop.track}</span><span>ส่ง ${x.s.versions.length} ฉบับ</span></span>
          ${scoreStamp(x.best)}
        </li>`)}</ul>` : html`<p class="muted">ยังไม่มี workshop ที่ทำเสร็จ</p>`}
        <h2>ประวัติการจ้าง</h2>
        ${historyList(state, person)}
        ${contactControls(state, person, now)}
      </div>
      ${creditPanel(state, person)}
    </div>`;
}

function employerProfile(state, person, now) {
  return html`
    <div class="person-head">${avatar(person, 'xl')}<h1>${person.name}</h1></div>
    <p class="row"><span class="badge ${person.verification === 'pending' ? 'pending' : 'verified'}">${VERIFICATION_LABEL[person.verification]}</span></p>
    <p class="lede">${person.about}</p>
    <div class="profile">
      <div>
        <h2>ประวัติการจ้าง</h2>
        ${historyList(state, person)}
        ${contactControls(state, person, now)}
      </div>
      ${creditPanel(state, person)}
    </div>`;
}

export function renderProfile(state, personId, now = new Date().toISOString()) {
  const person = state.people[personId];
  if (!person) return String(notFound('โปรไฟล์นี้'));
  return String(person.kind === 'user' ? userProfile(state, person, now) : employerProfile(state, person, now));
}

export const routes = {
  profile: (state, [id], _query, now) => renderProfile(state, id ?? actorId(state), now),
};

// Profiles: portfolio, hire history, transparent credit with method, reviews, contact/hire, report/block.

import { html } from '../html.js';
import { fmtDate, avatar, aiLabel, scoreBox, notFound, verificationBadge, REVIEW_QUESTIONS, arrow } from '../format.js';
import { me, personOf, eligibilityOf, creditOf, isBlocked, iBlocked, isVerified } from '../../selectors.js';
import { bestGrade, isComplete } from '../../domain/workshop.js';
import { STATUS_LABEL } from '../../domain/hire.js';
import { skillGraphPanel, profileFieldOf, assessedFields } from './skills.js';
import { fieldById } from '../../data/skills/fields.js';

// Skill graph next to the portfolio, with a switcher for every assessed field.
// Others don't see it when the owner hid it; the owner always does, with a note.
function skillSection(state, p, requestedField) {
  const fields = assessedFields(state, p.id);
  if (!fields.length) return '';
  const fieldId = fields.includes(requestedField) ? requestedField : profileFieldOf(state, p.id);
  const own = state.session === p.id;
  const hidden = Boolean(state.skillPrefs?.[p.id]?.hideGraph);
  if (hidden && !own) return '';
  return html`${hidden ? html`<p class="notice warn">กราฟทักษะนี้ซ่อนจากนายจ้างอยู่ เห็นเฉพาะคุณ</p>` : ''}
    ${fields.length > 1 ? html`<div class="row wrap field-switch">${fields.map((f) => html`<a class="chip ${f === fieldId ? 'sponsor' : ''}" href="#/profile/${p.id}?field=${f}">${fieldById(f).name}</a>`)}</div>` : ''}
    ${skillGraphPanel(state, p.id, fieldId, { forViewer: !own })}`;
}

function portfolio(state, uid) {
  const items = state.submissions.filter((s) => s.userId === uid).map((s) => {
    const w = state.workshops.find((x) => x.id === s.workshopId);
    const c = w?.cohorts.find((x) => x.id === s.cohortId);
    return { s, w, done: Boolean(c && isComplete(s, c)) };
  }).filter((x) => x.w);
  const done = items.filter((x) => x.done);
  const doing = items.filter((x) => !x.done);
  return html`<div class="panel"><h2>ผลงานในพอร์ต</h2>
    ${done.length ? html`<ul class="portfolio">${done.map(({ s, w }) => html`<li><a class="port-card" href="#/workshops/${w.id}">
      <span class="ws-track">${w.track}</span><strong>${w.title}</strong>
      <div class="row wrap">${scoreBox(bestGrade(s))}${aiLabel()}<span class="muted small">ส่ง ${s.versions.length} ฉบับ</span></div></a></li>`)}</ul>`
      : html`<p class="empty">ยังไม่มีเวิร์กช็อปที่ทำจบ</p>`}
    ${doing.length && state.session === uid ? html`<h3>กำลังทำ</h3><ul class="plain">${doing.map(({ s, w }) => html`<li><a href="#/workshops/${w.id}">${w.title}</a> <span class="muted small">ส่งแล้ว ${s.versions.length} ฉบับ</span></li>`)}</ul>` : ''}
  </div>`;
}

function history(state, p) {
  const key = p.kind === 'user' ? 'userId' : 'employerId';
  const otherKey = p.kind === 'user' ? 'employerId' : 'userId';
  const jobs = state.jobs.filter((j) => j[key] === p.id && j.status !== 'offered');
  return html`<div class="panel"><h2>ประวัติการจ้าง</h2>
    ${jobs.length ? html`<ul class="jobs">${jobs.map((j) => {
      const o = personOf(state, j[otherKey]);
      return html`<li class="job-row"><span><strong>${j.title}</strong><br><span class="muted small"><a href="#/profile/${o?.id ?? ''}">${o?.name ?? '-'}</a> · ${fmtDate(j.history[0].at)}</span></span>
        <span class="status ${j.status}">${STATUS_LABEL[j.status]}</span></li>`;
    })}</ul>` : html`<p class="empty">ยังไม่มีประวัติการจ้าง</p>`}</div>`;
}

function creditPanel(state, p) {
  const c = creditOf(state, p.id);
  const reviews = state.reviews.filter((r) => r.toId === p.id && r.status !== 'removed');
  const work = p.kind === 'user' ? state.submissions.filter((s) => s.userId === p.id && bestGrade(s) !== null) : [];
  return html`<div class="panel credit"><h2>เครดิต</h2>
    ${c.isNew ? html`<div class="fallback"><span class="badge new">${p.kind === 'user' ? 'ผู้ใช้ใหม่' : 'ยังไม่มีรีวิว'}</span>
        <span class="muted small">${p.kind === 'user' ? 'ยังไม่มีรีวิวจากการจ้างงาน ใช้คะแนนเวิร์กช็อปเป็นสัญญาณหลักแทน' : 'เครดิตจะขึ้นหลังมีรีวิวหรือมีงานที่ปิดแล้ว'}</span></div>
        ${work.length ? html`<ul class="plain">${work.map((s) => html`<li>${state.workshops.find((w) => w.id === s.workshopId)?.title}: ${bestGrade(s)}/100 (ประเมินโดย AI)</li>`)}</ul>` : ''}`
      : html`<div class="credit-score">${scoreBox(c.score, true)}</div>
        <ul class="breakdown">${REVIEW_QUESTIONS.map(([k, q]) => html`<li><div class="crit-row"><span class="small">${q}</span><span class="num small">ใช่ ${c.breakdown[k]}%</span></div>
          <div class="bar"><span style="width:${c.breakdown[k]}%"></span></div></li>`)}</ul>`}
    <details class="how" ${c.isNew ? '' : 'open'}><summary>วิธีคิดเครดิต</summary><ul>${c.explanation.map((l) => html`<li>${l}</li>`)}</ul></details>
    ${reviews.length ? html`<h3>รีวิวที่ได้รับ</h3><ul class="reviews">${reviews.map((r) => html`<li class="review">
      <div class="row between wrap"><a href="#/profile/${r.fromId}">${personOf(state, r.fromId)?.name ?? 'ผู้ใช้ที่ลบบัญชีแล้ว'}</a>
        ${r.status === 'disputed' ? html`<span class="badge warn">อยู่ระหว่างโต้แย้ง</span>`
          : (state.session === r.fromId || state.session === r.toId) ? html`<button class="linkish" type="button" data-action="disputeReview" data-review-id="${r.id}">โต้แย้ง</button>` : ''}</div>
      <ul class="answers">${REVIEW_QUESTIONS.map(([k, q]) => html`<li class="${r.answers[k] ? 'yes' : 'no'}">${r.answers[k] ? '✓' : '✗'} ${q}</li>`)}</ul></li>`)}</ul>` : ''}
  </div>`;
}

function bioEditor(state, p) {
  if (state.session !== p.id) return '';
  const val = p.kind === 'user' ? (p.bio ?? '') : (p.about ?? '');
  return html`<div class="panel"><h2>แนะนำตัว</h2>
    <form class="inline-form" data-real="update-bio">
      <label class="sr" for="bio-input">แนะนำตัว</label>
      <input id="bio-input" name="bio" maxlength="300" value="${val === 'บัญชีจริง' ? '' : val}" placeholder="${p.kind === 'user' ? 'แนะนำตัวสั้นๆ เช่น กำลังเรียนสายไหน สนใจงานอะไร' : 'แนะนำร้านหรือบริษัทสั้นๆ'}">
      <button class="btn primary small" type="submit">บันทึก</button>
    </form></div>`;
}

function contactBox(state, p, now) {
  const viewer = me(state);
  if (viewer.kind !== 'employer' || p.kind !== 'user') return '';
  if (isBlocked(state, viewer.id, p.id)) return html`<div class="hire-box"><p class="muted">มีการบล็อกระหว่างสองบัญชีนี้ จึงติดต่อกันไม่ได้</p></div>`;
  if (!isVerified(state, viewer.id, now)) {
    return html`<div class="hire-box"><p class="notice warn">ต้องยืนยันตัวตนนายจ้างก่อนจึงทักแชทหรือจ้างงานได้ ทีมงานกำลังตรวจเอกสารของคุณ</p></div>`;
  }
  const e = eligibilityOf(state, p.id, now);
  if (!e.canChat || !e.canAcceptJobs) {
    const why = e.needsGuardian && !p.guardianVerified ? 'ผู้ใช้นี้รอผู้ปกครองยืนยัน จึงยังติดต่อและรับงานไม่ได้' : 'ผู้ใช้อายุต่ำกว่า 18 ปี ดูผลงานได้อย่างเดียว';
    return html`<div class="hire-box"><p class="muted">${why}</p></div>`;
  }
  return html`<div class="hire-box"><h2>ติดต่อและจ้างงาน</h2>
    <div class="row wrap"><button class="btn" type="button" data-action="startChat" data-user-id="${p.id}">ทักแชท</button></div>
    <form class="inline-form" data-action="hire" data-user-id="${p.id}">
      <label class="sr" for="hire-title">งานที่จะจ้าง</label>
      <input id="hire-title" name="title" required placeholder="งานที่จะจ้าง เช่น ออกแบบโปสเตอร์งานเปิดร้าน">
      <button class="btn primary" type="submit">ยืนยันจ้าง ${arrow()}</button>
    </form><p class="muted small">ผู้ใช้ต้องกดรับงานก่อน งานจึงเริ่ม</p></div>`;
}

function safety(state, p) {
  if (state.session === p.id) return '';
  return html`<div class="row wrap safety">
    <button class="btn small ghost" type="button" data-action="report" data-target-id="${p.id}">รายงาน</button>
    ${iBlocked(state, state.session, p.id) ? html`<span class="badge warn">บล็อกแล้ว</span>` : html`<button class="btn small warn" type="button" data-action="block" data-other-id="${p.id}">บล็อก</button>`}
  </div>`;
}

export function renderProfile(state, id, now, fieldId = null) {
  const p = personOf(state, id);
  if (!p) return String(notFound('โปรไฟล์นี้'));
  const e = p.kind === 'user' ? eligibilityOf(state, p.id, now) : null;
  const badges = p.kind === 'user'
    ? html`<span class="badge ok">ยืนยันอายุด้วยบัตรประชาชนแล้ว</span>${e.needsGuardian ? html`<span class="badge ${p.guardianVerified ? 'ok' : 'warn'}">${p.guardianVerified ? 'ผู้ปกครองยืนยันแล้ว' : 'รอผู้ปกครองยืนยัน'}</span>` : ''}`
    : verificationBadge(p);
  return String(html`
    <header class="hero"><div class="profile-head">${avatar(p, 'lg')}<div>
      <p class="eyebrow">${p.kind === 'user' ? 'โปรไฟล์ผู้ใช้' : 'โปรไฟล์นายจ้าง'}</p>
      <h1>${p.name}</h1><div class="row wrap">${badges}</div>
      <p class="lede">${p.kind === 'user' ? p.bio : p.about}</p></div></div></header>
    <div class="two-col">
      <div class="col">${bioEditor(state, p)}${contactBox(state, p, now)}${p.kind === 'user' ? skillSection(state, p, fieldId) : ''}${p.kind === 'user' ? portfolio(state, p.id) : ''}${history(state, p)}</div>
      <div class="col">${creditPanel(state, p)}${safety(state, p)}</div>
    </div>`);
}

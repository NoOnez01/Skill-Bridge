// Profiles: portfolio, hire history, transparent credit with method, reviews, contact/hire, report/block.

import { html } from '../html.js';
import { fmtDate, avatar, aiLabel, scoreBox, notFound, verificationBadge, reviewAnswers, arrow } from '../format.js';
import { me, personOf, eligibilityOf, creditOf, isBlocked, iBlocked, isVerified, canEmploy } from '../../selectors.js';
import { bestGrade, isComplete } from '../../domain/workshop.js';
import { STATUS_LABEL } from '../../domain/hire.js';
import { skillGraphPanel, profileFieldOf, assessedFields } from './skills.js';
import { fieldById } from '../../data/skills/fields.js';
import { avatarOf, discoveryOf } from '../avatar-svg.js';
import { competencyPanel, certificatesPanel } from './growth.js';
import { badgesOf } from '../../domain/gamify.js';
import { LETTER_TH } from '../../domain/discovery.js';
import { topLetters, AVATAR_PARTS } from '../../domain/avatar.js';
import { certificateFor } from '../../domain/certificate.js';
import { ageCheckNotice } from './identity.js';
import { REVIEW_FORMS } from '../../domain/review.js';
import { isImageUrl } from '../../domain/profile-images.js';
import { showcaseOf, MAX_ITEMS } from '../../domain/showcase.js';

// Skill graph next to the portfolio, with a switcher for every assessed field.
// Others don't see it when the owner hid it; the owner always does, with a note.
function skillSection(state, p, requestedField) {
  const fields = assessedFields(state, p.id);
  if (!fields.length) return '';
  const fieldId = fields.includes(requestedField) ? requestedField : profileFieldOf(state, p.id);
  const own = state.session === p.id;
  return html`${fields.length > 1 ? html`<div class="row wrap field-switch">${fields.map((f) => html`<a class="chip ${f === fieldId ? 'sponsor' : ''}" href="#/profile/${p.id}?field=${f}">${fieldById(f).name}</a>`)}</div>` : ''}
    ${skillGraphPanel(state, p.id, fieldId, { forViewer: !own })}`;
}

// Work the owner chose to show. The owner gets an add form (title, description, link, picture) and delete buttons.
function showcasePanel(state, p) {
  const own = state.session === p.id;
  const items = showcaseOf(state, p.id);
  if (!own && !items.length) return '';
  return html`<div class="panel" id="showcase"><h2>ผลงานที่อยากโชว์</h2>
    ${items.length ? html`<ul class="showcase">${items.map((x) => html`<li class="showcase-card">
      ${isImageUrl(x.imageUrl) ? html`<img src="${x.imageUrl}" alt="${x.title}" loading="lazy">` : ''}
      <div class="showcase-body"><strong>${x.title}</strong>
        ${x.description ? html`<p class="small">${x.description}</p>` : ''}
        <div class="row wrap">${x.url ? html`<a class="btn small ghost" href="${x.url}" target="_blank" rel="noopener noreferrer nofollow">ดูผลงาน ↗</a>` : ''}
          ${own ? html`<button class="linkish cancel" type="button" data-action="removeShowcase" data-id="${x.id}">ลบ</button>` : ''}</div></div>
    </li>`)}</ul>` : html`<p class="empty">ยังไม่มีผลงานที่เลือกโชว์ เพิ่มงานที่ภูมิใจได้เลย</p>`}
    ${own && items.length < MAX_ITEMS ? html`<details class="showcase-add" ${items.length ? '' : 'open'}><summary>+ เพิ่มผลงาน</summary>
      <form class="stack-form" data-action="addShowcase">
        <label for="sc-title">ชื่อผลงาน</label><input id="sc-title" name="title" required maxlength="120" placeholder="เช่น เว็บร้านกาแฟของเพื่อน">
        <label for="sc-desc">เล่าสั้น ๆ ว่าทำอะไร</label><textarea id="sc-desc" name="description" rows="3" maxlength="1000" placeholder="บทบาทของคุณ เครื่องมือที่ใช้ ผลลัพธ์"></textarea>
        <label for="sc-url">ลิงก์ (ไม่บังคับ)</label><input id="sc-url" name="url" type="url" maxlength="300" placeholder="https://">
        <label for="sc-img">รูปประกอบ (ไม่บังคับ)</label><input id="sc-img" name="file" type="file" accept="image/jpeg,image/png,image/webp">
        <p class="muted small">ระบบย่อรูปและลบข้อมูลตำแหน่ง (GPS) ให้ · ผู้ที่เข้าระบบทุกคนเห็นผลงานนี้</p>
        <div class="actions"><button class="btn primary" type="submit">เพิ่มในพอร์ต</button></div>
      </form></details>` : ''}
  </div>`;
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
      <div class="row wrap">${scoreBox(bestGrade(s))}${aiLabel()}<span class="muted small">ส่ง ${s.versions.length} ฉบับ</span>${certificateFor(state, s.id) ? html`<span class="chip done">🎓 มีเกียรติบัตร</span>` : ''}</div></a></li>`)}</ul>`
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
        ${c.breakdown.map((g) => html`<h3 class="small">${g.label} · ${g.count} รีวิว</h3><ul class="breakdown">${g.rows.map((row) => html`<li><div class="crit-row"><span class="small">${row.question}</span><span class="num small">ใช่ ${row.pct}%</span></div>
          <div class="bar"><span style="width:${row.pct}%"></span></div></li>`)}</ul>`)}`}
    <details class="how" ${c.isNew ? '' : 'open'}><summary>วิธีคิดเครดิต</summary><ul>${c.explanation.map((l) => html`<li>${l}</li>`)}</ul></details>
    ${reviews.length ? html`<h3>รีวิวที่ได้รับ</h3><ul class="reviews">${reviews.map((r) => html`<li class="review">
      <div class="row between wrap"><a href="#/profile/${r.fromId}">${personOf(state, r.fromId)?.name ?? 'ผู้ใช้ที่ลบบัญชีแล้ว'}</a>
        ${r.status === 'disputed' ? html`<span class="badge warn">อยู่ระหว่างโต้แย้ง</span>`
          : (state.session === r.fromId || state.session === r.toId) ? html`<button class="linkish" type="button" data-action="disputeReview" data-review-id="${r.id}">โต้แย้ง</button>` : ''}</div>
      ${REVIEW_FORMS[r.answers?.role] ? html`<span class="muted small">${REVIEW_FORMS[r.answers.role].as}</span>` : ''}
      ${reviewAnswers(r)}</li>`)}</ul>` : ''}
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
  if (p.kind !== 'user' || viewer.id === p.id) return '';
  // Can't hire, but can chat with this person because they can hire: offer chat only.
  if (viewer.kind === 'user' && !canEmploy(state, viewer.id, now)) {
    const mine = eligibilityOf(state, viewer.id, now);
    if (!canEmploy(state, p.id, now) || isBlocked(state, viewer.id, p.id)) return '';
    return mine.canChat
      ? html`<div class="hire-box"><h2>ติดต่อ</h2><button class="btn" type="button" data-action="startChat" data-user-id="${p.id}">ทักแชท</button><p class="muted small">คนนี้จ้างงานได้ คุยรายละเอียดก่อนรับงานได้</p></div>`
      : '';
  }
  if (viewer.kind !== 'user' && viewer.kind !== 'employer') return '';
  if (isBlocked(state, viewer.id, p.id)) return html`<div class="hire-box"><p class="muted">มีการบล็อกระหว่างสองบัญชีนี้ จึงติดต่อกันไม่ได้</p></div>`;
  if (!isVerified(state, viewer.id, now)) {
    return html`<div class="hire-box"><p class="notice warn">ต้องยืนยันตัวตนนายจ้างก่อนจึงทักแชทหรือจ้างงานได้ ทีมงานกำลังตรวจเอกสารของคุณ</p></div>`;
  }
  const e = eligibilityOf(state, p.id, now);
  if (!e.canChat || !e.canAcceptJobs) {
    const why = e.needsAgeCheck ? 'ผู้ใช้นี้ยังไม่ได้ยืนยันอายุด้วยบัตรประชาชน จึงยังรับงานไม่ได้'
      : e.needsGuardian && !p.guardianVerified ? 'ผู้ใช้นี้รอผู้ปกครองยืนยัน จึงยังติดต่อและรับงานไม่ได้' : 'ผู้ใช้อายุต่ำกว่า 18 ปี ดูผลงานได้อย่างเดียว';
    return html`<div class="hire-box"><p class="muted">${why}</p></div>`;
  }
  return html`<div class="hire-box"><h2>ติดต่อและจ้างงาน</h2>
    <div class="row wrap"><button class="btn" type="button" data-action="startChat" data-user-id="${p.id}">ทักแชท</button></div>
    <form class="inline-form" data-action="hire" data-user-id="${p.id}">
      <label class="sr" for="hire-title">งานที่จะจ้าง</label>
      <input id="hire-title" name="title" required placeholder="งานที่จะจ้าง เช่น ออกแบบโปสเตอร์งานเปิดร้าน">
      <label class="sr" for="hire-amount">ค่าจ้าง (บาท)</label>
      <input id="hire-amount" name="amount" type="number" min="0" max="1000000" step="1" inputmode="numeric" placeholder="ค่าจ้าง (บาท)" class="narrow">
      <button class="btn primary" type="submit">ยืนยันจ้าง ${arrow()}</button>
    </form><p class="muted small">ผู้ใช้ต้องกดรับงานก่อน งานจึงเริ่ม · ชำระค่าจ้างเข้าระบบ (จำลอง) หลังรับงาน เงินโอนเมื่อปิดงาน</p></div>`;
}

function safety(state, p) {
  if (state.session === p.id) return '';
  return html`<div class="row wrap safety">
    <button class="btn small ghost" type="button" data-action="report" data-target-id="${p.id}">รายงาน</button>
    ${iBlocked(state, state.session, p.id) ? html`<span class="badge warn">บล็อกแล้ว</span>` : html`<button class="btn small warn" type="button" data-action="block" data-other-id="${p.id}">บล็อก</button>`}
  </div>`;
}

// LinkedIn-style headline: the discovery character and top interests, plus earned badges.
function headline(state, p, now) {
  if (p.kind !== 'user') return '';
  const d = discoveryOf(state, p.id);
  const earned = badgesOf(state, p.id, now).filter((b) => b.earned);
  return html`${d ? html`<p class="headline">${AVATAR_PARTS.body[d.avatar.body].name} · ${topLetters(d.riasec).map((k) => LETTER_TH[k]).join(' · ')}</p>` : ''}
    ${earned.length ? html`<ul class="badges mini">${earned.map((b) => html`<li class="on" title="${b.how}"><span aria-hidden="true">${b.icon}</span>${b.name}</li>`)}</ul>` : ''}`;
}

export function renderProfile(state, id, now, fieldId = null) {
  const p = personOf(state, id);
  if (!p) return String(notFound('โปรไฟล์นี้'));
  const e = p.kind === 'user' ? eligibilityOf(state, p.id, now) : null;
  const badges = p.kind === 'user'
    ? html`${e.tier === 'adult' ? html`<span class="badge ${p.ageVerified ? 'ok' : 'warn'}">${p.ageVerified ? 'ยืนยันอายุด้วยบัตรประชาชนแล้ว' : 'ยังไม่ได้ยืนยันอายุ'}</span>` : ''}${e.needsGuardian ? html`<span class="badge ${p.guardianVerified ? 'ok' : 'warn'}">${p.guardianVerified ? 'ผู้ปกครองยืนยันแล้ว' : 'รอผู้ปกครองยืนยัน'}</span>` : ''}`
    : verificationBadge(p);
  const cover = isImageUrl(p.coverUrl) ? p.coverUrl : '';
  return String(html`
    <header class="hero ${cover ? 'has-cover' : ''}">${cover ? html`<img class="profile-cover" src="${cover}" alt="ปกพอร์ตโฟลิโอของ ${p.name}">` : ''}<div class="profile-head">${avatarOf(state, p, 'xl')}<div>
      <p class="eyebrow">${p.kind === 'user' ? 'โปรไฟล์ผู้ใช้' : 'โปรไฟล์นายจ้าง'}</p>
      <h1>${p.name}</h1>${headline(state, p, now)}<div class="row wrap">${badges}</div>
      <p class="lede">${p.kind === 'user' ? p.bio : p.about}</p></div></div></header>
    ${state.session === p.id ? ageCheckNotice(state, now) : ''}
    <div class="two-col">
      <div class="col">${bioEditor(state, p)}${contactBox(state, p, now)}${p.kind === 'user' ? skillSection(state, p, fieldId) : ''}${p.kind === 'user' ? html`${competencyPanel(state, p.id)}${certificatesPanel(state, p.id)}${showcasePanel(state, p)}${portfolio(state, p.id)}` : ''}${history(state, p)}</div>
      <div class="col">${creditPanel(state, p)}${state.session === p.id ? html`<div class="panel"><h2>บัญชีของฉัน</h2><p class="muted small">ชื่อ การแจ้งเตือนทาง Gmail การยืนยันตัวตน และข้อมูลส่วนบุคคล (PDPA)</p><a class="btn small" href="#/settings">ตั้งค่าบัญชี ${arrow()}</a></div>` : ''}${safety(state, p)}</div>
    </div>`);
}

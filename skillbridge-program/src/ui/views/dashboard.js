// Signed-in main page: greeting, shortcut tiles, verified-only talent search, open workshops.

import { html } from '../html.js';
import { avatar, aiLabel, arrow, fmtDate } from '../format.js';
import { me, canSearch, creditOf, chatsOf, unreadCount, eligibilityOf } from '../../selectors.js';
import { searchTalent } from '../../domain/search.js';
import { nextActions } from '../../domain/hire.js';
import { guardianInviteButton } from './guardian.js';
import { assessedFields } from './skills.js';
import { bestGrade, isComplete } from '../../domain/workshop.js';

const cohortOf = (state, s) => state.workshops.find((w) => w.id === s.workshopId)?.cohorts.find((c) => c.id === s.cohortId);

function tiles(state, p) {
  const waiting = state.jobs.filter((j) => nextActions(j, p.id).length).length;
  const chats = chatsOf(state, p.id).length;
  const unread = unreadCount(state, p.id);
  if (p.kind === 'user') {
    const mine = state.submissions.filter((s) => s.userId === p.id);
    const done = mine.filter((s) => { const c = cohortOf(state, s); return c && isComplete(s, c); }).length;
    const credit = creditOf(state, p.id);
    return html`<div class="bento dash-tiles">
      <a class="tile b-blue" href="#/workshops"><p class="eyebrow">เวิร์กช็อป</p><span class="big">${mine.length - done}</span><p>กำลังทำอยู่ ดูโจทย์ที่เปิดรับ</p></a>
      <a class="tile b-lime" href="#/profile/${p.id}"><p class="eyebrow">พอร์ตของฉัน</p><span class="big">${done}</span><p>ผลงานที่ทำจบ ${credit.isNew ? '· ผู้ใช้ใหม่' : `· เครดิต ${credit.score}`}</p></a>
      <a class="tile b-black" href="#/chats"><p class="eyebrow">งานและแชท</p><span class="big">${waiting}</span><p>งานที่รอคุณดำเนินการ จาก ${chats} แชท</p></a>
      <a class="tile b-gray" href="#/notifications"><p class="eyebrow">การแจ้งเตือน</p><span class="big">${unread}</span><p>รายการที่ยังไม่ได้อ่าน</p></a>
      ${assessedFields(state, p.id).length
        ? html`<a class="tile b-lime" href="#/skills"><p class="eyebrow">ทักษะของฉัน</p><span class="big">${assessedFields(state, p.id).length}</span><p>สายงานที่วัดแล้ว ดูกราฟและคอร์สแนะนำ</p></a>`
        : html`<a class="tile b-blue" href="#/assessment"><p class="eyebrow">ทักษะของฉัน</p><span class="big">5′</span><p>ประเมินทักษะใน 5 นาที แล้วดูว่าควรเรียนอะไรต่อ</p></a>`}
    </div>`;
  }
  const open = state.jobs.filter((j) => j.employerId === p.id && ['offered', 'accepted', 'submitted', 'closed'].includes(j.status)).length;
  return html`<div class="bento dash-tiles">
    <a class="tile b-blue" href="#/search"><p class="eyebrow">ค้นหาคนเก่ง</p><span class="big">${Object.values(state.people).filter((x) => x.kind === 'user').length}</span><p>คนที่มีพอร์ตในระบบ</p></a>
    <a class="tile b-lime" href="#/profile/${p.id}"><p class="eyebrow">งานที่เปิดอยู่</p><span class="big">${open}</span><p>งานที่ยังไม่ปิด</p></a>
    <a class="tile b-black" href="#/chats"><p class="eyebrow">งานและแชท</p><span class="big">${waiting}</span><p>งานที่รอคุณดำเนินการ จาก ${chats} แชท</p></a>
    <a class="tile b-gray" href="#/notifications"><p class="eyebrow">การแจ้งเตือน</p><span class="big">${unread}</span><p>รายการที่ยังไม่ได้อ่าน</p></a>
  </div>`;
}

function locked(state, p, reason, now) {
  const demo = p.kind === 'employer'
    ? html`<button class="btn small" type="button" data-action="approveEmployer" data-employer-id="${p.id}">อนุมัติเอกสาร (สาธิต)</button>`
    : (eligibilityOf(state, p.id, now).needsGuardian && !p.guardianVerified
      ? (p.real ? guardianInviteButton() : html`<button class="btn small" type="button" data-action="approveGuardian" data-user-id="${p.id}">ผู้ปกครองยืนยัน (สาธิต)</button>`) : '');
  return html`<div class="locked"><span class="lock" aria-hidden="true">🔒</span>
    <div class="grow"><strong>ค้นหาคนเก่งได้เฉพาะบัญชีที่ยืนยันแล้ว</strong><p class="muted">${reason}</p></div>${demo}</div>`;
}

export function talentSection(state, query, now) {
  const p = me(state);
  const access = canSearch(state, p.id, now);
  const head = html`<div class="band-head" id="search"><p class="eyebrow">ค้นหาคนเก่ง</p><h2 class="section-title">หาคนจากผลงานจริง</h2></div>`;
  if (!access.ok) return html`<section class="band">${head}${locked(state, p, access.reason, now)}</section>`;

  const q = query.q ?? '';
  const track = query.track ?? '';
  const min = query.min ?? '';
  const results = searchTalent(state, { query: q, track, minScore: min }, now, p.kind === 'employer' ? p.id : null);
  const tracks = [...new Set(state.workshops.map((w) => w.track))];
  return html`<section class="band">${head}
    <form class="search-form light" data-nav="search" role="search">
      <div class="field grow"><label for="q">ชื่อหรือหัวข้อผลงาน</label><input id="q" name="q" type="search" value="${q}" placeholder="เช่น โปสเตอร์ เว็บ โซเชียล"></div>
      <div class="field"><label for="track">สายงาน</label><select id="track" name="track"><option value="">ทุกสายงาน</option>
        ${tracks.map((t) => html`<option value="${t}" ${t === track ? 'selected' : ''}>${t}</option>`)}</select></div>
      <div class="field narrow"><label for="min">คะแนนขั้นต่ำ</label><input id="min" name="min" type="number" min="0" max="100" value="${min}" placeholder="0"></div>
      <button class="btn primary" type="submit">ค้นหา</button>
    </form>
    <p class="muted small">พบ ${results.length} คน</p>
    ${results.length === 0 ? html`<p class="empty">ไม่มีผลงานที่ตรงกับ "${q}" ลองลดคะแนนขั้นต่ำหรือเลือกทุกสายงาน</p>` : ''}
    <ul class="results">${results.map((r) => html`<li><a class="card result ${r.sponsorPriority ? 'priority' : ''}" href="#/profile/${r.userId}">
      <div class="row">${avatar(state.people[r.userId], 'md')}<div class="grow"><strong>${r.name}</strong>
        <div class="row wrap">${r.tracks.map((t) => html`<span class="ws-track">${t}</span>`)}</div></div></div>
      ${r.sponsorPriority ? html`<span class="badge sponsor">ทำจบรุ่นที่บริษัทคุณสนับสนุน พิจารณาก่อน</span>` : ''}
      <div class="result-stats">
        <div><span class="label">คะแนนสูงสุด</span>${r.bestScore !== null ? html`<span class="score"><strong>${r.bestScore}</strong><small>/100</small></span>${aiLabel()}` : html`<span class="muted small">ยังไม่มีผลงานที่ทำจบ</span>`}</div>
        <div><span class="label">เครดิต</span>${r.isNew ? html`<span class="badge new">ผู้ใช้ใหม่</span>` : html`<span class="score"><strong>${r.credit}</strong><small>/100</small></span>`}</div>
      </div>
    </a></li>`)}</ul>
  </section>`;
}

function workshopsSection(state, now) {
  return html`<section class="band"><div class="band-head row between wrap">
      <div><p class="eyebrow">เวิร์กช็อป</p><h2 class="section-title">โจทย์ที่เปิดรับตอนนี้</h2></div>
      <a class="btn ghost" href="#/workshops">ดูทั้งหมด</a></div>
    <div class="course-grid">${state.workshops.map((w) => {
      const c = w.cohorts.find((x) => Date.parse(x.deadline) >= Date.parse(now)) ?? w.cohorts.at(-1);
      const open = Date.parse(c.deadline) >= Date.parse(now);
      return html`<a class="card course" href="#/workshops/${w.id}">
        <div class="course-cover cover-${w.cover ?? 1}"><span class="ws-track">${w.track}</span><span class="live ${open ? '' : 'closed'}">${open ? 'เปิดรับ' : 'ปิดแล้ว'}</span></div>
        <h3>${w.title}</h3><ul class="meta"><li>ส่งภายใน ${fmtDate(c.deadline)}</li></ul>
        <div class="row between">${c.sponsorEmployerId ? html`<span class="chip sponsor">มีบริษัทสนับสนุน</span>` : html`<span></span>`}<span class="go">ดูโจทย์ ${arrow()}</span></div>
      </a>`;
    })}</div></section>`;
}

export function renderDashboard(state, query = {}, now) {
  const p = me(state);
  const best = p.kind === 'user' ? Math.max(-1, ...state.submissions.filter((s) => s.userId === p.id).map((s) => bestGrade(s) ?? -1)) : -1;
  return String(html`
    <header class="hero dash-hero"><div class="dash-hello">${avatar(p, 'lg')}<div>
      <p class="eyebrow">${p.kind === 'user' ? 'หน้าหลักผู้ใช้' : 'หน้าหลักนายจ้าง'}</p>
      <h1>สวัสดี ${p.name}</h1>
      <p class="lede">${p.kind === 'user'
        ? (best >= 0 ? `คะแนนสูงสุดของคุณตอนนี้ ${best}/100 (ประเมินโดย AI) ทำเวิร์กช็อปต่อเพื่อเพิ่มผลงานในพอร์ต` : 'เริ่มจากเวิร์กช็อปแรก ผลงานที่ทำจบจะขึ้นพอร์ตให้นายจ้างเห็น')
        : 'ค้นหาคนจากผลงานจริง ทักแชท และยืนยันจ้างในระบบ'}</p>
      <div class="hero-cta">${p.kind === 'user'
        ? html`<a class="btn primary" href="#/workshops">ไปที่เวิร์กช็อป ${arrow()}</a><a class="btn ghost" href="#/profile/${p.id}">ดูพอร์ตของฉัน</a>`
        : html`<a class="btn primary" href="#/search">ค้นหาคนเก่ง ${arrow()}</a><a class="btn ghost" href="#/chats">แชทและงาน</a>`}</div>
    </div></div></header>
    ${tiles(state, p)}
    ${p.kind === 'employer' ? talentSection(state, query, now) : ''}
    ${workshopsSection(state, now)}
    ${p.kind === 'user' ? talentSection(state, query, now) : ''}
  `);
}

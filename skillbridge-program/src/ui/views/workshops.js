// Workshop list (by track) and detail: public rubric, cohort, append-only versions, AI-labelled grades.

import { html } from '../html.js';
import { fmtDate, fmtDateTime, aiLabel, scoreBox, back, notFound, arrow } from '../format.js';
import { me, eligibilityOf } from '../../selectors.js';
import { bestGrade, gradesRemaining, FREE_GRADES } from '../../domain/workshop.js';
import { guardianInviteButton } from './guardian.js';

const currentCohort = (w, now) => w.cohorts.find((c) => Date.parse(c.deadline) >= Date.parse(now)) ?? w.cohorts.at(-1);
const mySub = (state, w, c) => state.submissions.find((s) => s.userId === state.session && s.workshopId === w.id && s.cohortId === c.id);
const versionLabel = (i) => (i === 0 ? 'ฉบับที่ 1 (ร่างแรก)' : `ฉบับที่ ${i + 1}`);

function status(sub) {
  if (!sub) return '';
  const best = bestGrade(sub);
  return best === null ? html`<span class="chip doing">ส่งแล้ว ${sub.versions.length} ฉบับ</span>` : html`<span class="chip done">ตรวจแล้ว ${best}/100</span>`;
}

export function renderWorkshopList(state, now) {
  const tracks = [...new Set(state.workshops.map((w) => w.track))];
  return String(html`
    <header class="hero"><p class="eyebrow">เวิร์กช็อป</p><h1>เลือกโจทย์ตามสายงานที่สนใจ</h1>
      <p class="lede">ทำให้เสร็จก่อนเดดไลน์ของรุ่น AI ตรวจตามเกณฑ์ที่เปิดให้ดูล่วงหน้า ผลงานที่ทำจบจะขึ้นพอร์ตของคุณ</p></header>
    <div class="tracks">${tracks.map((t) => html`<section class="track"><h2 class="track-title">${t}</h2><div class="grid">
      ${state.workshops.filter((w) => w.track === t).map((w) => {
        const c = currentCohort(w, now);
        const peers = new Set(state.submissions.filter((s) => s.cohortId === c.id).map((s) => s.userId)).size;
        return html`<a class="card ws-card" href="#/workshops/${w.id}">
          <span class="ws-track">${w.track}</span><h3>${w.title}</h3>
          <ul class="meta"><li>ส่งภายใน ${fmtDate(c.deadline)}</li><li>เพื่อนในรุ่น ${peers} คน</li></ul>
          <div class="row wrap">${c.sponsorEmployerId ? html`<span class="chip sponsor">มีบริษัทสนับสนุน</span>` : ''}${status(mySub(state, w, c))}</div>
        </a>`;
      })}</div></section>`)}</div>`);
}

function workArea(state, w, c, now) {
  const p = me(state);
  if (p.kind !== 'user') return html`<div class="panel"><h2>ส่งงาน</h2><p class="muted">เวิร์กช็อปมีไว้ให้ผู้ใช้ทำ นายจ้างดูโจทย์และเกณฑ์ได้ หรือสนับสนุนรุ่นเพื่อพิจารณาผู้ทำจบก่อน</p></div>`;
  const elig = eligibilityOf(state, p.id, now);
  if (!elig.canWorkshop) {
    return html`<div class="panel"><h2>ส่งงาน</h2><p class="notice warn">${elig.needsGuardian ? 'รอผู้ปกครองยืนยัน เมื่อยืนยันผ่านลิงก์บนมือถือแล้วจึงเริ่มทำเวิร์กช็อปได้' : 'บัญชีนี้ยังใช้งานไม่ได้ตามเงื่อนไขอายุ'}</p>
      ${elig.needsGuardian ? (p.real ? guardianInviteButton() : html`<button class="btn small" type="button" data-action="approveGuardian" data-user-id="${p.id}">ผู้ปกครองยืนยัน (สาธิต)</button>`) : ''}</div>`;
  }
  const sub = mySub(state, w, c);
  const closed = Date.parse(now) > Date.parse(c.deadline);
  const remaining = sub ? gradesRemaining(sub) : FREE_GRADES;
  const latestGraded = sub && sub.grades.some((g) => g.versionIndex === sub.versions.length - 1);
  return html`<div class="panel">
    <h2>งานของคุณ</h2>
    ${closed ? html`<p class="notice warn">รุ่นนี้ปิดรับงานแล้วเมื่อ ${fmtDate(c.deadline)} รอรุ่นถัดไปเปิดรับ</p>` : html`
      <form class="stack-form" data-action="submitVersion" data-workshop-id="${w.id}" data-cohort-id="${c.id}">
        <label for="work">${sub ? 'ส่งฉบับแก้' : 'ส่งร่างแรก'}</label>
        <textarea id="work" name="text" rows="6" required placeholder="อธิบายผลงาน แนวคิด และสิ่งที่ทำ"></textarea>
        <p class="muted small">ระบบเก็บทุกฉบับเป็นหลักฐานว่าคุณทำเอง ฉบับเก่าแก้ไม่ได้</p>
        <div class="row"><button class="btn primary" type="submit">บันทึกฉบับนี้ ${arrow()}</button></div>
      </form>`}
    ${sub ? html`
      <h3>ประวัติการส่ง</h3>
      <ol class="versions">${[...sub.versions].map((v, i) => ({ v, i })).reverse().map(({ v, i }) => {
        const g = sub.grades.find((x) => x.versionIndex === i);
        return html`<li class="version"><div class="row between wrap"><strong>${versionLabel(i)}</strong><span class="muted small">${fmtDateTime(v.at)}</span></div>
          <p class="version-text">${v.text}</p>
          ${g ? html`<div class="grade"><div class="grade-head">${scoreBox(g.total)}${aiLabel()}<span class="muted small">ตรวจเมื่อ ${fmtDateTime(g.at)}</span></div>
            <ul class="criteria">${g.criteria.map((cr) => {
              const r = w.rubric.find((x) => x.id === cr.id);
              return html`<li><div class="crit-row"><span>${r?.label ?? cr.id}</span><span class="num">${cr.score}/${r?.weight ?? '-'}</span></div>
                <div class="bar"><span style="width:${r ? Math.round((cr.score / r.weight) * 100) : 0}%"></span></div><span class="muted small">${cr.reason}</span></li>`;
            })}</ul></div>` : ''}</li>`;
      })}</ol>
      <div class="row wrap"><button class="btn ai-btn" type="button" data-action="requestGrade" data-submission-id="${sub.id}" ${remaining === 0 || latestGraded ? 'disabled' : ''}>ตรวจด้วย AI <span class="pill">เหลือ ${remaining}/${FREE_GRADES}</span></button>
        <span class="muted small">${latestGraded ? 'ฉบับล่าสุดตรวจแล้ว ส่งฉบับแก้เพื่อตรวจใหม่' : 'ทีมงานสุ่มตรวจซ้ำบางส่วน'}</span></div>` : ''}
  </div>`;
}

export function renderWorkshopDetail(state, id, now) {
  const w = state.workshops.find((x) => x.id === id);
  if (!w) return String(notFound('เวิร์กช็อปนี้'));
  const c = currentCohort(w, now);
  const peers = new Set(state.submissions.filter((s) => s.cohortId === c.id).map((s) => s.userId)).size;
  const sponsor = c.sponsorEmployerId ? state.people[c.sponsorEmployerId] : null;
  return String(html`
    <header class="hero">${back('#/workshops', 'เวิร์กช็อปทั้งหมด')}
      <p><span class="ws-track">${w.track}</span></p><h1>${w.title}</h1>
      <p class="lede">โจทย์นี้สร้างจากหัวข้อและผลลัพธ์การเรียนรู้ของ ${w.courseRef}</p>
      <ul class="meta"><li>รุ่นนี้ส่งภายใน ${fmtDate(c.deadline)}</li><li>ทำพร้อมเพื่อนในรุ่น ${peers} คน</li><li>ตรวจด้วย AI ฟรี ${FREE_GRADES} ครั้ง</li></ul>
      ${sponsor ? html`<p class="sponsor-note">รุ่นนี้สนับสนุนโดย ${sponsor.name} ผู้ทำจบจะได้รับการพิจารณาจ้างก่อน</p>` : ''}
    </header>
    <div class="two-col">
      <div class="col">
        <div class="panel"><h2>สิ่งที่จะได้ฝึก</h2><ul class="ticks">${w.learningOutcomes.map((o) => html`<li>${o}</li>`)}</ul></div>
        <div class="panel"><h2>เกณฑ์การให้คะแนน</h2><p class="muted small">เปิดให้ดูก่อนส่ง AI ตรวจตามเกณฑ์นี้เท่านั้น</p>
          <ul class="rubric">${w.rubric.map((r) => html`<li><div class="crit-row"><strong>${r.label}</strong><span class="num">${r.weight} คะแนน</span></div>
            <span class="muted small">ประเด็นที่ตรวจ: ${r.keywords.join(', ')}</span></li>`)}</ul></div>
      </div>
      <div class="col">${workArea(state, w, c, now)}</div>
    </div>`);
}

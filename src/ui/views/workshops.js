// Workshop list (grouped by track) and detail (rubric, cohort, versions, AI grades).

import { html } from '../html.js';
import { fmtDate, fmtDateTime, scoreStamp, notFound, trackClass } from '../format.js';
import { bestGrade, gradesRemaining, FREE_GRADES } from '../../domain/workshop.js';
import { actorId, userEligibility } from '../../store.js';

const currentCohort = (workshop, now) =>
  workshop.cohorts.find((c) => Date.parse(c.deadline) >= Date.parse(now)) ?? workshop.cohorts.at(-1);

const mySubmission = (state, workshopId, cohortId) =>
  state.role === 'user'
    ? state.submissions.find((s) => s.userId === actorId(state) && s.workshopId === workshopId && s.cohortId === cohortId)
    : undefined;

export function renderWorkshopList(state, now = new Date().toISOString()) {
  const tracks = [...new Set(state.workshops.map((w) => w.track))];
  return String(html`
    <h1>Workshop</h1>
    <p class="lede">เลือกโจทย์ตามสายงานที่สนใจ ทำให้เสร็จก่อนเดดไลน์ของรุ่น แล้ว AI จะตรวจตามเกณฑ์ที่เปิดให้ดูล่วงหน้า ผลงานที่ผ่านจะขึ้นพอร์ตของคุณ</p>
    ${tracks.map((track) => html`
      <section class="track">
        <h2><span class="chip ${trackClass(state, track)}">${track}</span></h2>
        <ul class="entry-list">
          ${state.workshops.filter((w) => w.track === track).map((w) => {
            const cohort = currentCohort(w, now);
            const sub = mySubmission(state, w.id, cohort.id);
            const best = sub ? bestGrade(sub) : null;
            return html`<li>
              <a class="title" href="#/workshops/${w.id}">${w.title}</a>
              <span class="row muted">
                <span>ส่งภายใน ${fmtDate(cohort.deadline)}</span>
                ${cohort.sponsorEmployerId ? html`<span class="badge priority">มีบริษัทสนับสนุน</span>` : ''}
                ${sub && best === null ? html`<span class="badge">ส่งแล้ว ${sub.versions.length} ฉบับ</span>` : ''}
              </span>
              ${best !== null ? scoreStamp(best) : ''}
            </li>`;
          })}
        </ul>
      </section>`)}
  `);
}

const versionLabel = (i) => (i === 0 ? 'ฉบับที่ 1 (ร่างแรก)' : `ฉบับที่ ${i + 1}`);

function submissionArea(state, workshop, cohort, now) {
  if (state.role !== 'user') {
    return html`<p class="muted">สลับเป็นบทบาทผู้ใช้เพื่อทำ workshop นี้</p>`;
  }
  const elig = userEligibility(state, actorId(state), now);
  if (!elig.canWorkshop) {
    return html`<div class="panel"><h2>ส่งงาน</h2><p>${elig.needsGuardian
      ? 'รอผู้ปกครองยืนยัน เมื่อผู้ปกครองยืนยันผ่านลิงก์บนมือถือแล้วจึงเริ่มทำ workshop ได้'
      : 'บัญชีนี้ยังใช้งานไม่ได้ตามเงื่อนไขอายุ'}</p></div>`;
  }
  const sub = mySubmission(state, workshop.id, cohort.id);
  const remaining = sub ? gradesRemaining(sub) : FREE_GRADES;
  const closed = Date.parse(now) > Date.parse(cohort.deadline);
  return html`
    ${closed ? html`<div class="panel"><h2>ส่งงาน</h2><p>รุ่นนี้ปิดรับงานแล้วเมื่อ ${fmtDate(cohort.deadline)} รอรุ่นถัดไปเปิดรับ</p></div>` : html`
    <div class="panel">
      <h2>ส่งงาน</h2>
      <form data-action="submitVersion" data-workshop-id="${workshop.id}" data-cohort-id="${cohort.id}" class="stack">
        <label class="field-label" for="work-text">${sub ? 'ส่งฉบับแก้' : 'ส่งร่างแรก'}</label>
        <textarea id="work-text" name="text" required placeholder="อธิบายผลงาน แนวคิด และสิ่งที่ทำ"></textarea>
        <p class="muted">ระบบเก็บทุกฉบับไว้เป็นหลักฐานว่าคุณทำงานเอง ฉบับเก่าแก้ไขไม่ได้</p>
        <div class="row"><button class="btn" type="submit">บันทึกฉบับนี้</button></div>
      </form>
    </div>`}
    ${sub ? html`
      <div class="panel">
        <h2>ประวัติการส่ง</h2>
        <ol class="versions">
          ${sub.versions.map((v, i) => html`<li>
            <strong>${versionLabel(i)}</strong> <span class="muted">${fmtDateTime(v.at)}</span>
            <pre>${v.text}</pre>
          </li>`)}
        </ol>
        <div class="row">
          <button class="btn" type="button" data-action="requestGrade" data-submission-id="${sub.id}" ${remaining === 0 ? 'disabled' : ''}>ตรวจด้วย AI</button>
          <span class="muted">เหลือ ${remaining} ครั้ง จากสิทธิ์ตรวจฟรี ${FREE_GRADES} ครั้ง</span>
        </div>
      </div>
      ${sub.grades.length ? html`
        <div class="panel">
          <h2>ผลการตรวจ</h2>
          ${[...sub.grades].reverse().map((g) => html`
            <div class="stack">
              <div class="row">${scoreStamp(g.total)}<span class="muted">ตรวจ${versionLabel(g.versionIndex)} เมื่อ ${fmtDateTime(g.at)}</span></div>
              <table class="rubric">
                <tbody>${g.criteria.map((c) => {
                  const r = workshop.rubric.find((x) => x.id === c.id);
                  return html`<tr><td>${r?.label ?? c.id}<br><span class="muted">${c.reason}</span></td>
                    <td class="num">${c.score} / ${r?.weight ?? '-'}</td></tr>`;
                })}</tbody>
              </table>
            </div>`)}
          <p class="muted">คะแนนนี้ประเมินโดย AI ตามเกณฑ์ด้านบน ทีมงานสุ่มตรวจซ้ำบางส่วน</p>
        </div>` : ''}
    ` : ''}`;
}

export function renderWorkshopDetail(state, workshopId, now = new Date().toISOString()) {
  const workshop = state.workshops.find((w) => w.id === workshopId);
  if (!workshop) return String(notFound(' workshop นี้'));
  const cohort = currentCohort(workshop, now);
  const peers = new Set(state.submissions.filter((s) => s.cohortId === cohort.id).map((s) => s.userId)).size;
  const sponsor = cohort.sponsorEmployerId ? state.people[cohort.sponsorEmployerId] : null;
  return String(html`
    <p class="row"><a class="muted" href="#/workshops">Workshop</a><span class="chip ${trackClass(state, workshop.track)}">${workshop.track}</span></p>
    <h1>${workshop.title}</h1>
    <p class="lede">โจทย์นี้สร้างจากหัวข้อและผลลัพธ์การเรียนรู้ของ ${workshop.courseRef}</p>
    ${sponsor ? html`<p><span class="badge priority">รุ่นนี้สนับสนุนโดย ${sponsor.name} ผู้ทำจบจะได้รับการพิจารณาจ้างก่อน</span></p>` : ''}
    <p class="row"><span>รุ่นนี้ส่งภายใน <strong>${fmtDate(cohort.deadline)}</strong></span><span class="muted">ทำพร้อมเพื่อนในรุ่น ${peers} คน</span></p>

    <h2>สิ่งที่จะได้ฝึก</h2>
    <ul>${workshop.learningOutcomes.map((o) => html`<li>${o}</li>`)}</ul>

    <h2>เกณฑ์การให้คะแนน</h2>
    <table class="rubric">
      <thead><tr><th>เกณฑ์</th><th>ประเด็นที่ตรวจ</th><th class="num">คะแนน</th></tr></thead>
      <tbody>${workshop.rubric.map((r) => html`<tr><td>${r.label}</td><td class="muted">${r.keywords.join(', ')}</td><td class="num">${r.weight}</td></tr>`)}</tbody>
    </table>

    ${submissionArea(state, workshop, cohort, now)}
  `);
}

export const routes = {
  workshops: (state, [id], _query, now) => (id ? renderWorkshopDetail(state, id, now) : renderWorkshopList(state, now)),
};

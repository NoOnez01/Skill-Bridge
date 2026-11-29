// Workshop list (by track) and detail: public rubric, cohort, append-only versions, AI-labelled grades.

import { html } from '../html.js';
import { fmtDate, fmtDateTime, aiLabel, scoreBox, back, notFound, arrow } from '../format.js';
import { me, eligibilityOf } from '../../selectors.js';
import { bestGrade, gradesRemaining, FREE_GRADES } from '../../domain/workshop.js';
import { guardianInviteButton } from './guardian.js';
import { timerState, fmtLeft, DEFAULT_TIME_LIMIT_DAYS } from '../../domain/timer.js';
import { certEligibility, certificateFor, PASS_SCORE } from '../../domain/certificate.js';
import { ACCEPT, MAX_FILES } from '../../domain/media.js';
import { filesList } from './growth.js';
import { renderCourses, modeBadge } from './courses.js';
import { rulesOf, courseOf, FILE_KINDS, RULE_LEVELS } from '../../domain/course.js';
import { workshopBanner } from '../workshop-cover.js';

const currentCohort = (w, now) => w.cohorts.find((c) => Date.parse(c.deadline) >= Date.parse(now)) ?? w.cohorts.at(-1);
const mySub = (state, w, c) => state.submissions.find((s) => s.userId === state.session && s.workshopId === w.id && s.cohortId === c.id);
const versionLabel = (i) => (i === 0 ? 'ฉบับที่ 1 (ร่างแรก)' : `ฉบับที่ ${i + 1}`);

function status(sub) {
  if (!sub) return '';
  const best = bestGrade(sub);
  return best === null ? html`<span class="chip doing">ส่งแล้ว ${sub.versions.length} ฉบับ</span>` : html`<span class="chip done">ตรวจแล้ว ${best}/100</span>`;
}

// Workshops live inside courses: the list is the course catalogue (#/workshops shows #/courses).
export function renderWorkshopList(state) {
  return renderCourses(state, {});
}

function workArea(state, w, c, now) {
  const p = me(state);
  if (p.kind !== 'user') return html`<div class="panel"><h2>ส่งงาน</h2><p class="muted">เวิร์กช็อปมีไว้ให้ผู้ใช้ทำ นายจ้างดูโจทย์และเกณฑ์ได้ หรือสนับสนุนรุ่นเพื่อพิจารณาผู้ทำจบก่อน</p></div>`;
  const elig = eligibilityOf(state, p.id, now);
  if (!elig.canWorkshop) {
    return html`<div class="panel"><h2>ส่งงาน</h2><p class="notice warn">${elig.needsGuardian ? 'รอผู้ปกครองยืนยัน เมื่อยืนยันผ่านลิงก์บนมือถือแล้วจึงเริ่มทำเวิร์กช็อปได้' : 'บัญชีนี้ยังใช้งานไม่ได้ตามเงื่อนไขอายุ'}</p>
      ${elig.needsGuardian ? guardianInviteButton() : ''}</div>`;
  }
  const sub = mySub(state, w, c);
  const rules = rulesOf(w);
  const timer = timerState(state, p.id, w, c, now);
  const closed = Date.parse(now) > Date.parse(c.deadline) || timer.timeUp;
  const remaining = sub ? gradesRemaining(sub) : FREE_GRADES;
  const latestGraded = sub && sub.grades.some((g) => g.versionIndex === sub.versions.length - 1);
  return html`<div class="panel">
    <h2>งานของคุณ</h2>
    ${timerBox(w, c, timer)}
    ${closed ? html`<p class="notice warn">${timer.timeUp && timer.started && Date.parse(now) <= Date.parse(c.deadline) ? `เวลาส่วนตัวของคุณหมดแล้วเมื่อ ${fmtDate(timer.deadline)} ฉบับที่ส่งไว้ยังตรวจและขึ้นพอร์ตได้` : `รุ่นนี้ปิดรับงานแล้วเมื่อ ${fmtDate(c.deadline)} รอรุ่นถัดไปเปิดรับ`}</p>` : html`
      <form class="stack-form" data-action="submitVersion" data-workshop-id="${w.id}" data-cohort-id="${c.id}">
        <h3>${sub ? 'ส่งฉบับแก้' : 'ส่งร่างแรก'}</h3>
        ${rules.prompt ? html`<p class="notice">${rules.prompt}</p>` : ''}
        ${rules.text === 'off' ? '' : html`<label for="work">คำอธิบายผลงาน ${rules.text === 'required' ? '' : '(ไม่บังคับ)'}</label>
          <textarea id="work" name="text" rows="6" ${rules.text === 'required' ? 'required' : ''} placeholder="อธิบายผลงาน แนวคิด และสิ่งที่ทำ"></textarea>`}
        ${rules.link === 'off' ? '' : html`<label for="link">ลิงก์ผลงาน ${rules.link === 'required' ? '' : '(ไม่บังคับ)'}</label>
          <input id="link" name="link" type="url" ${rules.link === 'required' ? 'required' : ''} placeholder="https://">`}
        ${rules.files === 'off' ? '' : html`<label for="files">แนบไฟล์: ${rules.fileKinds.map((k) => FILE_KINDS[k]).join(', ')} ${rules.files === 'required' ? '' : '(ไม่บังคับ)'} · สูงสุด ${MAX_FILES} ไฟล์ ไฟล์ละไม่เกิน 50MB</label>
          <input id="files" name="files" type="file" multiple ${rules.files === 'required' ? 'required' : ''} accept="${acceptFor(rules.fileKinds)}">`}
        <p class="muted small">ระบบเก็บทุกฉบับและทุกไฟล์เป็นหลักฐานว่าคุณทำเอง แก้หรือลบภายหลังไม่ได้${timer.started ? '' : ' การส่งฉบับแรกจะเริ่มนับเวลาส่วนตัว'}</p>
        <div class="row"><button class="btn primary" type="submit">บันทึกฉบับนี้ ${arrow()}</button></div>
      </form>`}
    ${sub ? html`
      <h3>ประวัติการส่ง</h3>
      <ol class="versions">${[...sub.versions].map((v, i) => ({ v, i })).reverse().map(({ v, i }) => {
        const g = sub.grades.find((x) => x.versionIndex === i);
        return html`<li class="version"><div class="row between wrap"><strong>${versionLabel(i)}</strong><span class="muted small">${fmtDateTime(v.at)}</span></div>
          ${v.text ? html`<p class="version-text">${v.text}</p>` : ''}${v.link ? html`<p><a href="${v.link}" target="_blank" rel="noopener nofollow">🔗 ${v.link}</a></p>` : ''}${filesList(v.files)}
          ${g ? html`<div class="grade"><div class="grade-head">${scoreBox(g.total)}${aiLabel()}<span class="muted small">ตรวจเมื่อ ${fmtDateTime(g.at)}</span></div>
            <ul class="criteria">${g.criteria.map((cr) => {
              const r = w.rubric.find((x) => x.id === cr.id);
              return html`<li><div class="crit-row"><span>${r?.label ?? cr.id}</span><span class="num">${cr.score}/${r?.weight ?? '-'}</span></div>
                <div class="bar"><span style="width:${r ? Math.round((cr.score / r.weight) * 100) : 0}%"></span></div><span class="muted small">${cr.reason}</span></li>`;
            })}</ul></div>` : ''}</li>`;
      })}</ol>
      <div class="row wrap"><button class="btn ai-btn" type="button" data-action="requestGrade" data-submission-id="${sub.id}" ${remaining === 0 || latestGraded ? 'disabled' : ''}>ตรวจด้วย AI <span class="pill">เหลือ ${remaining}/${FREE_GRADES}</span></button>
        <span class="muted small">${latestGraded ? 'ฉบับล่าสุดตรวจแล้ว ส่งฉบับแก้เพื่อตรวจใหม่' : 'ทีมงานสุ่มตรวจซ้ำบางส่วน'}</span></div>
      ${certBox(state, sub, w)}` : ''}
  </div>`;
}

// File input accept list for the kinds the workshop owner allows.
const ACCEPT_BY_KIND = { image: 'image/png,image/jpeg,image/gif,image/webp', video: 'video/mp4,video/webm,video/quicktime', pdf: 'application/pdf', code: '.txt,.md,.css,.js,.py,.json', zip: '.zip,application/zip' };
const acceptFor = (kinds) => kinds.map((k) => ACCEPT_BY_KIND[k]).join(',') || ACCEPT;

// What the owner asked for, shown before anyone starts.
function rulesPanel(w) {
  const r = rulesOf(w);
  const row = (label, lvl, extra = '') => (lvl === 'off' ? '' : html`<li><strong>${label}</strong> · ${RULE_LEVELS[lvl]}${extra}</li>`);
  return html`<div class="panel"><h2>สิ่งที่ต้องส่ง</h2>${r.prompt ? html`<p>${r.prompt}</p>` : ''}<ul class="ticks">
    ${row('คำอธิบายผลงาน', r.text)}${row('ลิงก์ผลงาน', r.link)}${row('ไฟล์', r.files, ` (${r.fileKinds.map((k) => FILE_KINDS[k]).join(', ')})`)}</ul></div>`;
}

// Personal countdown: not started → start button; running → time left with a bar; the cohort deadline caps it.
function timerBox(w, c, timer) {
  const days = Number(w.timeLimitDays) > 0 ? Number(w.timeLimitDays) : DEFAULT_TIME_LIMIT_DAYS;
  if (!timer.started) {
    return html`<div class="timer-box"><div><strong>มีเวลา ${days} วันหลังกดเริ่ม</strong><span class="muted small">หรือจนถึงวันปิดรุ่น ${fmtDate(c.deadline)} ถ้าถึงก่อน</span></div>
      <button class="btn primary small" type="button" data-action="startWorkshop" data-workshop-id="${w.id}" data-cohort-id="${c.id}">เริ่มทำ</button></div>`;
  }
  if (timer.timeUp) return '';
  const total = Date.parse(timer.deadline) - Date.parse(timer.startAt);
  const used = total > 0 ? Math.min(100, Math.round(((total - timer.msLeft) / total) * 100)) : 100;
  return html`<div class="timer-box ${timer.msLeft < 2 * 86_400_000 ? 'urgent' : ''}"><div><strong>เหลือเวลา ${fmtLeft(timer.msLeft)}</strong><span class="muted small">หมดเวลา ${fmtDate(timer.deadline)}</span></div>
    <div class="bar" aria-hidden="true"><span style="width:${used}%"></span></div></div>`;
}

function certBox(state, sub, w) {
  const cert = certificateFor(state, sub.id);
  if (cert) return html`<p class="cert-ready">🎓 ได้เกียรติบัตรแล้ว <a href="#/verify/${cert.code}">ดูและแชร์เกียรติบัตร ${arrow()}</a></p>`;
  const elig = certEligibility(sub, w);
  if (elig.ok) return html`<div class="row wrap"><button class="btn primary" type="button" data-action="issueCertificate" data-submission-id="${sub.id}">ออกเกียรติบัตรดิจิทัล ${arrow()}</button><span class="muted small">มี QR และรหัสให้มหาวิทยาลัยหรือนายจ้างตรวจสอบได้</span></div>`;
  if (elig.error === 'below_pass') return html`<p class="muted small">ได้คะแนน ${PASS_SCORE} ขึ้นไปจึงออกเกียรติบัตรได้ ลองส่งฉบับแก้แล้วตรวจอีกครั้ง</p>`;
  return '';
}

export function renderWorkshopDetail(state, id, now) {
  const w = state.workshops.find((x) => x.id === id);
  if (!w) return String(notFound('เวิร์กช็อปนี้'));
  const c = currentCohort(w, now);
  const peers = new Set(state.submissions.filter((s) => s.cohortId === c.id).map((s) => s.userId)).size;
  const sponsor = c.sponsorEmployerId ? state.people[c.sponsorEmployerId] : null;
  const course = courseOf(state, w);
  return String(html`
    <header class="hero">${course ? back(`#/courses/${course.id}`, course.title) : back('#/courses', 'คอร์สทั้งหมด')}
      <p class="row wrap"><span class="ws-track">${w.track}</span>${course ? modeBadge(course) : ''}</p><h1>${w.title}</h1>
      <p class="lede">เวิร์กช็อปในคอร์ส ${course?.title ?? w.courseRef}${w.courseRef ? ` · อ้างอิง ${w.courseRef}` : ''}</p>
      <ul class="meta"><li>รุ่นนี้ส่งภายใน ${fmtDate(c.deadline)}</li><li>ทำพร้อมเพื่อนในรุ่น ${peers} คน</li><li>ตรวจด้วย AI ฟรี ${FREE_GRADES} ครั้ง</li></ul>
      ${sponsor ? html`<p class="sponsor-note">รุ่นนี้สนับสนุนโดย ${sponsor.name} ผู้ทำจบจะได้รับการพิจารณาจ้างก่อน</p>` : ''}
      ${workshopBanner(w)}
    </header>
    <div class="two-col">
      <div class="col">
        ${rulesPanel(w)}
        <div class="panel"><h2>สิ่งที่จะได้ฝึก</h2><ul class="ticks">${w.learningOutcomes.map((o) => html`<li>${o}</li>`)}</ul></div>
        <div class="panel"><h2>เกณฑ์การให้คะแนน</h2><p class="muted small">เปิดให้ดูก่อนส่ง AI ตรวจตามเกณฑ์นี้เท่านั้น</p>
          <ul class="rubric">${w.rubric.map((r) => html`<li><div class="crit-row"><strong>${r.label}</strong><span class="num">${r.weight} คะแนน</span></div>
            <span class="muted small">ประเด็นที่ตรวจ: ${r.keywords.join(', ')}</span></li>`)}</ul></div>
      </div>
      <div class="col">${workArea(state, w, c, now)}</div>
    </div>`);
}

// Team pages: pilot KPIs, users, courses, workshops, problem review, safety (reports/disputes), AI spot checks,
// and real Supabase accounts. Everything except the "real" tab works on the prototype's local data.

import { html } from '../html.js';
import { fmtDateTime, verificationBadge } from '../format.js';
import { me, personOf, eligibilityOf } from '../../selectors.js';
import { isAdmin, kpis } from '../../domain/admin.js';
import { bestGrade } from '../../domain/workshop.js';
import { FIELDS, LEVELS, fieldById } from '../../data/skills/fields.js';
import { PROBLEMS } from '../../data/skills/problems.js';

const TABS = [
  ['overview', 'ภาพรวม'], ['users', 'ผู้ใช้'], ['courses', 'คอร์ส'], ['workshops', 'เวิร์กช็อป'],
  ['problems', 'โจทย์ประเมิน'], ['safety', 'รายงานและโต้แย้ง'], ['audit', 'สุ่มตรวจ AI'], ['real', 'บัญชีจริง (Supabase)'],
];
const TIER_TH = { blocked: 'ต่ำกว่า 15', minor: '15–17', young: '18–19', adult: '20+' };
const name = (state, id) => personOf(state, id)?.name ?? id;

const fieldOptions = (selected = '') => FIELDS.map((f) => html`<option value="${f.id}" ${f.id === selected ? 'selected' : ''}>${f.name}</option>`);
const axisOptions = () => FIELDS.flatMap((f) => f.axes.map((a) => html`<option value="${a.id}">${f.name}: ${a.name}</option>`));

function overview(state, now) {
  const k = kpis(state, now);
  const tile = (label, value, note, cls = 'b-gray') => html`<div class="tile ${cls}"><p class="eyebrow">${label}</p><span class="big">${value}</span><p>${note}</p></div>`;
  return html`<div class="bento">
      ${tile('พอร์ตที่ทำเสร็จ', k.portfoliosCompleted, 'ผู้ใช้ทำเวิร์กช็อปจนจบ', 'b-blue')}
      ${tile('ครั้งที่นายจ้างเปิดดูพอร์ต', k.employerViews, 'นายจ้างสนใจผลงาน', 'b-lime')}
      ${tile('แชทที่เริ่ม', k.chatsStarted, 'นายจ้างอยากคุยต่อ', 'b-black')}
      ${tile('งานที่ยืนยันจ้าง', k.hiresConfirmed, 'การจ้างที่เกิดขึ้นจริง')}
    </div>
    <div class="grid">
      <div class="panel"><h2>ต้องดำเนินการ</h2><ul class="plain">
        <li>นายจ้างรอตรวจเอกสาร: <strong>${k.pendingEmployers}</strong> <a href="#/admin?tab=users">จัดการ</a></li>
        <li>ผู้ใช้รอผู้ปกครองยืนยัน: <strong>${k.guardianPending}</strong></li>
        <li>เรื่องโต้แย้งที่เปิดอยู่: <strong>${k.openDisputes}</strong> <a href="#/admin?tab=safety">ดู</a></li>
        <li>รายงานจากผู้ใช้: <strong>${k.reports}</strong></li>
      </ul></div>
      <div class="panel"><h2>ข้อมูลระบบ</h2><ul class="plain">
        <li>ผู้ใช้ ${k.users} คน · นายจ้าง ${k.employers} ราย</li>
        <li>แบบประเมินทักษะที่ทำแล้ว ${k.assessments} ครั้ง</li>
        <li>โจทย์ที่ทีมงานตรวจแล้ว ${Object.keys(state.problemReviews ?? {}).length}/${PROBLEMS.length}</li>
      </ul><p class="muted small">ตัวเลขในแท็บนี้มาจากข้อมูลในต้นแบบ (เก็บใน browser นี้)</p></div>
    </div>`;
}

function users(state, now) {
  const people = Object.values(state.people).filter((p) => p.kind !== 'admin');
  return html`<div class="panel"><h2>ผู้ใช้และนายจ้าง</h2><ul class="jobs">${people.map((p) => {
    let actions = '';
    let info;
    if (p.kind === 'employer') {
      info = verificationBadge(p);
      if (p.verification === 'pending') actions = html`<button class="btn small primary" type="button" data-action="adminApproveEmployer" data-employer-id="${p.id}">อนุมัติเอกสาร</button>`;
    } else {
      const e = eligibilityOf(state, p.id, now);
      info = html`<span class="chip">${TIER_TH[e.tier]}</span>${e.needsGuardian ? html`<span class="badge ${p.guardianVerified ? 'ok' : 'warn'}">${p.guardianVerified ? 'ผู้ปกครองยืนยันแล้ว' : 'รอผู้ปกครอง'}</span>` : ''}`;
      if (e.needsGuardian) {
        actions = p.guardianVerified
          ? html`<button class="btn small warn" type="button" data-action="adminSetGuardian" data-user-id="${p.id}" data-value="false">ถอนการยืนยัน</button>`
          : html`<button class="btn small" type="button" data-action="adminSetGuardian" data-user-id="${p.id}" data-value="true">ยืนยันแทนผู้ปกครอง</button>`;
      }
    }
    return html`<li class="job-row"><span><a href="#/profile/${p.id}"><strong>${p.name}</strong></a><br><span class="muted small">${p.email}</span></span>
      <span class="row wrap">${info}${actions}</span></li>`;
  })}</ul></div>`;
}

function courses(state) {
  return html`<div class="two-col">
    <form class="panel stack-form" data-action="adminCourseSave"><h2>เพิ่มคอร์ส</h2>
      <label for="c-title">ชื่อคอร์ส</label><input id="c-title" name="title" required maxlength="120">
      <label for="c-provider">เว็บไซต์ผู้สอน</label><input id="c-provider" name="provider" required maxlength="80">
      <label for="c-url">ลิงก์</label><input id="c-url" name="url" type="url" required placeholder="https://">
      <label for="c-field">สายงาน</label><select id="c-field" name="fieldId">${fieldOptions()}</select>
      <label for="c-axis">ทักษะที่สอน</label><select id="c-axis" name="axisId">${axisOptions()}</select>
      <div class="row wrap"><label>จากระดับ <select name="from">${LEVELS.map((l, i) => html`<option value="${i}">${l}</option>`)}</select></label>
        <label>ถึงระดับ <select name="to">${LEVELS.map((l, i) => html`<option value="${i}" ${i === 2 ? 'selected' : ''}>${l}</option>`)}</select></label></div>
      <label for="c-hours">ชั่วโมง</label><input id="c-hours" name="hours" type="number" min="1" value="6">
      <label class="radio"><input type="checkbox" name="free"> เรียนฟรี</label>
      <button class="btn primary" type="submit">บันทึกคอร์ส</button>
    </form>
    <div class="panel"><h2>คอร์สทั้งหมด (${state.courses.length})</h2><ul class="jobs">${state.courses.map((c) => html`<li class="job-row">
      <span><strong>${c.title}</strong><br><span class="muted small">${fieldById(c.fieldId)?.name} · ${c.provider} · ${c.hours} ชม. ${c.free ? '· ฟรี' : ''}</span></span>
      <button class="btn small warn" type="button" data-action="adminCourseDelete" data-id="${c.id}">ลบ</button></li>`)}</ul></div>
  </div>`;
}

function workshops(state, now) {
  return html`<div class="two-col">
    <form class="panel stack-form" data-action="adminWorkshopSave"><h2>สร้างเวิร์กช็อป</h2>
      <label for="w-title">ชื่อโจทย์</label><input id="w-title" name="title" required maxlength="120">
      <label for="w-track">ชื่อสายที่แสดง</label><input id="w-track" name="track" required maxlength="40" placeholder="เช่น กราฟิก">
      <label for="w-field">สายงาน (สำหรับกราฟทักษะ)</label><select id="w-field" name="fieldId">${fieldOptions()}</select>
      <label for="w-axes">ทักษะที่ฝึก (ใส่ id คั่นด้วยจุลภาค เช่น design.principles)</label><input id="w-axes" name="axes">
      <label for="w-course">อ้างอิงคอร์ส</label><input id="w-course" name="courseRef">
      <label for="w-out">สิ่งที่จะได้ฝึก (บรรทัดละข้อ)</label><textarea id="w-out" name="outcomes" rows="3"></textarea>
      <label for="w-rubric">เกณฑ์ (บรรทัดละข้อ: ชื่อ|คะแนน|คำสำคัญ,คำสำคัญ — รวม 100)</label>
      <textarea id="w-rubric" name="rubric" rows="4" placeholder="องค์ประกอบภาพ|60|กริด,ช่องว่าง&#10;การใช้สี|40|โทนสี,คอนทราสต์"></textarea>
      <label for="w-deadline">ส่งภายใน</label><input id="w-deadline" name="deadline" type="date" required>
      <button class="btn primary" type="submit">สร้างเวิร์กช็อป</button>
    </form>
    <div class="panel"><h2>เวิร์กช็อปทั้งหมด</h2><ul class="jobs">${state.workshops.map((w) => {
      const c = w.cohorts.at(-1);
      const open = Date.parse(c.deadline) > Date.parse(now);
      const subs = state.submissions.filter((s) => s.workshopId === w.id).length;
      return html`<li class="job-row"><span><a href="#/workshops/${w.id}"><strong>${w.title}</strong></a><br>
        <span class="muted small">${w.track} · ส่งแล้ว ${subs} คน · ${open ? `ปิดรับ ${fmtDateTime(c.deadline)}` : 'ปิดรับแล้ว'}</span></span>
        ${open ? html`<button class="btn small warn" type="button" data-action="adminWorkshopClose" data-id="${w.id}">ปิดรุ่นนี้</button>` : html`<span class="status mute">ปิดแล้ว</span>`}</li>`;
    })}</ul></div>
  </div>`;
}

function problems(state) {
  const reviews = state.problemReviews ?? {};
  return html`<p class="notice">ตรวจโจทย์กับผู้เชี่ยวชาญแต่ละสาย แล้วกด "ผ่านการตรวจ" ผู้ใช้จะเห็นป้าย "ผ่านการตรวจจากทีมงานแล้ว" แทน "ร่าง"</p>
    ${FIELDS.map((f) => html`<details class="panel admin-field"><summary><strong>${f.name}</strong>
      <span class="muted small">ตรวจแล้ว ${PROBLEMS.filter((p) => p.fieldId === f.id && reviews[p.id]).length}/6</span></summary>
      <ul class="jobs">${PROBLEMS.filter((p) => p.fieldId === f.id).map((p) => html`<li class="job-row">
        <span><span class="chip">${p.variant === 'base' ? 'พื้นฐาน' : 'ยาก'} · ข้อ ${p.slot}</span> ${p.text}<br>
          <span class="muted small">ทักษะ: ${p.axes.map((a) => f.axes.find((x) => x.id === a)?.name).join(', ')}</span></span>
        ${reviews[p.id]
          ? html`<button class="btn small" type="button" data-action="adminProblemReview" data-problem-id="${p.id}" data-reviewed="false">ยกเลิกการตรวจ</button>`
          : html`<button class="btn small primary" type="button" data-action="adminProblemReview" data-problem-id="${p.id}" data-reviewed="true">ผ่านการตรวจ</button>`}</li>`)}</ul>
    </details>`)}`;
}

function safety(state) {
  const disputedJobs = state.jobs.filter((j) => j.status === 'disputed');
  const disputedReviews = state.reviews.filter((r) => r.status === 'disputed');
  return html`<div class="two-col">
    <div class="panel"><h2>เรื่องโต้แย้ง</h2>
      ${disputedJobs.length || disputedReviews.length ? html`<ul class="jobs">
        ${disputedJobs.map((j) => html`<li class="job-row"><span><strong>งาน: ${j.title}</strong><br><span class="muted small">${name(state, j.employerId)} ↔ ${name(state, j.userId)} (ปิดอัตโนมัติแล้วมีการโต้แย้ง)</span></span>
          <span class="row wrap"><button class="btn small primary" type="button" data-action="adminResolveJob" data-job-id="${j.id}" data-outcome="completed">ถือว่าส่งงานครบ</button>
          <button class="btn small" type="button" data-action="adminResolveJob" data-job-id="${j.id}" data-outcome="auto_closed">คงผลปิดอัตโนมัติ</button></span></li>`)}
        ${disputedReviews.map((r) => html`<li class="job-row"><span><strong>รีวิวจาก ${name(state, r.fromId)} ถึง ${name(state, r.toId)}</strong></span>
          <span class="row wrap"><button class="btn small" type="button" data-action="adminResolveReview" data-review-id="${r.id}" data-outcome="active">คงรีวิวไว้</button>
          <button class="btn small warn" type="button" data-action="adminResolveReview" data-review-id="${r.id}" data-outcome="removed">ลบรีวิว</button></span></li>`)}
      </ul>` : html`<p class="empty">ไม่มีเรื่องโต้แย้งที่เปิดอยู่</p>`}</div>
    <div class="panel"><h2>รายงานจากผู้ใช้</h2>
      ${state.reports.length ? html`<ul class="reviews">${[...state.reports].reverse().map((r) => html`<li class="review">
        <strong>${name(state, r.byId)} รายงาน ${name(state, r.targetId)}</strong> <span class="muted small">${fmtDateTime(r.at)}</span>
        ${r.messages.length ? html`<ul class="plain small">${r.messages.map((m) => html`<li>${name(state, m.fromId)}: ${m.text}</li>`)}</ul>` : html`<p class="muted small">ไม่ได้แนบข้อความ</p>`}
      </li>`)}</ul>` : html`<p class="empty">ยังไม่มีรายงาน</p>`}
      <h3>การบล็อก</h3><p class="muted small">${state.blocks.length ? state.blocks.map(([a, b]) => `${name(state, a)} บล็อก ${name(state, b)}`).join(' · ') : 'ไม่มี'}</p></div>
  </div>`;
}

// Random-looking but stable sample: every 2nd graded submission and every assessment, newest first, up to 8 each.
function audit(state) {
  const grades = state.submissions.filter((s) => bestGrade(s) !== null).slice(-8).reverse();
  const assessments = (state.assessments ?? []).slice(-8).reverse();
  const done = new Map((state.audits ?? []).map((a) => [`${a.kind}:${a.refId}`, a]));
  const form = (kind, refId) => {
    const prev = done.get(`${kind}:${refId}`);
    return prev ? html`<span class="badge ${prev.verdict === 'ok' ? 'ok' : 'warn'}">${prev.verdict === 'ok' ? 'ตรวจแล้ว ถูกต้อง' : 'ตรวจแล้ว ไม่ถูกต้อง'}</span>`
      : html`<form class="inline-form" data-action="adminAudit" data-kind="${kind}" data-ref-id="${refId}">
        <select name="verdict"><option value="ok">ถูกต้อง</option><option value="wrong">ไม่ถูกต้อง</option></select>
        <input name="note" placeholder="หมายเหตุ" maxlength="300"><button class="btn small" type="submit">บันทึก</button></form>`;
  };
  return html`<p class="notice">สุ่มตรวจผลที่ AI ให้ตาม spec ข้อ 8 เพื่อดูว่าประเมินแม่นแค่ไหน</p>
    <div class="two-col">
      <div class="panel"><h2>คะแนนเวิร์กช็อป</h2><ul class="reviews">${grades.map((s) => {
        const w = state.workshops.find((x) => x.id === s.workshopId);
        return html`<li class="review"><strong>${name(state, s.userId)}</strong> · ${w?.title} · ${bestGrade(s)}/100
          <p class="small muted">"${s.versions.at(-1).text}"</p>${form('grade', s.id)}</li>`;
      })}</ul></div>
      <div class="panel"><h2>แบบประเมินทักษะ</h2>${assessments.length ? html`<ul class="reviews">${assessments.map((a) => html`<li class="review">
        <strong>${name(state, a.userId)}</strong> · ${fieldById(a.fieldId)?.name} · ${a.kind === 'axis' ? 'วัดเพิ่ม' : 'เต็มชุด'}
        <ul class="plain small">${a.result.axes.filter((x) => x.level !== null).map((x) => html`<li>${x.axisId}: ${LEVELS[x.level]} — "${x.evidence[0]?.quote ?? ''}"</li>`)}</ul>
        ${form('assessment', a.id)}</li>`)}</ul>` : html`<p class="empty">ยังไม่มีแบบประเมิน</p>`}</div>
    </div>`;
}

function real(realState) {
  if (realState.status === 'need-real-admin') {
    return html`<div class="panel stack-form"><h2>บัญชีจริงใน Supabase</h2>
      <p>แท็บนี้จัดการผู้ใช้จริง ต้องเข้าสู่ระบบด้วยบัญชีจริง (LINE หรืออีเมล) ที่ทีมงานตั้งค่า <code>is_admin = true</code> ไว้ในตาราง <code>profiles</code> ผ่าน Supabase dashboard</p>
      <p class="muted small">บัญชีแอดมินตัวอย่างจัดการได้เฉพาะข้อมูลจำลองในแท็บอื่น</p></div>`;
  }
  if (realState.status === 'loading') return html`<p class="empty">กำลังโหลดบัญชีจริง…</p>`;
  if (realState.status === 'error') return html`<p class="notice warn">${realState.error}</p>`;
  const rows = realState.profiles ?? [];
  return html`<div class="panel"><h2>บัญชีจริง (${rows.length})</h2>${rows.length ? html`<ul class="jobs">${rows.map((p) => html`<li class="job-row">
    <span><strong>${p.name}</strong><br><span class="muted small">${p.email ?? ''} · ${p.kind === 'user' ? `ผู้ใช้ เกิด ${p.birth_date}` : 'นายจ้าง'}</span></span>
    <span class="row wrap">${p.kind === 'employer'
      ? (p.verification === 'pending'
        ? html`<button class="btn small primary" type="button" data-real="admin-set" data-id="${p.id}" data-field="verification" data-value="${p.employer_type ?? 'individual'}">อนุมัติเอกสาร</button>`
        : html`<span class="badge ok">ยืนยันแล้ว</span><button class="btn small warn" type="button" data-real="admin-set" data-id="${p.id}" data-field="verification" data-value="pending">ยกเลิก</button>`)
      : (p.guardian_verified
        ? html`<span class="badge ok">ผู้ปกครองยืนยัน</span><button class="btn small warn" type="button" data-real="admin-set" data-id="${p.id}" data-field="guardian_verified" data-value="false">ถอน</button>`
        : html`<button class="btn small" type="button" data-real="admin-set" data-id="${p.id}" data-field="guardian_verified" data-value="true">ยืนยันแทนผู้ปกครอง</button>`)}</span>
  </li>`)}</ul>` : html`<p class="empty">ยังไม่มีบัญชีจริง</p>`}</div>`;
}

export function renderAdmin(state, query = {}, now = new Date().toISOString(), realState = { status: 'need-real-admin' }) {
  if (!isAdmin(me(state))) {
    return String(html`<header class="hero"><h1>สำหรับทีมงานเท่านั้น</h1><p class="lede">หน้านี้เปิดได้เฉพาะบัญชีผู้ดูแลระบบ</p></header>`);
  }
  const current = TABS.some(([t]) => t === query.tab) ? query.tab : 'overview';
  const body = { overview, users, courses, workshops, problems, safety, audit }[current];
  return String(html`<header class="hero"><p class="eyebrow">ผู้ดูแลระบบ</p><h1>${TABS.find(([t]) => t === current)[1]}</h1>
      <nav class="tabs admin-tabs" aria-label="หมวดผู้ดูแลระบบ">${TABS.map(([t, label]) => html`<a href="#/admin?tab=${t}" ${t === current ? html`aria-current="page"` : ''}>${label}</a>`)}</nav>
    </header>
    ${current === 'real' ? real(realState) : body(state, now)}`);
}

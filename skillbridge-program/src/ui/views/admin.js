// Team pages: pilot KPIs, users, courses, workshops, problem review, safety (reports/disputes), AI spot checks,
// and real Supabase accounts. Everything except the "real" tab works on the prototype's local data.

import { terminalLines, aiStats } from '../../domain/ai-log.js';
import { isImageUrl } from '../../domain/profile-images.js';
import { courseArt } from '../course-art.js';
import { html } from '../html.js';
import { fmtDateTime, verificationBadge } from '../format.js';
import { me, personOf, eligibilityOf } from '../../selectors.js';
import { isAdmin, kpis } from '../../domain/admin.js';
import { bestGrade } from '../../domain/workshop.js';
import { FIELDS, LEVELS, fieldById } from '../../data/skills/fields.js';
import { PROBLEMS } from '../../data/skills/problems.js';
import { atRiskUsers } from '../../domain/gamify.js';
import { MODES, FILE_KINDS, RULE_LEVELS, DEFAULT_RULES, rulesOf } from '../../domain/course.js';
import { DATA_REQUESTS } from '../../domain/pdpa.js';

const TABS = [
  ['overview', 'ภาพรวม'], ['users', 'ผู้ใช้'], ['courses', 'คอร์ส'], ['workshops', 'เวิร์กช็อป'],
  ['problems', 'โจทย์ประเมิน'], ['safety', 'รายงานและโต้แย้ง'], ['ai', 'AI ทำงาน'], ['audit', 'สุ่มตรวจ AI'], ['dropoff', 'ผู้เรียนเสี่ยงหลุด'], ['certs', 'เกียรติบัตร'], ['pdpa', 'คำขอข้อมูล (PDPA)'], ['real', 'บัญชีจริง (Supabase)'],
];
const TIER_TH = { blocked: 'ต่ำกว่า 15', minor: '15–17', young: '18–19', adult: '20+' };
const name = (state, id) => personOf(state, id)?.name ?? id;

const fieldOptions = (selected = '') => FIELDS.map((f) => html`<option value="${f.id}" ${f.id === selected ? 'selected' : ''}>${f.name}</option>`);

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
      </ul><p class="muted small">ตัวเลขในแท็บนี้มาจากข้อมูลรวมในระบบ</p></div>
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

const opt = (value, label, selected) => html`<option value="${value}" ${selected ? 'selected' : ''}>${label}</option>`;
const levelOptions = (sel) => LEVELS.map((l, i) => opt(i, l, i === sel));

// One skill row (row 1 required). Extra rows have an empty choice so they can be left out.
function axisRow(n, row, fieldId) {
  const sfx = n === 1 ? '' : String(n);
  const axes = fieldId ? (fieldById(fieldId)?.axes ?? []) : FIELDS.flatMap((f) => f.axes);
  return html`<div class="axis-row">
    <div class="field"><label for="c-axis${sfx}">ทักษะที่ ${n}${n === 1 ? html` <span class="req">*</span>` : ' (ไม่บังคับ)'}</label>
      <select id="c-axis${sfx}" name="axisId${sfx}" ${n === 1 ? 'required' : ''}>${n === 1 ? '' : opt('', '— ไม่มี —', !row)}${axes.map((a) => opt(a.id, fieldId ? a.name : `${fieldById(a.id.split('.')[0])?.name}: ${a.name}`, row?.axisId === a.id))}</select></div>
    <div class="grid-2">
      <div class="field"><label for="c-from${sfx}">จากระดับ</label><select id="c-from${sfx}" name="from${sfx}">${levelOptions(row?.from ?? 0)}</select></div>
      <div class="field"><label for="c-to${sfx}">ถึงระดับ</label><select id="c-to${sfx}" name="to${sfx}">${levelOptions(row?.to ?? 2)}</select></div>
    </div></div>`;
}

// Add form, or the edit form for an existing course (?edit=<id>): every field is prefilled and editable.
function courseForm(state, c = null) {
  const v = c ?? { mode: 'online', hours: 6, free: false, axes: [] };
  const hasPic = isImageUrl(v.imageUrl);
  return html`<form class="panel admin-form" data-action="adminCourseSave" id="course-form">
    <div class="row between wrap"><h2>${c ? 'แก้ไขคอร์ส' : 'เพิ่มคอร์ส'}</h2>${c ? html`<a class="linkish cancel" href="#/admin?tab=courses">ยกเลิกการแก้ไข</a>` : ''}</div>
    ${c ? html`<input type="hidden" name="id" value="${c.id}">` : ''}
    <fieldset class="form-group"><legend>1. ข้อมูลคอร์ส</legend>
      <div class="field"><label for="c-title">ชื่อคอร์ส <span class="req">*</span></label><input id="c-title" name="title" required maxlength="120" value="${v.title ?? ''}" placeholder="เช่น พื้นฐานออกแบบโปสเตอร์"></div>
      <div class="field"><label for="c-summary">คำอธิบายสั้น ๆ</label><textarea id="c-summary" name="summary" rows="3" maxlength="500" placeholder="เรียนอะไร เหมาะกับใคร จบแล้วทำอะไรได้">${v.summary ?? ''}</textarea><span class="hint">แสดงบนการ์ดและหน้าคอร์ส ไม่เกิน 500 ตัวอักษร</span></div>
      <div class="field"><label for="c-image">รูปหน้าปกคอร์ส</label>
        ${c ? html`<div class="cover-preview">${hasPic ? html`<img src="${v.imageUrl}" alt="รูปหน้าปกปัจจุบัน">` : courseArt(c)}<span class="hint">${hasPic ? 'รูปที่อัปโหลดไว้' : 'ตอนนี้ใช้รูปอัตโนมัติ'}</span></div>` : ''}
        <input id="c-image" name="file" type="file" accept="image/jpeg,image/png,image/webp"><span class="hint">${c ? 'เลือกรูปใหม่เพื่อเปลี่ยน · ' : ''}แนวนอน ระบบตัดเป็น 1200×630 ให้ · ไม่ใส่ก็ได้ ระบบมีรูปอัตโนมัติให้</span>
        ${hasPic ? html`<label class="check"><input type="checkbox" name="removeImage"> ลบรูปที่อัปโหลด (กลับไปใช้รูปอัตโนมัติ)</label>` : ''}</div>
      <div class="grid-2">
        <div class="field"><label for="c-provider">ผู้สอน / เว็บไซต์ <span class="req">*</span></label><input id="c-provider" name="provider" required maxlength="80" value="${v.provider ?? ''}"></div>
        <div class="field"><label for="c-url">ลิงก์บทเรียน (ไม่บังคับ)</label><input id="c-url" name="url" type="url" value="${v.url && v.url !== '#' ? v.url : ''}" placeholder="https://"><span class="hint">เว้นว่างได้ถ้าเรียนผ่านเวิร์กช็อปหรือเรียนที่ห้องเรียน</span></div>
      </div>
    </fieldset>
    <fieldset class="form-group"><legend>2. ทักษะที่สอน (สูงสุด 3)</legend>
      <div class="field"><label for="c-field">สายงาน</label><select id="c-field" name="fieldId">${FIELDS.map((f) => opt(f.id, f.name, f.id === (v.fieldId ?? FIELDS[0].id)))}</select>
        ${c ? html`<span class="hint">ถ้าเปลี่ยนสายงาน ให้บันทึกก่อน แล้วเปิดแก้ไขอีกครั้งเพื่อเลือกทักษะของสายใหม่</span>` : ''}</div>
      ${[1, 2, 3].map((n) => axisRow(n, v.axes?.[n - 1], c ? v.fieldId : null))}
    </fieldset>
    <fieldset class="form-group"><legend>3. การเรียน</legend>
      <div class="grid-2">
        <div class="field"><label for="c-mode">รูปแบบ</label><select id="c-mode" name="mode">${Object.entries(MODES).map(([k, label]) => opt(k, label, k === (v.mode ?? 'online')))}</select></div>
        <div class="field"><label for="c-hours">จำนวนชั่วโมง</label><input id="c-hours" name="hours" type="number" min="1" value="${v.hours ?? 6}"></div>
      </div>
      <div class="field"><label for="c-loc">สถานที่</label><input id="c-loc" name="location" maxlength="120" value="${v.location ?? ''}" placeholder="เช่น ห้องเรียน SkillBridge นิมมานฯ"><span class="hint">ต้องกรอกเมื่อเลือกออนไซต์</span></div>
      <div class="field"><label for="c-sched">วันเวลาเรียน</label><input id="c-sched" name="schedule" maxlength="120" value="${v.schedule ?? ''}" placeholder="เช่น เสาร์ 09:00–16:00 หรือ เรียนได้ทุกเวลา"></div>
      <label class="check"><input type="checkbox" name="free" ${v.free ? 'checked' : ''}> เรียนฟรี</label>
    </fieldset>
    <div class="actions"><button class="btn primary" type="submit">${c ? 'บันทึกการแก้ไข' : 'บันทึกคอร์ส'}</button>${c ? html`<a class="btn ghost" href="#/courses/${c.id}">ดูหน้าคอร์ส</a>` : ''}</div>
  </form>`;
}

function courses(state, _now, query = {}) {
  const editing = query.edit ? state.courses.find((c) => c.id === query.edit) : null;
  return html`<div class="two-col">
    ${courseForm(state, editing)}
    <div class="panel"><h2>คอร์สทั้งหมด (${state.courses.length})</h2><ul class="jobs course-list">${state.courses.map((c) => html`<li class="job-row ${editing?.id === c.id ? 'editing' : ''}">
      ${isImageUrl(c.imageUrl) ? html`<img class="course-thumb" src="${c.imageUrl}" alt="" loading="lazy">` : html`<span class="course-thumb art" title="รูปอัตโนมัติ อัปโหลดรูปเองเพื่อแทน">${courseArt(c)}</span>`}
      <span class="grow"><strong>${c.title}</strong><br><span class="muted small">${MODES[c.mode] ?? MODES.online} · ${fieldById(c.fieldId)?.name} · ${c.provider} · ${c.hours} ชม. ${c.free ? '· ฟรี' : ''} · เวิร์กช็อป ${state.workshops.filter((w) => w.courseId === c.id).length}</span></span>
      <span class="row wrap"><a class="btn small ghost" href="#/admin?tab=courses&edit=${encodeURIComponent(c.id)}">แก้ไข</a>
        <button class="btn small warn" type="button" data-action="adminCourseDelete" data-id="${c.id}">ลบ</button></span></li>`)}</ul></div>
  </div>`;
}

// Bangkok calendar date (YYYY-MM-DD) of an ISO time, for the date input.
const bkkDate = (iso) => new Date(Date.parse(iso) + 7 * 3600e3).toISOString().slice(0, 10);

// Create form, or the edit form for an existing workshop (?edit=<id>): every field prefilled.
function workshopForm(state, w = null, now) {
  const rules = w ? rulesOf(w) : DEFAULT_RULES;
  const field = fieldById(w?.fieldId ?? FIELDS[0].id);
  const last = w?.cohorts.at(-1);
  const rubricText = (w?.rubric ?? []).map((r) => `${r.label}|${r.weight}|${r.keywords.join(',')}`).join('\n');
  return html`<form class="panel admin-form" data-action="adminWorkshopSave" id="workshop-form">
    <div class="row between wrap"><h2>${w ? 'แก้ไขเวิร์กช็อป' : 'สร้างเวิร์กช็อป'}</h2>${w ? html`<a class="linkish cancel" href="#/admin?tab=workshops">ยกเลิกการแก้ไข</a>` : ''}</div>
    ${w ? html`<input type="hidden" name="id" value="${w.id}">` : ''}
    <fieldset class="form-group"><legend>1. ข้อมูลโจทย์</legend>
      <div class="field"><label for="w-title">ชื่อโจทย์ <span class="req">*</span></label><input id="w-title" name="title" required maxlength="120" value="${w?.title ?? ''}" placeholder="เช่น ออกแบบโปสเตอร์ประชาสัมพันธ์ร้านชุมชน"></div>
      <div class="grid-2">
        <div class="field"><label for="w-track">ชื่อสายที่แสดง <span class="req">*</span></label><input id="w-track" name="track" required maxlength="40" value="${w?.track ?? ''}" placeholder="เช่น กราฟิก"></div>
        <div class="field"><label for="w-course">อยู่ในคอร์ส <span class="req">*</span></label><select id="w-course" name="courseId" required>${opt('', 'เลือกคอร์ส', !w?.courseId)}${state.courses.map((c) => opt(c.id, `${c.title} (${MODES[c.mode] ?? MODES.online})`, c.id === w?.courseId))}</select></div>
      </div>
      <div class="field"><label for="w-image">รูปหน้าปกเวิร์กช็อป</label>
        ${isImageUrl(w?.imageUrl) ? html`<div class="cover-preview"><img src="${w.imageUrl}" alt="รูปหน้าปกปัจจุบัน"><span class="hint">รูปที่อัปโหลดไว้</span></div>` : ''}
        <input id="w-image" name="file" type="file" accept="image/jpeg,image/png,image/webp"><span class="hint">${w ? 'เลือกรูปใหม่เพื่อเปลี่ยน · ' : ''}แนวนอน ระบบตัดเป็น 1200×630 ให้ · ไม่ใส่ก็ได้ ระบบใช้พื้นสีให้</span>
        ${isImageUrl(w?.imageUrl) ? html`<label class="check"><input type="checkbox" name="removeImage"> ลบรูปที่อัปโหลด (กลับไปใช้พื้นสี)</label>` : ''}</div>
      <div class="field"><label for="w-ref">อ้างอิงบทเรียน (ไม่บังคับ)</label><input id="w-ref" name="courseRef" value="${w?.courseRef ?? ''}" placeholder="เช่น บทที่ 3–5"></div>
      <div class="field"><label for="w-out">สิ่งที่จะได้ฝึก</label><textarea id="w-out" name="outcomes" rows="3" placeholder="บรรทัดละข้อ">${(w?.learningOutcomes ?? []).join('\n')}</textarea><span class="hint">บรรทัดละข้อ</span></div>
    </fieldset>
    <fieldset class="form-group"><legend>2. ทักษะและเกณฑ์ให้คะแนน</legend>
      <div class="field"><label for="w-field">สายงาน (สำหรับกราฟทักษะ)</label><select id="w-field" name="fieldId">${FIELDS.map((f) => opt(f.id, f.name, f.id === field.id))}</select>
        ${w ? html`<span class="hint">ถ้าเปลี่ยนสายงาน ให้บันทึกก่อน แล้วเปิดแก้ไขอีกครั้งเพื่อเลือกทักษะของสายใหม่</span>` : ''}</div>
      ${w ? html`<div class="field"><span class="field-label">ทักษะที่ฝึก</span><div class="check-grid">${field.axes.map((a) => html`<label class="check"><input type="checkbox" name="axes" value="${a.id}" ${(w.axes ?? []).includes(a.id) ? 'checked' : ''}> ${a.name}</label>`)}</div></div>`
        : html`<div class="field"><label for="w-axes">ทักษะที่ฝึก</label><input id="w-axes" name="axes" placeholder="เช่น design.principles, design.color"><span class="hint">ใส่ id ทักษะคั่นด้วยจุลภาค · แก้เป็นช่องติ๊กได้หลังสร้าง</span></div>`}
      <div class="field"><label for="w-rubric">เกณฑ์ให้คะแนน <span class="req">*</span></label>
        <textarea id="w-rubric" name="rubric" rows="4" required placeholder="องค์ประกอบภาพ|60|กริด,ช่องว่าง&#10;การใช้สี|40|โทนสี,คอนทราสต์">${rubricText}</textarea>
        <span class="hint">บรรทัดละข้อ: ชื่อ|คะแนน|คำสำคัญ,คำสำคัญ · คะแนนรวมต้องเท่ากับ 100</span></div>
    </fieldset>
    <fieldset class="form-group"><legend>3. ผู้เรียนต้องส่งอะไร</legend>
      <div class="grid-3">${[['ruleText', 'คำอธิบายผลงาน', rules.text], ['ruleLink', 'ลิงก์ผลงาน', rules.link], ['ruleFiles', 'ไฟล์', rules.files]].map(([n, label, cur]) => html`<div class="field"><label for="w-${n}">${label}</label><select id="w-${n}" name="${n}">${Object.entries(RULE_LEVELS).map(([k, v]) => opt(k, v, k === cur))}</select></div>`)}</div>
      <div class="field"><span class="field-label">ชนิดไฟล์ที่รับ</span><div class="check-grid">${Object.entries(FILE_KINDS).map(([k, v]) => html`<label class="check"><input type="checkbox" name="kinds" value="${k}" ${rules.fileKinds.includes(k) ? 'checked' : ''}> ${v}</label>`)}</div></div>
      <div class="field"><label for="w-prompt">คำแนะนำการส่ง (ไม่บังคับ)</label><input id="w-prompt" name="prompt" maxlength="200" value="${rules.prompt ?? ''}" placeholder="เช่น แนบไฟล์โปสเตอร์และอธิบายแนวคิด"></div>
    </fieldset>
    <fieldset class="form-group"><legend>4. เวลา</legend>
      <div class="grid-2">
        <div class="field"><label for="w-limit">เวลาส่วนตัวหลังกดเริ่ม (วัน)</label><input id="w-limit" name="timeLimitDays" type="number" min="1" max="60" value="${w?.timeLimitDays ?? 7}"></div>
        <div class="field"><label for="w-deadline">${w ? 'ปิดรับรอบปัจจุบัน' : 'ส่งภายใน'} <span class="req">*</span></label><input id="w-deadline" name="deadline" type="date" required value="${last ? bkkDate(last.deadline) : ''}"></div>
      </div>
      ${w ? html`<span class="hint">เลื่อนวันออกไปเพื่อขยายเวลาหรือเปิดรอบนี้ใหม่</span>` : ''}
    </fieldset>
    <div class="actions"><button class="btn primary" type="submit">${w ? 'บันทึกการแก้ไข' : 'สร้างเวิร์กช็อป'}</button>${w ? html`<a class="btn ghost" href="#/workshops/${w.id}">ดูหน้าเวิร์กช็อป</a>` : ''}</div>
  </form>`;
}

function workshops(state, now, query = {}) {
  const editing = query.edit ? state.workshops.find((w) => w.id === query.edit) : null;
  return html`<div class="two-col">
    ${workshopForm(state, editing, now)}
    <div class="panel"><h2>เวิร์กช็อปทั้งหมด (${state.workshops.length})</h2><ul class="jobs ws-admin-list">${state.workshops.map((w) => {
      const c = w.cohorts.at(-1);
      const open = Date.parse(c.deadline) > Date.parse(now);
      const subs = state.submissions.filter((s) => s.workshopId === w.id).length;
      const course = state.courses.find((x) => x.id === w.courseId);
      return html`<li class="job-row ${editing?.id === w.id ? 'editing' : ''}"><span class="grow"><a href="#/workshops/${w.id}"><strong>${w.title}</strong></a><br>
        <span class="muted small">${w.track} · ${course?.title ?? 'ยังไม่อยู่ในคอร์ส'} · ส่งแล้ว ${subs} คน · ${open ? `ปิดรับ ${fmtDateTime(c.deadline)}` : 'ปิดรับแล้ว'}</span></span>
        <span class="row wrap"><a class="btn small ghost" href="#/admin?tab=workshops&edit=${encodeURIComponent(w.id)}">แก้ไข</a>
          ${open ? html`<button class="btn small warn" type="button" data-action="adminWorkshopClose" data-id="${w.id}">ปิดรุ่นนี้</button>` : html`<span class="status mute">ปิดแล้ว</span>`}</span></li>`;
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

// Drop-off detection: who is likely to stop, and why, so the team can reach out (LINE push is a later phase).
function dropoff(state, now) {
  const rows = atRiskUsers(state, now);
  return html`<p class="notice">คะแนนเสี่ยงคิดจากวันที่ไม่มีกิจกรรม งานที่เริ่มแล้วยังไม่จบ และเวลาส่วนตัวที่ใกล้หมด ผู้ใช้เห็นข้อความกระตุ้นจากมาสคอตบนหน้าหลักอยู่แล้ว</p>
    <div class="panel"><h2>เสี่ยงหลุด (${rows.length})</h2>${rows.length ? html`<ul class="jobs">${rows.map((r) => html`<li class="job-row">
      <span><a href="#/profile/${r.userId}"><strong>${name(state, r.userId)}</strong></a><br><span class="muted small">${r.reasons.join(' · ')} · ล่าสุด ${fmtDateTime(r.lastAt)}</span></span>
      <span class="status ${r.level === 'high' ? 'bad' : ''}">${r.level === 'high' ? 'เสี่ยงสูง' : 'เฝ้าดู'}</span></li>`)}</ul>` : html`<p class="empty">ยังไม่มีผู้ใช้ที่เสี่ยงหลุด</p>`}</div>`;
}

function certs(state) {
  const list = [...(state.certificates ?? [])].reverse();
  return html`<div class="panel"><h2>เกียรติบัตรที่ออกแล้ว (${list.length})</h2>${list.length ? html`<ul class="jobs">${list.map((c) => html`<li class="job-row">
    <span><a href="#/verify/${c.code}"><strong>${c.code}</strong></a> · ${c.holderName}<br><span class="muted small">${c.workshopTitle} · ${c.score}/100 · ${c.issuedOn}</span></span>
    ${c.revoked ? html`<span class="badge warn">เพิกถอนแล้ว</span>` : html`<button class="btn small warn" type="button" data-action="adminRevokeCertificate" data-code="${c.code}">เพิกถอน</button>`}</li>`)}</ul>` : html`<p class="empty">ยังไม่มีเกียรติบัตร</p>`}</div>`;
}

function pdpa(state) {
  const list = [...(state.dataRequests ?? [])].reverse();
  return html`<p class="notice">ตอบคำขอใช้สิทธิตาม PDPA ภายใน 30 วัน ลบบัญชีได้ที่ Supabase dashboard (Authentication → Users) แล้วกดปิดคำขอ</p>
    <div class="panel"><h2>คำขอ (${list.length})</h2>${list.length ? html`<ul class="jobs">${list.map((r) => html`<li class="job-row">
      <span><a href="#/profile/${r.userId}"><strong>${name(state, r.userId)}</strong></a> · ${DATA_REQUESTS[r.kind] ?? r.kind}<br><span class="muted small">${fmtDateTime(r.at)}${r.note ? ` · ${r.note}` : ''}</span></span>
      ${r.status === 'open' ? html`<button class="btn small" type="button" data-action="adminCloseDataRequest" data-id="${r.id}">ปิดคำขอ</button>` : html`<span class="badge ok">เสร็จแล้ว</span>`}</li>`)}</ul>` : html`<p class="empty">ยังไม่มีคำขอ</p>`}</div>`;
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

// "AI ทำงาน": live terminal of what the grading AI is doing (from public.ai_runs), plus 24-hour numbers.
function aiTab(state, now, ai = { status: 'demo', runs: [] }) {
  const runs = (ai.runs ?? []).map((r) => ({ ...r, userName: personOf(state, `sb:${r.userId}`)?.name ?? '' }));
  const st = aiStats(runs, now);
  const lines = terminalLines(runs);
  const tile = (label, value) => html`<div><span class="label">${label}</span><strong>${value}</strong></div>`;
  return html`<div class="panel ai-panel">
    <div class="row between wrap"><h2>AI กำลังทำอะไร</h2>
      <span class="row wrap">${ai.live ? html`<span class="live-dot">สด</span>` : ''}<button class="btn small ghost" type="button" data-local="ai-refresh">โหลดใหม่</button></span></div>
    <div class="analysis-summary ai-stats">${tile('งาน 24 ชม.', st.total)}${tile('สำเร็จ', st.ok)}${tile('ผิดพลาด', st.error)}${tile('ถูกจำกัดโควตา', st.denied)}
      ${tile('กำลังทำ', st.running)}${tile('เวลาเฉลี่ย', st.avgSeconds === null ? '-' : `${st.avgSeconds} วิ`)}${tile('tokens 24 ชม.', st.tokens.toLocaleString('en-US'))}${tile('โมเดลล่าสุด', st.model || '-')}</div>
    ${ai.status === 'demo' ? html`<p class="notice">ดูได้เมื่อเข้าสู่ระบบด้วยบัญชีแอดมินจริง และ push migration ai_runs แล้ว · บัญชีสาธิตใช้ AI จำลองในเบราว์เซอร์ จึงไม่มีบันทึก</p>` : ''}
    ${ai.status === 'error' ? html`<p class="notice warn">${ai.error}</p>` : ''}
    <div class="terminal" role="log" aria-live="polite" aria-label="บันทึกการทำงานของ AI">
      <div class="terminal-bar"><span></span><span></span><span></span><code>assess-skills · ai_runs</code></div>
      <pre>${ai.status === 'loading' ? html`<span class="t-step">กำลังโหลด…</span>` : lines.length
        ? lines.map((l) => html`<span class="t-line t-${l.kind}"><span class="t-time">[${l.time}]</span> ${l.text}</span>`)
        : html`<span class="t-step">ยังไม่มีงาน AI · รอคำขอแรก…</span>`}<span class="t-cursor">▌</span></pre>
    </div>
    <p class="muted small">เก็บเฉพาะจำนวนคำตอบ ระดับที่ได้ เวลา และจำนวน token ไม่เก็บข้อความที่ผู้ใช้ตอบ · แสดง 150 งานล่าสุด</p>
  </div>`;
}

export function renderAdmin(state, query = {}, now = new Date().toISOString(), realState = { status: 'need-real-admin' }, aiState = { status: 'demo', runs: [] }) {
  if (!isAdmin(me(state))) {
    return String(html`<header class="hero"><h1>สำหรับทีมงานเท่านั้น</h1><p class="lede">หน้านี้เปิดได้เฉพาะบัญชีผู้ดูแลระบบ</p></header>`);
  }
  const current = TABS.some(([t]) => t === query.tab) ? query.tab : 'overview';
  const body = { overview, users, courses, workshops, problems, safety, audit, dropoff, certs, pdpa }[current];
  return String(html`<header class="hero"><p class="eyebrow">ผู้ดูแลระบบ</p><h1>${TABS.find(([t]) => t === current)[1]}</h1>
      <nav class="tabs admin-tabs" aria-label="หมวดผู้ดูแลระบบ">${TABS.map(([t, label]) => html`<a href="#/admin?tab=${t}" ${t === current ? html`aria-current="page"` : ''}>${label}</a>`)}</nav>
    </header>
    ${current === 'real' ? real(realState) : current === 'ai' ? aiTab(state, now, aiState) : body(state, now, query)}`);
}

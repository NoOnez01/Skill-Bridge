// Courses (#/courses, #/courses/:id): online or onsite. Every workshop lives inside a course, so the workshop list
// is the course catalogue. Default list shows courses that have workshops; ?all=1 shows the full catalogue.

import { isImageUrl } from '../../domain/profile-images.js';
import { courseArt } from '../course-art.js';
import { html } from '../html.js';
import { fmtDate, back, notFound, arrow } from '../format.js';
import { MODES, workshopsOf } from '../../domain/course.js';
import { fieldById } from '../../data/skills/fields.js';
import { bestGrade } from '../../domain/workshop.js';

const openCohort = (w, now) => w.cohorts.find((c) => Date.parse(c.deadline) >= Date.parse(now)) ?? w.cohorts.at(-1);

export const modeBadge = (c) => html`<span class="mode ${c.mode === 'onsite' ? 'onsite' : 'online'}">${c.mode === 'onsite' ? '📍' : '💻'} ${MODES[c.mode] ?? MODES.online}</span>`;

function courseCard(state, c) {
  const n = workshopsOf(state, c.id).length;
  return html`<a class="card course-card" href="#/courses/${c.id}">
    ${isImageUrl(c.imageUrl) ? html`<img class="course-card-img" src="${c.imageUrl}" alt="" loading="lazy">` : html`<div class="course-card-img art">${courseArt(c)}</div>`}
    <div class="row between wrap">${modeBadge(c)}${c.free ? html`<span class="chip done">เรียนฟรี</span>` : html`<span class="chip">มีค่าเรียน</span>`}</div>
    <h3>${c.title}</h3>
    ${c.summary ? html`<p class="small course-summary">${c.summary}</p>` : ''}
    <p class="muted small">${c.provider} · ${fieldById(c.fieldId)?.name ?? ''} · ${c.hours} ชม.</p>
    ${c.mode === 'onsite' && c.location ? html`<p class="small">${c.location}</p>` : ''}
    <div class="row between"><span class="chip ${n ? 'sponsor' : ''}">${n ? `เวิร์กช็อป ${n} โจทย์` : 'ยังไม่มีเวิร์กช็อป'}</span><span class="go">ดูคอร์ส ${arrow()}</span></div>
  </a>`;
}

export function renderCourses(state, query = {}) {
  const mode = Object.hasOwn(MODES, query.mode) ? query.mode : '';
  const all = query.all === '1';
  const list = (state.courses ?? [])
    .filter((c) => all || workshopsOf(state, c.id).length)
    .filter((c) => !mode || (c.mode ?? 'online') === mode);
  const link = (m, label) => html`<a href="#/courses?${new URLSearchParams({ ...(m ? { mode: m } : {}), ...(all ? { all: '1' } : {}) })}" ${mode === m ? html`aria-current="page"` : ''}>${label}</a>`;
  return String(html`<header class="hero"><p class="eyebrow">คอร์สและเวิร์กช็อป</p><h1>เรียนคอร์ส แล้วพิสูจน์ฝีมือด้วยเวิร์กช็อปในคอร์ส</h1>
      <p class="lede">เลือกเรียนออนไลน์หรือมาเรียนที่ห้องเรียน แต่ละคอร์สมีโจทย์เวิร์กช็อปให้ส่งงานจริง ผลงานที่ทำจบจะขึ้นพอร์ตของคุณ</p>
      <nav class="tabs" aria-label="รูปแบบการเรียน">${link('', 'ทั้งหมด')}${link('online', 'ออนไลน์')}${link('onsite', 'ออนไซต์')}</nav></header>
    <p class="list-meta">${all ? `คอร์สทั้งหมด ${list.length} คอร์ส` : `คอร์สที่มีเวิร์กช็อป ${list.length} คอร์ส`} ·
      <a href="#/courses?${new URLSearchParams({ ...(mode ? { mode } : {}), ...(all ? {} : { all: '1' }) })}">${all ? 'ดูเฉพาะคอร์สที่มีเวิร์กช็อป' : 'ดูคอร์สทั้งหมด'}</a></p>
    ${list.length ? html`<div class="course-grid">${list.map((c) => courseCard(state, c))}</div>` : html`<p class="empty">ยังไม่มีคอร์สแบบนี้</p>`}`);
}

export function renderCourseDetail(state, id, now) {
  const c = (state.courses ?? []).find((x) => x.id === id);
  if (!c) return String(notFound('คอร์สนี้'));
  const ws = workshopsOf(state, c.id);
  const field = fieldById(c.fieldId);
  const img = isImageUrl(c.imageUrl) ? c.imageUrl : '';
  return String(html`<header class="hero has-cover">${back('#/courses', 'คอร์สทั้งหมด')}
      ${img ? html`<img class="course-cover-img" src="${img}" alt="ภาพหน้าปกคอร์ส ${c.title}">` : html`<div class="course-cover-img art">${courseArt(c, { label: `ภาพหน้าปกคอร์ส ${c.title}` })}</div>`}
      <p class="row wrap">${modeBadge(c)}${c.free ? html`<span class="chip done">เรียนฟรี</span>` : ''}</p>
      <h1>${c.title}</h1>${c.summary ? html`<p class="lede">${c.summary}</p>` : ''}<p class="muted">${c.provider} · ${field?.name ?? ''} · ${c.hours} ชั่วโมง</p></header>
    <div class="two-col">
      <div class="col">
        <div class="panel"><h2>${c.mode === 'onsite' ? 'เรียนที่ไหน เมื่อไร' : 'เรียนออนไลน์'}</h2>
          ${c.mode === 'onsite'
            ? html`<ul class="ticks"><li>สถานที่: ${c.location || 'แจ้งภายหลัง'}</li><li>เวลา: ${c.schedule || 'แจ้งภายหลัง'}</li></ul>`
            : html`<ul class="ticks"><li>${c.schedule || 'เรียนได้ทุกเวลา'}</li>${c.url && c.url !== '#' ? html`<li><a href="${c.url}" target="_blank" rel="noopener">ไปที่บทเรียน ${arrow()}</a></li>` : html`<li class="muted">ไม่มีลิงก์บทเรียน เรียนผ่านเวิร์กช็อปในคอร์สนี้</li>`}</ul>`}</div>
        <div class="panel"><h2>ทักษะที่คอร์สนี้สอน</h2><ul class="ticks">${(c.axes ?? []).map((a) => html`<li>${field?.axes.find((x) => x.id === a.axisId)?.name ?? a.axisId}</li>`)}</ul></div>
      </div>
      <div class="col"><div class="panel"><h2>เวิร์กช็อปในคอร์สนี้</h2>
        ${ws.length ? html`<ul class="ws-list">${ws.map((w) => {
          const co = openCohort(w, now);
          const mine = state.submissions.find((s) => s.userId === state.session && s.workshopId === w.id && s.cohortId === co.id);
          const best = mine ? bestGrade(mine) : null;
          return html`<li><a class="card ws-card" href="#/workshops/${w.id}">${isImageUrl(w.imageUrl) ? html`<img class="ws-thumb" src="${w.imageUrl}" alt="" loading="lazy">` : ''}<h3>${w.title}</h3>
            <ul class="meta"><li>ส่งภายใน ${fmtDate(co.deadline)}</li><li>มีเวลา ${w.timeLimitDays ?? 7} วันหลังกดเริ่ม</li></ul>
            <div class="row wrap">${co.sponsorEmployerId ? html`<span class="chip sponsor">มีบริษัทสนับสนุน</span>` : ''}${mine ? html`<span class="chip ${best === null ? 'doing' : 'done'}">${best === null ? `ส่งแล้ว ${mine.versions.length} ฉบับ` : `ตรวจแล้ว ${best}/100`}</span>` : ''}</div></a></li>`;
        })}</ul>` : html`<p class="empty">คอร์สนี้ยังไม่มีเวิร์กช็อป</p>`}</div></div>
    </div>`);
}

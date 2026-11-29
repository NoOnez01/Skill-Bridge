// Skill results: radar (Current vs Aim), per-axis evidence + reference, gaps → recommendations, re-checks, privacy.

import { html } from '../html.js';
import { arrow } from '../format.js';
import { radarSvg } from '../radar.js';
import { FIELDS, LEVELS, LEVEL_TH, fieldById } from '../../data/skills/fields.js';
import { axisRecord, workshopEvidenceFor, isPreliminary, recommend, quota } from '../../domain/assessment.js';
import { analyzeSkills, STATUS_TH } from '../../domain/skill-analysis.js';
import { engineLabel } from '../../domain/assessor.js';

const CONF_TH = { low: 'ความมั่นใจต่ำ', mid: 'ความมั่นใจกลาง', high: 'ความมั่นใจสูง' };
const SOURCE_TH = { assessment: 'แบบประเมิน', recheck: 'วัดเพิ่ม', workshop: 'เวิร์กช็อป' };

export const assessedFields = (state, userId) =>
  [...new Set(state.assessments.filter((a) => a.userId === userId).map((a) => a.fieldId))];

// Field shown on the profile: the target if it has been assessed, else the most recently assessed one.
export function profileFieldOf(state, userId) {
  const fields = assessedFields(state, userId);
  const target = state.skillPrefs?.[userId]?.targetFieldId;
  if (target && fields.includes(target)) return target;
  const latest = state.assessments.filter((a) => a.userId === userId).at(-1);
  return latest?.fieldId ?? null;
}

const recordFor = (state, userId, fieldId) =>
  axisRecord(fieldId, state.assessments.filter((a) => a.userId === userId), workshopEvidenceFor(state, userId, fieldId));

// 5-step meter: filled up to the current level, a ring on the aim.
const meter = (level, aim) => html`<ol class="level-meter" aria-hidden="true">${LEVELS.map((_, i) => html`<li class="${level !== null && i <= level ? 'on' : ''} ${i === aim ? 'aim' : ''}"></li>`)}</ol>`;

// Result analysis under the radar: an overall summary, then per skill: level, what it means, gap to aim, next step.
function analysisPanel(an, field, rec, fieldId, forViewer, latest) {
  const names = (list) => list.map((x) => x.name).join(', ');
  const notes = Object.fromEntries((latest?.result.axes ?? []).filter((a) => a.note).map((a) => [a.axisId, a.note]));
  return html`<div class="skill-analysis">
    <div class="row between wrap"><h3>ผลวิเคราะห์ทักษะ</h3>${latest ? html`<span class="chip">ตรวจโดย ${engineLabel(latest.result.engine)}</span>` : ''}</div>
    <div class="analysis-summary">
      <div><span class="label">ภาพรวม</span><strong>${an.overall ? an.overall.label : 'ยังไม่มีผล'}</strong></div>
      <div><span class="label">ถึงเป้าหมายแล้ว</span><strong>${an.reached}/${field.axes.length} ทักษะ</strong></div>
      ${an.strengths.length ? html`<div><span class="label">จุดแข็ง</span><strong>${names(an.strengths)}</strong></div>` : ''}
      ${an.focus.length ? html`<div><span class="label">ควรพัฒนาก่อน</span><strong>${names(an.focus)}</strong></div>` : ''}
    </div>
    <ul class="analysis-list">${an.axes.map((x) => {
      const r = rec[x.axisId];
      const a = field.axes.find((ax) => ax.id === x.axisId);
      return html`<li class="analysis-item ${x.status}">
        <div class="row between wrap"><strong>${x.name}</strong><span class="status-chip ${x.status}">${STATUS_TH[x.status]}</span></div>
        ${meter(x.level, x.aim)}
        <p class="small"><span class="muted">ระดับตอนนี้</span> <strong>${x.label}</strong> <span class="muted">· เป้าหมาย ${x.aimLabel}</span></p>
        ${x.now ? html`<p class="small"><strong>แปลว่า:</strong> ${x.now}</p>` : html`<p class="small muted">ยังไม่มีหลักฐานสำหรับทักษะนี้ จึงยังไม่ให้ระดับ</p>`}
        ${notes[x.axisId] ? html`<p class="small ai-note"><strong>ความเห็นจาก AI:</strong> ${notes[x.axisId]}</p>` : ''}
        ${x.next && x.status !== 'above' ? html`<p class="small"><strong>${x.level === null ? 'เริ่มจาก' : 'ก้าวต่อไป'}:</strong> ${x.next}</p>` : ''}
        ${r?.level !== null && r?.level !== undefined ? html`<details class="evidence"><summary>หลักฐานและที่มา · ${CONF_TH[r.confidence]}</summary>
          <ul class="plain small">${r.evidence.map((e) => html`<li>${e.url ? html`<a href="${e.url}" target="_blank" rel="noopener noreferrer">${e.quote}</a>` : html`"${e.quote}"`}</li>`)}</ul>
          <p class="muted small">ที่มา: ${r.sources.map((s) => SOURCE_TH[s]).join(', ')} · อ้างอิง <a href="${a.ref.url}" target="_blank" rel="noopener">${a.ref.framework}</a> (ข้อมูลตัวอย่าง)</p></details>` : ''}
        ${forViewer ? '' : html`<button class="btn small ghost" type="button" data-action="draftStart" data-target-field-id="${fieldId}" data-kind="axis" data-axis-id="${x.axisId}">${x.level === null ? 'วัดทักษะนี้' : 'วัดเพิ่มเฉพาะทักษะนี้'}</button>`}
      </li>`;
    })}</ul>
  </div>`;
}

export function skillGraphPanel(state, userId, fieldId, { forViewer = false } = {}) {
  const field = fieldById(fieldId);
  const rec = recordFor(state, userId, fieldId);
  const prelim = isPreliminary(rec);
  return html`<section class="panel skill-panel">
    <div class="row between wrap"><h2>ทักษะสาย${field.name}</h2>${prelim ? html`<span class="badge warn">ประเมินเบื้องต้น</span>` : html`<span class="badge ok">ยืนยันด้วยหลักฐานแล้ว</span>`}</div>
    ${radarSvg({ axes: field.axes.map((a) => ({ label: a.name, current: rec[a.id].level, aim: a.aim })), title: `กราฟทักษะสาย${field.name}` })}
    ${analysisPanel(analyzeSkills(rec, field), field, rec, fieldId, forViewer, state.assessments.filter((a) => a.userId === userId && a.fieldId === fieldId).at(-1))}
  </section>`;
}

export function renderSkills(state, fieldId, now) {
  const uid = state.session;
  const fields = assessedFields(state, uid);
  if (!fields.length) {
    return String(html`<header class="hero"><p class="eyebrow">ทักษะของฉัน</p><h1>ยังไม่มีกราฟทักษะ</h1>
      <p class="lede">ทำแบบประเมิน 5 นาที แล้วดูว่าทักษะตอนนี้ห่างจากที่สายงานต้องการแค่ไหน</p>
      <div class="hero-cta"><a class="btn primary" href="#/assessment">เริ่มประเมิน ${arrow()}</a></div></header>`);
  }
  const fid = fields.includes(fieldId) ? fieldId : profileFieldOf(state, uid);
  const field = fieldById(fid);
  const prefs = state.skillPrefs[uid] ?? { targetFieldId: null, hideGraph: false };
  const rec = recordFor(state, uid, fid);
  const recs = recommend(rec, field, state.courses, state.workshops);
  const latestFull = state.assessments.filter((a) => a.userId === uid && a.kind === 'full').at(-1);
  const left = quota(state.assessments, uid, now);
  return String(html`
    <header class="hero"><p class="eyebrow">ทักษะของฉัน</p><h1>${field.name}</h1>
      <p class="lede">กราฟเทียบทักษะตอนนี้กับระดับที่สายงานต้องการ และผลวิเคราะห์ว่าแต่ละทักษะอยู่ระดับไหน ต้องทำอะไรต่อ</p>
      <div class="row wrap">${fields.map((f) => html`<a class="chip ${f === fid ? 'sponsor' : ''}" href="#/skills/${f}">${fieldById(f).name}${prefs.targetFieldId === f ? ' (เป้าหมาย)' : ''}</a>`)}</div>
      <div class="hero-cta"><a class="btn ghost" href="#/assessment">ประเมินใหม่ (เหลือ ${left.fullLeft} ครั้ง)</a></div>
    </header>
    <div class="two-col">
      <div class="col">${skillGraphPanel(state, uid, fid)}</div>
      <div class="col">
        <section class="panel"><h2>ควรเรียนอะไรต่อ</h2>
          ${recs.length ? html`<ul class="reco">${recs.map((r) => html`<li><strong>${field.axes.find((a) => a.id === r.axisId).name}</strong>
            <span class="muted small">${r.items[0]?.why ?? ''}</span>
            <ul class="plain">${r.items.map((it) => html`<li><span class="chip">${it.kind === 'course' ? 'คอร์ส' : 'เวิร์กช็อป'}</span>
              ${it.kind === 'workshop' ? html`<a href="#/workshops/${it.id}">${it.title}</a>` : html`${it.title} <span class="muted small">${it.provider}</span>`}</li>`)}</ul></li>`)}</ul>
            <p class="muted small">คอร์สในต้นแบบเป็นข้อมูลตัวอย่างจากหลายเว็บ (สมมติ)</p>`
          : html`<p class="muted">ทักษะที่วัดแล้วถึงระดับเป้าหมายครบ หรือยังไม่มีทักษะที่วัดได้</p>`}
        </section>
        ${latestFull ? html`<section class="panel"><h2>สายงานที่เหมาะกับคุณ</h2><ul class="plain">
          ${latestFull.result.fieldFit.map((f) => html`<li><strong>${fieldById(f.fieldId)?.name}</strong> <span class="muted small">${Math.round(f.score * 100)}% · ${f.reason}</span>
            ${prefs.targetFieldId === f.fieldId ? html`<span class="badge ok">เป้าหมาย</span>` : html`<button class="linkish" type="button" data-action="setTargetField" data-field-id="${f.fieldId}">ตั้งเป็นเป้าหมาย</button>`}</li>`)}
        </ul></section>` : ''}
      </div>
    </div>`);
}

export const FIELD_IDS = FIELDS.map((f) => f.id);

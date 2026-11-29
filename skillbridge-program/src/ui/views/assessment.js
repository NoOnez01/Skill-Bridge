// The 5-minute skill assessment: choose a target (or let AI suggest) → 8 interest items → pick a field → 3 problems.

import { html } from '../html.js';
import { arrow } from '../format.js';
import { FIELDS, fieldById } from '../../data/skills/fields.js';
import { PART1_ITEMS } from '../../data/skills/part1.js';
import { problemById } from '../../data/skills/problems.js';
import { fieldFit, riasecScores, quota } from '../../domain/assessment.js';

const hero = (title, lede, extra = '') => html`<header class="hero"><p class="eyebrow">ประเมินทักษะ</p><h1>${title}</h1><p class="lede">${lede}</p>${extra}</header>`;
const cancel = () => html`<button class="linkish cancel" type="button" data-action="draftCancel">ยกเลิกแบบประเมิน</button>`;
const progress = (k, n) => html`<div class="bar" aria-hidden="true"><span style="width:${Math.round((k / n) * 100)}%"></span></div>`;

function start(state, now) {
  const left = quota(state.assessments, state.session, now);
  const target = state.skillPrefs[state.session]?.targetFieldId;
  return html`${hero('ประเมินทักษะใน 5 นาที', 'ตอบคำถามสั้น ๆ 8 ข้อ และโจทย์ปัญหา 3 ข้อ แล้วดูกราฟทักษะของคุณเทียบกับที่สายงานต้องการ พร้อมคอร์สที่ควรเรียนต่อ',
    html`<p class="muted">เหลือ ${left.fullLeft} ครั้งในเดือนนี้ (ฟรีเดือนละ 3 ครั้ง)</p>`)}
    <section class="band">
      <div class="band-head"><p class="eyebrow">ขั้นที่ 1</p><h2 class="section-title">คุณมีสายงานเป้าหมายแล้วหรือยัง</h2></div>
      <div class="pick-fields">
        ${FIELDS.map((f) => html`<button type="button" class="persona-pick ${f.id === target ? 'current' : ''}" data-action="draftStart" data-target-field-id="${f.id}" ${left.fullLeft ? '' : 'disabled'}>
          <span class="grow"><strong>${f.name}</strong><span class="muted">${f.axes.slice(0, 3).map((a) => a.name).join(' · ')}</span></span></button>`)}
      </div>
      <div class="row wrap" style="margin-top:16px">
        <button type="button" class="btn primary" data-action="draftStart" data-target-field-id="" ${left.fullLeft ? '' : 'disabled'}>ยังไม่แน่ใจ ให้ AI แนะนำ ${arrow()}</button>
      </div>
      <p class="notice" style="margin-top:16px">ผลครั้งแรกเป็นการประเมินเบื้องต้น จะแม่นขึ้นเมื่อคุณทำเวิร์กช็อปหรือวัดเพิ่มทีละแกน · โจทย์ คำอธิบายระดับ และคอร์สในต้นแบบนี้เป็นข้อมูลตัวอย่าง</p>
    </section>`;
}

function part1(d) {
  const k = d.part1.length;
  const item = PART1_ITEMS[k];
  return html`${hero(`ข้อ ${k + 1}/${PART1_ITEMS.length}`, item.text)}
    <div class="panel stack-form">${progress(k, PART1_ITEMS.length + 3)}
      <div class="pick-cols">${item.options.map((o, i) => html`<button type="button" class="persona-pick" data-action="draftPart1" data-item-id="${item.id}" data-choice="${i}"><span class="grow"><strong>${o.label}</strong></span></button>`)}</div>
      <div class="actions"><button class="btn ghost" type="button" data-action="draftSkip" data-item-id="${item.id}">ข้ามข้อนี้</button>${cancel()}</div></div>`;
}

function pick(d) {
  const fits = fieldFit(riasecScores(d.part1));
  return html`${hero('สายงานที่น่าจะเหมาะกับคุณ', 'จากคำตอบ 8 ข้อ AI แนะนำ 3 สายนี้ เลือกหนึ่งสายเพื่อทำโจทย์ปัญหาต่อ คุณวัดสายอื่นเพิ่มทีหลังได้')}
    <div class="grid">${fits.map((f) => html`<div class="card stack-form">
      <h3>${fieldById(f.fieldId).name}</h3><p class="muted small">${f.reason}</p>
      <p class="small">ตรงกับคุณ ${Math.round(f.score * 100)}%</p>
      <button type="button" class="btn primary" data-action="draftPick" data-field-id="${f.fieldId}">เลือกสายนี้ ${arrow()}</button></div>`)}</div>
    <div class="actions">${cancel()}</div>`;
}

function part2(d, reviews = {}) {
  const p = problemById(d.current);
  const k = d.part2.length;
  const total = d.kind === 'axis' ? 2 : 3;
  const canSkip = !(d.part2.every((a) => a.skipped) && k === total - 1);
  return html`${hero(`โจทย์ ${k + 1}/${total}`, fieldById(d.fieldId).name, reviews[d.current] ? html`<span class="chip done">ผ่านการตรวจจากทีมงานแล้ว</span>` : html`<span class="chip">ร่าง ยังไม่ผ่านผู้เชี่ยวชาญ</span>`)}
    <form class="panel stack-form" data-action="draftPart2" data-problem-id="${p.id}">
      ${progress(PART1_ITEMS.length + k, PART1_ITEMS.length + 3)}
      <h2>${p.text}</h2>
      <fieldset class="options"><legend>คุณจะเลือกวิธีไหน</legend>
        ${p.options.map((o, i) => html`<label class="radio"><input type="radio" name="choice" value="${i}" required> ${o.label}</label>`)}
      </fieldset>
      <label for="reason-${p.id}">${p.reasonPrompt}</label>
      <input id="reason-${p.id}" name="reason" maxlength="200" autocomplete="off" placeholder="เช่น เพราะ…">
      <div class="actions">${canSkip ? html`<button class="btn ghost" type="button" data-action="draftSkip" data-problem-id="${p.id}">ข้ามโจทย์นี้</button>` : ''}
        <button class="btn primary" type="submit">ถัดไป ${arrow()}</button>${cancel()}</div>
      ${canSkip ? html`<p class="muted small">ข้ามได้ ทักษะที่โจทย์นี้วัดจะขึ้นว่า "ยังไม่ได้วัด" จนกว่าจะวัดเพิ่มทีละแกน</p>` : html`<p class="muted small">ต้องตอบอย่างน้อย 1 โจทย์ จึงข้ามข้อสุดท้ายไม่ได้</p>`}
    </form>`;
}

const analysing = () => html`${hero('กำลังวิเคราะห์…', 'AI กำลังประเมินคำตอบตามเกณฑ์ของแต่ละทักษะ (ในต้นแบบนี้เป็น AI จำลอง)')}
  <div class="panel"><p>รอสักครู่</p><button class="btn" type="button" data-real="assess-retry">ลองวิเคราะห์อีกครั้ง</button></div>`;

// Optional last step: link work done before (portfolio, GitHub, Behance, Drive…) and say which skills it shows.
function attach(d) {
  const field = fieldById(d.fieldId);
  const list = d.attachments ?? [];
  return html`${hero('แนบงานที่เคยทำ', 'ไม่บังคับ แนบลิงก์ผลงานเดิมได้สูงสุด 3 ชิ้น ใช้เป็นหลักฐานประกอบและเพิ่มความมั่นใจของผลประเมิน')}
    <div class="two-col">
      <form class="panel stack-form" data-action="draftAttach">
        <h2>เพิ่มงาน</h2>
        <label for="att-title">ชื่องาน</label><input id="att-title" name="title" maxlength="80" required placeholder="เช่น เว็บร้านกาแฟของเพื่อน">
        <label for="att-url">ลิงก์</label><input id="att-url" name="url" type="url" maxlength="300" required placeholder="https://">
        <label for="att-note">ทำอะไรในงานนี้ (สั้น ๆ)</label><input id="att-note" name="note" maxlength="300">
        <fieldset class="options"><legend>งานนี้แสดงทักษะไหน</legend>
          ${field.axes.map((a) => html`<label class="radio"><input type="checkbox" name="axes" value="${a.id}"> ${a.name}</label>`)}
        </fieldset>
        <p class="muted small">งานที่แนบเป็นหลักฐานประกอบ ระบบยังตรวจเนื้องานจริงไม่ได้ จึงไม่ปรับระดับทักษะจากงานนี้โดยตรง</p>
        <button class="btn" type="submit" ${list.length >= 3 ? 'disabled' : ''}>เพิ่มงานนี้</button>
      </form>
      <div class="panel stack-form">
        <h2>งานที่แนบแล้ว (${list.length}/3)</h2>
        ${list.length ? html`<ul class="plain">${list.map((w, i) => html`<li><a href="${w.url}" target="_blank" rel="noopener noreferrer">${w.title}</a>
            <span class="muted small">${w.axes.map((id) => field.axes.find((a) => a.id === id)?.name).join(', ')}</span>
            <button class="linkish" type="button" data-action="draftDetach" data-index="${i}">เอาออก</button></li>`)}</ul>`
          : html`<p class="muted">ยังไม่ได้แนบงาน</p>`}
        <p class="muted small">${list.length ? 'พร้อมแล้วกดวิเคราะห์ผล หรือข้ามขั้นนี้ถ้าไม่อยากใช้งานที่แนบ' : 'ไม่มีงานเดิมก็ข้ามขั้นนี้ได้เลย'}</p>
        <div class="actions"><button class="btn ghost" type="button" data-action="draftFinish" data-skip="true">ข้ามขั้นนี้</button>
          ${list.length ? html`<button class="btn primary" type="button" data-action="draftFinish">วิเคราะห์ผล ${arrow()}</button>` : ''}${cancel()}</div>
      </div>
    </div>`;
}

export function renderAssessment(state, now) {
  const d = state.drafts[state.session];
  if (!d) return String(start(state, now));
  if (d.stage === 'part1') return String(part1(d));
  if (d.stage === 'pick') return String(pick(d));
  if (d.stage === 'attach') return String(attach(d));
  if (d.current) return String(part2(d, state.problemReviews));
  return String(analysing());
}

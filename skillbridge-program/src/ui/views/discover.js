// Career discovery (#/discover): indirect story quiz + two open questions → personality, avatar, career fit and
// hybrid workshop recommendations. Users only; the result shows until they retake it.

import { html } from '../html.js';
import { arrow } from '../format.js';
import { me } from '../../selectors.js';
import { SCENARIOS, OPEN_PROMPTS } from '../../data/discovery.js';
import { LETTERS, LETTER_TH, recommendWorkshops } from '../../domain/discovery.js';
import { AVATAR_PARTS } from '../../domain/avatar.js';
import { fieldById } from '../../data/skills/fields.js';
import { avatarSvg, discoveryOf } from '../avatar-svg.js';
import { mascotSvg } from './growth.js';

function quiz(again) {
  return html`<header class="hero"><div class="discover-head">${mascotSvg('cheer', 110)}<div>
      <p class="eyebrow">ค้นหาตัวตน · 3 นาที</p><h1>เมืองปุยเมฆ: คุณจะทำอะไร?</h1>
      <p class="lede">ไม่มีคำตอบถูกผิด เลือกสิ่งที่คุณน่าจะทำจริง ๆ แล้วเราจะบอกว่าคุณเป็นคนแบบไหน เหมาะกับสายงานอะไร พร้อมตัวการ์ตูนประจำตัว</p></div></div></header>
    <form class="stack-form discover-form" data-action="saveDiscovery">
      ${SCENARIOS.map((s, i) => html`<fieldset class="panel scene"><legend><span class="step-no">${i + 1}</span>${s.scene}</legend>
        <div class="choices">${s.options.map((o, j) => html`<label class="choice"><input type="radio" name="${s.id}" value="${j}" required><span>${o.label}</span></label>`)}</div></fieldset>`)}
      <div class="panel"><h2>เล่าเพิ่มอีกนิด (ไม่บังคับ)</h2>
        <p class="muted small">AI อ่านเพื่อหาความสนใจแฝง (ตอนนี้เป็นระบบจำลอง) เราไม่เก็บข้อความนี้ เก็บแค่คำสำคัญที่พบ</p>
        ${OPEN_PROMPTS.map((p) => html`<label for="${p.id}">${p.text}</label><textarea id="${p.id}" name="${p.id}" rows="3" maxlength="500"></textarea>`)}</div>
      <div class="row wrap"><button class="btn primary" type="submit">ดูผลของฉัน ${arrow()}</button>${again ? html`<a class="btn ghost" href="#/discover">ยกเลิก</a>` : ''}</div>
    </form>`;
}

function result(state, p, d) {
  const body = AVATAR_PARTS.body[d.avatar.body];
  const top = [...LETTERS].sort((a, b) => d.riasec[b] - d.riasec[a]).slice(0, 2);
  const recs = recommendWorkshops(state, p.id, d);
  return html`<header class="hero"><div class="discover-head">${avatarSvg(d.avatar, { size: 140, label: 'ตัวการ์ตูนของคุณ' })}<div>
      <p class="eyebrow">ผลค้นหาตัวตน</p><h1>คุณคือ "${body.name}"</h1>
      <p class="lede">คนที่${LETTER_TH[top[0]]}และ${LETTER_TH[top[1]]} ${body.trait}</p>
      <div class="hero-cta"><a class="btn primary" href="#/assessment">วัดทักษะต่อ ${arrow()}</a><a class="btn ghost" href="#/discover?retake=1">ทำใหม่</a></div></div></div></header>
    <div class="two-col">
      <div class="col">
        <div class="panel"><h2>ความสนใจของคุณ (RIASEC)</h2><ul class="breakdown">${LETTERS.map((k) => html`<li><div class="crit-row"><span>${LETTER_TH[k]} (${k})</span><span class="num small">${Math.round(d.riasec[k] * 100)}%</span></div><div class="bar"><span style="width:${Math.round(d.riasec[k] * 100)}%"></span></div></li>`)}</ul>
          <p class="muted small">โมเดล Holland RIASEC · ข้อมูลตัวอย่าง ยังไม่ผ่านการทดสอบทางจิตวิทยา</p></div>
        ${d.keywords?.length ? html`<div class="panel"><h2>สิ่งที่ AI อ่านเจอจากคำตอบ</h2><p class="muted small">ระบบจำลองจับคำสำคัญจากข้อความที่คุณเล่า</p>
          <div class="row wrap">${d.keywords.map((k) => html`<span class="chip">${k.word} · ${LETTER_TH[k.letter]}</span>`)}</div></div>` : ''}
      </div>
      <div class="col">
        <div class="panel"><h2>สายงานที่เหมาะกับคุณ</h2><ol class="fit-list">${(d.fit ?? []).slice(0, 3).map((f) => html`<li>
          <div class="crit-row"><strong>${fieldById(f.fieldId)?.name ?? f.fieldId}</strong><span class="num">${Math.round(f.score * 100)}%</span></div>
          <button class="linkish" type="button" data-action="draftStart" data-target-field-id="${f.fieldId}">วัดทักษะสายนี้</button></li>`)}</ol></div>
        <div class="panel"><h2>เวิร์กช็อปแนะนำ</h2>${recs.length ? html`<ul class="plain recs">${recs.map((r) => {
          const w = state.workshops.find((x) => x.id === r.workshopId);
          return html`<li><a href="#/workshops/${w.id}"><strong>${w.title}</strong></a><br><span class="muted small">${r.reasons.join(' · ')}</span></li>`;
        })}</ul>` : html`<p class="empty">คุณเริ่มทุกเวิร์กช็อปแล้ว</p>`}
          <p class="muted small">แนะนำแบบผสม: ความเข้ากันของสายงาน 70% และคนที่บุคลิกคล้ายคุณที่ทำจบแล้ว 30%</p></div>
      </div>
    </div>`;
}

export function renderDiscover(state, query = {}) {
  const p = me(state);
  if (p.kind !== 'user') return String(html`<header class="hero"><h1>ค้นหาตัวตน</h1><p class="lede">แบบค้นหาตัวตนมีไว้สำหรับผู้ใช้</p></header>`);
  const d = discoveryOf(state, p.id);
  return String(d && !query.retake ? result(state, p, d) : quiz(Boolean(d)));
}

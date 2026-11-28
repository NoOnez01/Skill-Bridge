// Shared panels for the growth features: mascot + nudges, XP/streak/badges, personal countdowns, work-based skill
// profile, certificates, attached media, and "search by meaning". All return html`` (SafeHtml).

import { html } from '../html.js';
import { fmtDate, aiLabel, arrow } from '../format.js';
import { mascot, xpOf, levelOf, streakOf, badgesOf, inProgress } from '../../domain/gamify.js';
import { fmtLeft } from '../../domain/timer.js';
import { competencies } from '../../domain/competency.js';
import { semanticSearch } from '../../domain/semantic.js';
import { fileKind, publicFileUrl } from '../../domain/media.js';
import { SUPABASE_URL } from '../../config.js';
import { avatarOf } from '../avatar-svg.js';

// ปุยฟ้า, SkillBridge's cloud mascot. Mood changes the eyes, mouth and colour.
const MOODS = {
  cheer: { fill: '#e0f2fe', eyes: html`<path d="M36 50q5-6 10 0M54 50q5-6 10 0" stroke="#1e40af" stroke-width="3" fill="none" stroke-linecap="round"/>`, mouth: html`<path d="M42 60q8 9 16 0z" fill="#1e40af"/>`, label: 'ดีใจ' },
  calm: { fill: '#eef4ff', eyes: html`<circle cx="41" cy="50" r="4" fill="#1e40af"/><circle cx="59" cy="50" r="4" fill="#1e40af"/>`, mouth: html`<path d="M44 60q6 5 12 0" stroke="#1e40af" stroke-width="3" fill="none" stroke-linecap="round"/>`, label: 'สบาย ๆ' },
  worried: { fill: '#ffe8e2', eyes: html`<circle cx="41" cy="51" r="4" fill="#1e40af"/><circle cx="59" cy="51" r="4" fill="#1e40af"/><path d="M35 43l10 3M65 43l-10 3" stroke="#1e40af" stroke-width="2.6" stroke-linecap="round"/>`, mouth: html`<path d="M44 63q6-5 12 0" stroke="#1e40af" stroke-width="3" fill="none" stroke-linecap="round"/>`, label: 'กังวล' },
  miss: { fill: '#ede9fe', eyes: html`<path d="M36 51q5 4 10 0M54 51q5 4 10 0" stroke="#1e40af" stroke-width="3" fill="none" stroke-linecap="round"/><circle cx="64" cy="58" r="2.4" fill="#60a5fa"/>`, mouth: html`<ellipse cx="50" cy="62" rx="3.5" ry="2.5" fill="#1e40af"/>`, label: 'คิดถึง' },
};

export function mascotSvg(mood, size = 96) {
  const m = MOODS[mood] ?? MOODS.calm;
  return html`<svg class="mascot ${mood}" width="${size}" height="${size}" viewBox="0 0 100 90" role="img" aria-label="ปุยฟ้า มาสคอต อารมณ์${m.label}">
    <path d="M22 70c-10 0-16-8-14-16s10-12 17-10c1-12 11-22 24-22 11 0 20 7 23 17 9-1 18 6 18 16 0 9-7 15-16 15z" fill="${m.fill}" stroke="#86c3f5" stroke-width="2.5"/>
    <circle cx="32" cy="58" r="4" fill="#f9a8b4" opacity=".7"/><circle cx="68" cy="58" r="4" fill="#f9a8b4" opacity=".7"/>
    ${m.eyes}${m.mouth}</svg>`;
}

export function mascotCard(state, uid, now) {
  const m = mascot(state, uid, now);
  return html`<div class="mascot-card">${mascotSvg(m.mood)}
    <div class="bubble"><p>${m.text}</p>
      <div class="row wrap">${m.href ? html`<a class="btn primary small" href="${m.href}">ไปเลย ${arrow()}</a>` : ''}
        <button class="btn small ghost" type="button" data-local="enable-notify">เปิดแจ้งเตือนในเบราว์เซอร์</button></div></div></div>`;
}

export function progressPanel(state, uid, now) {
  const xp = xpOf(state, uid);
  const lv = levelOf(xp);
  const streak = streakOf(state, uid, now);
  const badges = badgesOf(state, uid, now);
  const earned = badges.filter((b) => b.earned);
  return html`<div class="panel progress-panel">
    <div class="stat-row">
      <div class="stat"><span class="label">เลเวล</span><strong>${lv.level}</strong><span class="muted small">${xp} XP</span></div>
      <div class="stat"><span class="label">สตรีค</span><strong>🔥 ${streak.days}</strong><span class="muted small">${streak.activeToday ? 'วันนี้ทำแล้ว' : 'วันนี้ยังไม่ได้ทำ'}</span></div>
      <div class="stat"><span class="label">เหรียญตรา</span><strong>${earned.length}/${badges.length}</strong><span class="muted small">สะสมจากกิจกรรม</span></div>
    </div>
    <div class="bar xp" role="progressbar" aria-valuenow="${lv.into}" aria-valuemin="0" aria-valuemax="${lv.need}" aria-label="XP ถึงเลเวลถัดไป"><span style="width:${Math.round((lv.into / lv.need) * 100)}%"></span></div>
    <p class="muted small">อีก ${lv.need - lv.into} XP ถึงเลเวล ${lv.level + 1}</p>
    <ul class="badges">${badges.map((b) => html`<li class="${b.earned ? 'on' : 'off'}" title="${b.how}"><span aria-hidden="true">${b.icon}</span>${b.name}</li>`)}</ul>
  </div>`;
}

export function countdownPanel(state, uid, now) {
  const items = inProgress(state, uid, now);
  if (!items.length) return '';
  return html`<div class="panel"><h2>กำลังทำ · นับถอยหลังส่วนตัว</h2><ul class="timers">${items.map(({ workshop, timer, sub }) => html`<li>
    <a href="#/workshops/${workshop.id}"><strong>${workshop.title}</strong></a>
    <span class="timer ${timer.msLeft < 2 * 86_400_000 ? 'urgent' : ''}">เหลือ ${fmtLeft(timer.msLeft)}</span>
    <span class="muted small">${sub ? `ส่งแล้ว ${sub.versions.length} ฉบับ` : 'ยังไม่ได้ส่ง'} · หมดเวลา ${fmtDate(timer.deadline)}</span></li>`)}</ul></div>`;
}

export function competencyPanel(state, uid) {
  const list = competencies(state, uid);
  if (!list.length) return '';
  return html`<div class="panel"><h2>ทักษะจากผลงานจริง</h2>
    <p class="muted small">คำนวณจากคะแนนเกณฑ์ของเวิร์กช็อปที่ทำจบ ${aiLabel()}</p>
    <ul class="competencies">${list.map((c) => html`<li><div class="crit-row"><span><strong>${c.name}</strong> <span class="muted small">${c.fieldName}</span></span><span class="chip done">${c.levelName}</span></div>
      <div class="bar"><span style="width:${c.score}%"></span></div>
      <span class="muted small">จาก ${c.sources.map((s) => `${s.title} (${s.score})`).join(', ')}</span></li>`)}</ul></div>`;
}

export function certificatesPanel(state, uid) {
  const certs = (state.certificates ?? []).filter((c) => c.userId === uid && !c.revoked);
  if (!certs.length) return '';
  return html`<div class="panel"><h2>เกียรติบัตรดิจิทัล</h2><ul class="certs">${certs.map((c) => html`<li><a class="cert-row" href="#/verify/${c.code}">
    <span class="cert-icon" aria-hidden="true">🎓</span><span class="grow"><strong>${c.workshopTitle}</strong><br><span class="muted small">${c.score}/100 · ออกเมื่อ ${fmtDate(c.issuedAt)} · รหัส ${c.code}</span></span>${arrow()}</a></li>`)}</ul></div>`;
}

// Files attached to a version: images and videos inline, the rest as links. URLs point at the public bucket.
export function filesList(files = [], base = SUPABASE_URL) {
  if (!files?.length) return '';
  return html`<ul class="files">${files.map((f) => {
    const url = publicFileUrl(base, f.path);
    const kind = fileKind(f);
    if (kind === 'image') return html`<li><a href="${url}" target="_blank" rel="noopener"><img src="${url}" alt="${f.name}" loading="lazy"></a></li>`;
    if (kind === 'video') return html`<li><video src="${url}" controls preload="metadata" aria-label="${f.name}"></video></li>`;
    return html`<li><a class="file-link" href="${url}" target="_blank" rel="noopener">📎 ${f.name}</a></li>`;
  })}</ul>`;
}

export function semanticResults(state, need, now) {
  const results = semanticSearch(state, need, now);
  return html`<p class="muted small">ค้นหาด้วยความหมาย (ระบบจำลอง) พบ ${results.length} คน เรียงจากผลงานที่ตรงกับงานของคุณที่สุด</p>
    ${results.length ? '' : html`<p class="empty">ยังไม่มีผลงานที่ใกล้เคียง ลองอธิบายงานด้วยคำอื่น เช่น ชนิดงาน เครื่องมือ หรือกลุ่มลูกค้า</p>`}
    <ul class="results">${results.map((r) => html`<li><a class="card result" href="#/profile/${r.userId}">
      <div class="row">${avatarOf(state, state.people[r.userId], 'md')}<div class="grow"><strong>${r.name}</strong>
        <div class="row wrap">${r.concepts.map((c) => html`<span class="ws-track">${c}</span>`)}</div></div>
        <span class="match"><strong>${r.match}%</strong><small>ตรงกับงาน</small></span></div>
      <p class="small"><span class="muted">ผลงานที่ใกล้ที่สุด: ${r.workshopTitle}</span><br>"${r.snippet}"</p></a></li>`)}</ul>`;
}

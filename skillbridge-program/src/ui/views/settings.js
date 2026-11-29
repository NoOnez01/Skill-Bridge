// Account settings (#/settings): display name, sign-in email, identity checks, Gmail notifications, PDPA data
// rights and sign-out in one place. Birth date is shown but frozen (the age rules depend on it).

import { html } from '../html.js';
import { arrow, fmtDate } from '../format.js';
import { me, eligibilityOf } from '../../selectors.js';
import { emailNotifyPanel, dataPanel } from './privacy.js';

const KIND_TH = { user: 'ผู้ใช้', employer: 'นายจ้าง', admin: 'ผู้ดูแลระบบ' };
const TIER_TH = { minor: 'อายุ 15–17 ปี', young: 'อายุ 18–19 ปี', adult: 'อายุ 20 ปีขึ้นไป', blocked: 'อายุต่ำกว่า 15 ปี' };

function accountPanel(p) {
  return html`<div class="panel" id="account"><h2>ข้อมูลบัญชี</h2>
    <form class="stack" data-action="updateName">
      <label for="set-name">ชื่อที่แสดง</label>
      <input id="set-name" name="name" required maxlength="120" value="${p.name}" autocomplete="name">
      <button class="btn small" type="submit">บันทึกชื่อ</button>
    </form>
    <dl class="pdpa-list">
      <div><dt>อีเมลที่ใช้เข้าสู่ระบบ</dt><dd>${p.email || 'ไม่มี (เข้าสู่ระบบด้วย LINE)'}</dd></div>
      <div><dt>ประเภทบัญชี</dt><dd>${KIND_TH[p.kind] ?? '-'}</dd></div>
      ${p.birthDate ? html`<div><dt>วันเกิด</dt><dd>${fmtDate(p.birthDate)} <span class="muted small">· แก้ไม่ได้ เพราะใช้ตรวจกติกาอายุ ถ้ากรอกผิดให้ส่งคำขอแก้ไขข้อมูลด้านล่าง</span></dd></div>` : ''}
    </dl>
  </div>`;
}

function identityPanel(state, p, now) {
  if (p.kind !== 'user') return '';
  const e = eligibilityOf(state, p.id, now);
  let status;
  if (e.tier === 'adult') {
    status = e.needsAgeCheck
      ? html`<p>ยังไม่ได้ยืนยันอายุ ต้องยืนยันก่อนรับงาน ทักแชท และใช้เมนูนายจ้าง</p><a class="btn primary small" href="#/verify-age">ยืนยันอายุด้วยบัตรประชาชน ${arrow()}</a>`
      : html`<p>ยืนยันอายุแล้ว ✓ รับงาน ทักแชท และใช้เมนูนายจ้างได้</p>`;
  } else if (e.tier === 'blocked') {
    status = html`<p>บัญชีอายุต่ำกว่า 15 ปีใช้งานไม่ได้</p>`;
  } else {
    status = p.guardianVerified
      ? html`<p>ผู้ปกครองยืนยันแล้ว ✓</p>`
      : html`<p>ต้องให้ผู้ปกครองยืนยันก่อนใช้งานเต็มรูปแบบ</p><a class="btn primary small" href="#/guardian-invite">ส่งลิงก์ให้ผู้ปกครอง ${arrow()}</a>`;
  }
  return html`<div class="panel" id="identity"><h2>การยืนยันตัวตน</h2><p class="muted small">${TIER_TH[e.tier] ?? ''}</p>${status}</div>`;
}

const browserPanel = () => html`<div class="panel"><h2>แจ้งเตือนในเบราว์เซอร์</h2>
  <p class="muted small">แสดงแจ้งเตือนบนเครื่องนี้ขณะเปิดเว็บไว้ (นอกจากอีเมล)</p>
  <button class="btn small ghost" type="button" data-local="enable-notify">เปิดแจ้งเตือนในเบราว์เซอร์</button></div>`;

export function renderSettings(state, now) {
  const p = me(state);
  if (!p) return '';
  const admin = p.kind === 'admin';
  return String(html`<header class="hero"><p class="eyebrow">บัญชี</p><h1>ตั้งค่าบัญชี</h1>
      <p class="lede">จัดการชื่อ การแจ้งเตือน การยืนยันตัวตน และข้อมูลส่วนบุคคลของคุณ</p></header>
    <div class="two-col">
      <div class="col">${accountPanel(p)}${identityPanel(state, p, now)}${admin ? '' : browserPanel()}</div>
      <div class="col">${admin ? '' : emailNotifyPanel(state, p)}${admin ? '' : dataPanel(state, p)}
        <div class="panel"><h2>ออกจากระบบ</h2><button class="btn ghost" type="button" data-action="logout">ออกจากระบบ</button></div>
      </div>
    </div>`);
}

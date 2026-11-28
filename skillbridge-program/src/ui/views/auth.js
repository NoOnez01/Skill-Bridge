// Mock sign-in and sign-up. No password is ever sent to the store or saved.

import { html } from '../html.js';
import { avatar, arrow } from '../format.js';
import { eligibilityOf } from '../../selectors.js';

const TIER_NOTE = { adult: 'อายุ 20+ ทุกฟีเจอร์', young: 'อายุ 18–19 ผู้ปกครองยืนยัน', minor: 'อายุ 15–17 เวิร์กช็อปอย่างเดียว', blocked: 'อายุต่ำกว่า 15' };

function aside(state, title, lede) {
  const users = Object.values(state.people).filter((p) => p.kind === 'user').length;
  const employers = Object.values(state.people).filter((p) => p.kind === 'employer' && p.verification !== 'pending').length;
  return html`<div class="auth-aside">
    <p class="eyebrow">SkillBridge ต้นแบบ</p>
    <h1>${title}</h1>
    <p class="lede">${lede}</p>
    <div class="auth-stats">
      <div><strong>${state.workshops.length}</strong><span>เวิร์กช็อปเปิดรับ</span></div>
      <div><strong>${users}</strong><span>ผู้ใช้ในพอร์ต</span></div>
      <div><strong>${employers}</strong><span>นายจ้างยืนยันแล้ว</span></div>
    </div>
    <p class="auth-note">ระบบนี้เป็นการจำลอง ไม่มีการตรวจบัตร e-KYC หรือเก็บรหัสผ่านจริง</p>
  </div>`;
}

const tabs = (current) => html`<nav class="auth-tabs" aria-label="เข้าสู่ระบบหรือสมัคร">
  <a href="#/login" ${current === 'login' ? 'aria-current="page"' : ''}>เข้าสู่ระบบ</a>
  <a href="#/signup" ${current === 'signup' ? 'aria-current="page"' : ''}>สมัครสมาชิก</a>
</nav>`;

function personaPicks(state, now) {
  const list = (kind) => Object.values(state.people).filter((p) => p.kind === kind);
  const note = (p) => (p.kind === 'employer'
    ? (p.verification === 'pending' ? 'รอตรวจเอกสาร' : p.verification === 'juristic' ? 'นิติบุคคล' : 'บุคคลธรรมดา')
    : `${TIER_NOTE[eligibilityOf(state, p.id, now).tier]}${p.guardianVerified ? '' : ' · รอผู้ปกครอง'}`);
  const col = (kind, label) => html`<div><p class="eyebrow">${label}</p><ul class="picks">${list(kind).map((p) => html`<li>
    <button type="button" class="persona-pick" data-action="login" data-person-id="${p.id}">
      ${avatar(p, 'md')}<span class="grow"><strong>${p.name}</strong><span class="muted">${note(p)}</span></span>
    </button></li>`)}</ul></div>`;
  return html`<p class="divider">หรือเลือกบัญชีตัวอย่าง</p><div class="pick-cols">${col('user', 'ผู้ใช้')}${col('employer', 'นายจ้าง')}</div>`;
}

export function renderLogin(state, query = {}, now) {
  return String(html`<header class="hero auth-hero"><div class="auth-shell">
    ${aside(state, 'ยินดีต้อนรับกลับ', 'เข้าสู่ระบบเพื่อทำเวิร์กช็อปต่อ ดูพอร์ต หรือคุยกับนายจ้าง')}
    <div class="auth-card">
      ${tabs('login')}
      <form class="auth-form" data-action="loginEmail">
        <div class="field"><label for="login-email">อีเมล</label>
          <input id="login-email" name="email" type="email" autocomplete="email" required placeholder="เช่น mintra@demo.test" value="${query.email ?? ''}"></div>
        <div class="field"><label for="login-pass">รหัสผ่าน</label>
          <input id="login-pass" type="password" autocomplete="current-password" placeholder="ใส่อะไรก็ได้ (จำลอง)"></div>
        <button class="btn primary block" type="submit">เข้าสู่ระบบ ${arrow()}</button>
      </form>
      ${personaPicks(state, now)}
    </div>
  </div></header>`);
}

export function renderSignup(state, query = {}) {
  const employer = query.kind === 'employer';
  return String(html`<header class="hero auth-hero"><div class="auth-shell">
    ${aside(state, 'เริ่มต้นใช้งานฟรี', 'สมัครเพื่อทำเวิร์กช็อปและเก็บพอร์ต หรือสมัครเป็นนายจ้างเพื่อค้นหาคนจากผลงานจริง')}
    <div class="auth-card">
      ${tabs('signup')}
      <form class="auth-form" data-action="signup">
        <fieldset class="seg-choice"><legend>สมัครในฐานะ</legend>
          <label><input type="radio" name="kind" value="user" ${employer ? '' : 'checked'}><span>ผู้ใช้</span></label>
          <label><input type="radio" name="kind" value="employer" ${employer ? 'checked' : ''}><span>นายจ้าง</span></label>
        </fieldset>
        <div class="field"><label for="su-name">ชื่อ</label><input id="su-name" name="name" required autocomplete="name"></div>
        <div class="field"><label for="su-email">อีเมล</label><input id="su-email" name="email" type="email" required autocomplete="email"></div>
        <div class="field only-user"><label for="su-birth">วันเกิด</label><input id="su-birth" name="birthDate" type="date">
          <span class="muted small">ใช้ยืนยันอายุกับบัตรประชาชน เก็บแค่วันเกิดและผลการยืนยัน ไม่เก็บรูปบัตร อายุต่ำกว่า 20 ปีต้องมีผู้ปกครองยืนยัน</span></div>
        <div class="field only-employer"><label for="su-type">ประเภทการยืนยันตัวตน</label>
          <select id="su-type" name="employerType"><option value="juristic">นิติบุคคล</option><option value="individual">บุคคลธรรมดา</option></select>
          <span class="muted small">ทีมงานตรวจเอกสารก่อน จึงค้นหา ทักแชท หรือจ้างงานได้</span></div>
        <div class="field"><label for="su-pass">รหัสผ่าน</label><input id="su-pass" type="password" autocomplete="new-password" placeholder="ใส่อะไรก็ได้ (จำลอง)"></div>
        <button class="btn primary block" type="submit">สมัครสมาชิก ${arrow()}</button>
        <p class="muted small center">มีบัญชีแล้ว? <a href="#/login">เข้าสู่ระบบ</a></p>
      </form>
    </div>
  </div></header>`);
}

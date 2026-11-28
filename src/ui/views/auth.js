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
    <p class="auth-note">เข้าสู่ระบบจริงผ่าน Supabase (LINE หรืออีเมล) หรือใช้บัญชีตัวอย่าง @demo.test ไม่มีการตรวจบัตร e-KYC จริง</p>
  </div>`;
}

const tabs = (current) => html`<nav class="auth-tabs" aria-label="เข้าสู่ระบบหรือสมัคร">
  <a href="#/login" ${current === 'login' ? html`aria-current="page"` : ''}>เข้าสู่ระบบ</a>
  <a href="#/signup" ${current === 'signup' ? html`aria-current="page"` : ''}>สมัครสมาชิก</a>
</nav>`;

function personaPicks(state, now) {
  const list = (kind) => Object.values(state.people).filter((p) => p.kind === kind);
  const note = (p) => (p.kind === 'admin' ? 'ผู้ดูแลระบบ (ข้อมูลจำลอง)' : p.kind === 'employer'
    ? (p.verification === 'pending' ? 'รอตรวจเอกสาร' : p.verification === 'juristic' ? 'นิติบุคคล' : 'บุคคลธรรมดา')
    : `${TIER_NOTE[eligibilityOf(state, p.id, now).tier]}${p.guardianVerified ? '' : ' · รอผู้ปกครอง'}`);
  const col = (kind, label) => html`<div><p class="eyebrow">${label}</p><ul class="picks">${list(kind).map((p) => html`<li>
    <button type="button" class="persona-pick" data-action="login" data-person-id="${p.id}">
      ${avatar(p, 'md')}<span class="grow"><strong>${p.name}</strong><span class="muted">${note(p)}</span></span>
    </button></li>`)}</ul></div>`;
  return html`<p class="divider">หรือเลือกบัญชีตัวอย่าง</p><div class="pick-cols">${col('user', 'ผู้ใช้')}${col('employer', 'นายจ้าง')}${col('admin', 'ทีมงาน')}</div>`;
}

export function renderLogin(state, query = {}, now) {
  return String(html`<header class="hero auth-hero"><div class="auth-shell">
    ${aside(state, 'ยินดีต้อนรับกลับ', 'เข้าสู่ระบบเพื่อทำเวิร์กช็อปต่อ ดูพอร์ต หรือคุยกับนายจ้าง')}
    <div class="auth-card">
      ${tabs('login')}
      <button class="btn block line-btn" type="button" data-real="line">เข้าสู่ระบบด้วย LINE <span class="arrow" aria-hidden="true">↗</span></button>
      <p class="divider">หรือใช้อีเมล</p>
      <form class="auth-form" data-action="loginEmail">
        <div class="field"><label for="login-email">อีเมล</label>
          <input id="login-email" name="email" type="email" autocomplete="email" required placeholder="เช่น mintra@demo.test" value="${query.email ?? ''}"></div>
        <div class="field"><label for="login-pass">รหัสผ่าน</label>
          <input id="login-pass" type="password" autocomplete="current-password" placeholder="รหัสผ่าน (บัญชีตัวอย่างใส่อะไรก็ได้)"></div>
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

// First sign-in with a real account: choose a role and give what the age rules need.
export function renderOnboarding(state, { name = '', email = '' } = {}) {
  return String(html`<header class="hero auth-hero"><div class="auth-shell">
    ${aside(state, 'อีกนิดเดียว', 'บอกเราว่าคุณเป็นผู้ใช้หรือนายจ้าง เพื่อเปิดฟีเจอร์ให้ตรงกับคุณ')}
    <div class="auth-card">
      <p class="muted small">เข้าสู่ระบบแล้ว${email ? ` เป็น ${email}` : ''}</p>
      <form class="auth-form" data-real="onboard">
        <fieldset class="seg-choice"><legend>ใช้งานในฐานะ</legend>
          <label><input type="radio" name="kind" value="user" checked><span>ผู้ใช้</span></label>
          <label><input type="radio" name="kind" value="employer"><span>นายจ้าง</span></label>
        </fieldset>
        <div class="field"><label for="ob-name">ชื่อที่แสดง</label><input id="ob-name" name="name" required value="${name}"></div>
        <div class="field only-user"><label for="ob-birth">วันเกิด</label><input id="ob-birth" name="birthDate" type="date">
          <span class="muted small">เก็บแค่วันเกิดเพื่อใช้กติกาอายุ อายุต่ำกว่า 20 ปีต้องมีผู้ปกครองยืนยัน</span></div>
        <div class="field only-employer"><label for="ob-type">ประเภทการยืนยันตัวตน</label>
          <select id="ob-type" name="employerType"><option value="juristic">นิติบุคคล</option><option value="individual">บุคคลธรรมดา</option></select>
          <span class="muted small">ทีมงานตรวจเอกสารก่อน จึงค้นหา ทักแชท หรือจ้างงานได้</span></div>
        <button class="btn primary block" type="submit">เริ่มใช้งาน <span class="arrow" aria-hidden="true">↗</span></button>
        <button class="linkish" type="button" data-real="signout">ออกจากระบบ</button>
      </form>
    </div>
  </div></header>`);
}

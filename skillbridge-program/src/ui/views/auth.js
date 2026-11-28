// Sign-in, sign-up and first-login onboarding. Passwords are never named so they are never serialized into store state.

import { html } from '../html.js';
import { arrow } from '../format.js';
import { maskPhone } from '../../auth/phone.js';

function aside(state, title, lede) {
  const users = Object.values(state.people).filter((p) => p.kind === 'user').length;
  const employers = Object.values(state.people).filter((p) => p.kind === 'employer' && p.verification !== 'pending').length;
  return html`<div class="auth-aside">
    <p class="eyebrow">SkillBridge</p>
    <h1>${title}</h1>
    <p class="lede">${lede}</p>
    <div class="auth-stats">
      <div><strong>${state.workshops.length}</strong><span>เวิร์กช็อปเปิดรับ</span></div>
      ${users ? html`<div><strong>${users}</strong><span>ผู้ใช้ในพอร์ต</span></div>` : ''}
      ${employers ? html`<div><strong>${employers}</strong><span>นายจ้างยืนยันแล้ว</span></div>` : ''}
    </div>
    <p class="auth-note">เข้าสู่ระบบด้วย LINE, Google, เบอร์โทร หรืออีเมล เก็บเฉพาะวันเกิดและผลการยืนยัน ไม่เก็บรูปบัตรประชาชน</p>
  </div>`;
}

// Social + phone sign-in, shared by the login and sign-up pages. A first sign-in goes to onboarding (name + birth date).
// `phone` = { step: 'enter' | 'code', phone } while the SMS code flow is running.
function otherSignIns(phone = { step: 'enter' }) {
  return html`<div class="social-row">
      <button class="btn block line-btn" type="button" data-real="line">LINE <span class="arrow" aria-hidden="true">↗</span></button>
      <button class="btn block google-btn" type="button" data-real="google"><span class="g-mark" aria-hidden="true">G</span> Google <span class="arrow" aria-hidden="true">↗</span></button>
    </div>
    ${phone.step === 'code'
      ? html`<form class="auth-form phone-form" data-real="phone-verify">
          <p class="small">ส่งรหัส 6 หลักไปที่ ${maskPhone(phone.phone)} แล้ว</p>
          <div class="field"><label for="otp">รหัส OTP</label><input id="otp" name="otp" inputmode="numeric" autocomplete="one-time-code" maxlength="6" required pattern="[0-9]{6}"></div>
          <div class="row wrap"><button class="btn primary" type="submit">ยืนยันรหัส ${arrow()}</button><button class="linkish" type="button" data-real="phone-reset">เปลี่ยนเบอร์</button></div>
        </form>`
      : html`<form class="auth-form phone-form" data-real="phone-start">
          <div class="field"><label for="phone">เบอร์มือถือ</label><input id="phone" name="phone" type="tel" inputmode="tel" autocomplete="tel" required placeholder="081-234-5678"></div>
          <button class="btn ghost block" type="submit">รับรหัสทาง SMS ${arrow()}</button>
        </form>`}`;
}

const tabs = (current) => html`<nav class="auth-tabs" aria-label="เข้าสู่ระบบหรือสมัคร">
  <a href="#/login" ${current === 'login' ? html`aria-current="page"` : ''}>เข้าสู่ระบบ</a>
  <a href="#/signup" ${current === 'signup' ? html`aria-current="page"` : ''}>สมัครสมาชิก</a>
</nav>`;

export function renderLogin(state, query = {}, _now, phone) {
  return String(html`<header class="hero auth-hero"><div class="auth-shell">
    ${aside(state, 'ยินดีต้อนรับกลับ', 'เข้าสู่ระบบเพื่อทำเวิร์กช็อปต่อ ดูพอร์ต หรือคุยกับนายจ้าง')}
    <div class="auth-card">
      ${tabs('login')}
      ${otherSignIns(phone)}
      <p class="divider">หรือใช้อีเมล</p>
      <form class="auth-form" data-real="login-email">
        <div class="field"><label for="login-email">อีเมล</label>
          <input id="login-email" name="email" type="email" autocomplete="email" required placeholder="name@example.com" value="${query.email ?? ''}"></div>
        <div class="field"><label for="login-pass">รหัสผ่าน</label>
          <input id="login-pass" type="password" autocomplete="current-password" required placeholder="รหัสผ่าน"></div>
        <button class="btn primary block" type="submit">เข้าสู่ระบบ ${arrow()}</button>
      </form>
    </div>
  </div></header>`);
}

// Everyone signs up as a user. Users aged 20+ also get the employer menu (hire, chat, search) in the sidebar.
export function renderSignup(state, _query = {}, phone) {
  return String(html`<header class="hero auth-hero"><div class="auth-shell">
    ${aside(state, 'เริ่มต้นใช้งานฟรี', 'สมัครเพื่อทำเวิร์กช็อปและเก็บพอร์ต อายุ 20 ปีขึ้นไปจ้างงานคนอื่นได้ด้วยบัญชีเดียวกัน')}
    <div class="auth-card">
      ${tabs('signup')}
      ${otherSignIns(phone)}
      <p class="divider">หรือสมัครด้วยอีเมล</p>
      <form class="auth-form" data-real="signup-email">
        <input type="hidden" name="kind" value="user">
        <div class="field"><label for="su-name">ชื่อ</label><input id="su-name" name="name" required autocomplete="name"></div>
        <div class="field"><label for="su-email">อีเมล</label><input id="su-email" name="email" type="email" required autocomplete="email"></div>
        <div class="field"><label for="su-birth">วันเกิด</label><input id="su-birth" name="birthDate" type="date" required>
          <span class="muted small">เก็บแค่วันเกิด ไม่เก็บรูปบัตร อายุต่ำกว่า 20 ปีต้องมีผู้ปกครองยืนยัน · อายุ 20 ปีขึ้นไปเห็นเมนูนายจ้าง</span></div>
        <label class="radio small"><input type="checkbox" name="pdpa" required> ยินยอมให้เก็บและใช้ข้อมูลตาม<a href="#/privacy" target="_blank">ประกาศความเป็นส่วนตัว (PDPA)</a></label>
        <div class="field"><label for="su-pass">รหัสผ่าน</label><input id="su-pass" type="password" autocomplete="new-password" required minlength="6" placeholder="อย่างน้อย 6 ตัวอักษร"></div>
        <button class="btn primary block" type="submit">สมัครสมาชิก ${arrow()}</button>
        <p class="muted small center">มีบัญชีแล้ว? <a href="#/login">เข้าสู่ระบบ</a></p>
      </form>
    </div>
  </div></header>`);
}

// First sign-in with a real account: choose a role and give what the age rules need.
export function renderOnboarding(state, { name = '', email = '' } = {}) {
  return String(html`<header class="hero auth-hero"><div class="auth-shell">
    ${aside(state, 'อีกนิดเดียว', 'กรอกชื่อและวันเกิด เพื่อเปิดฟีเจอร์ให้ตรงกับอายุของคุณ')}
    <div class="auth-card">
      <p class="muted small">เข้าสู่ระบบแล้ว${email ? ` เป็น ${email}` : ''}</p>
      <form class="auth-form" data-real="onboard">
        <input type="hidden" name="kind" value="user">
        <div class="field"><label for="ob-name">ชื่อที่แสดง</label><input id="ob-name" name="name" required value="${name}"></div>
        <div class="field"><label for="ob-birth">วันเกิด</label><input id="ob-birth" name="birthDate" type="date" required>
          <span class="muted small">เก็บแค่วันเกิดเพื่อใช้กติกาอายุ อายุต่ำกว่า 20 ปีต้องมีผู้ปกครองยืนยัน · อายุ 20 ปีขึ้นไปเห็นเมนูนายจ้าง</span></div>
        <label class="radio small"><input type="checkbox" name="pdpa" required> ยินยอมให้เก็บและใช้ข้อมูลตาม<a href="#/privacy" target="_blank">ประกาศความเป็นส่วนตัว (PDPA)</a></label>
        <button class="btn primary block" type="submit">เริ่มใช้งาน <span class="arrow" aria-hidden="true">↗</span></button>
        <button class="linkish" type="button" data-real="signout">ออกจากระบบ</button>
      </form>
    </div>
  </div></header>`);
}

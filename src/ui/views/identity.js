// 20+ age check (#/verify-age): a user aged 20+ enters their 13-digit Thai ID before taking work or using the
// employer menu. The number is checked (checksum) and kept only as a peppered hash + last 4 digits in the database.

import { html } from '../html.js';
import { arrow } from '../format.js';
import { me, eligibilityOf } from '../../selectors.js';

export function ageCheckNotice(state, now) {
  const p = me(state);
  if (p?.kind !== 'user' || !eligibilityOf(state, p.id, now).needsAgeCheck) return '';
  return html`<div class="locked"><span class="lock" aria-hidden="true">🪪</span>
    <div class="grow"><strong>ยืนยันอายุก่อนหางาน</strong><p class="muted">บัญชีอายุ 20 ปีขึ้นไปต้องยืนยันด้วยเลขบัตรประชาชน 13 หลัก จึงรับงาน ทักแชท และใช้เมนูนายจ้างได้ เวิร์กช็อปทำได้ตามปกติ</p></div>
    <a class="btn primary small" href="#/verify-age">ยืนยันอายุ ${arrow()}</a></div>`;
}

export function renderVerifyAge(state, now) {
  const p = me(state);
  const e = p?.kind === 'user' ? eligibilityOf(state, p.id, now) : null;
  const head = html`<p class="eyebrow">ยืนยันอายุ</p><h1>ยืนยันอายุด้วยบัตรประชาชน</h1>`;
  if (!e) return String(html`<header class="hero">${head}<p class="lede">หน้านี้สำหรับบัญชีผู้ใช้</p></header>`);
  if (e.tier !== 'adult') {
    return String(html`<header class="hero">${head}<p class="lede">บัญชีอายุต่ำกว่า 20 ปีใช้การยืนยันของผู้ปกครองแทน</p></header>`);
  }
  if (!e.needsAgeCheck) {
    return String(html`<header class="hero">${head}<p class="lede">ยืนยันอายุแล้ว ✓ รับงาน ทักแชท และใช้เมนูนายจ้างได้</p>
      <div class="hero-cta"><a class="btn primary" href="#/dashboard">กลับหน้าหลัก ${arrow()}</a></div></header>`);
  }
  return String(html`<header class="hero">${head}
      <p class="lede">กรอกเลขบัตรประชาชน 13 หลักของคุณ ระบบตรวจว่าเลขถูกต้องและอายุตรงกับวันเกิดในบัญชี (20 ปีขึ้นไป)</p></header>
    <div class="two-col">
      <form class="panel stack-form" data-action="verifyAge">
        <label for="id-number">เลขบัตรประชาชน 13 หลัก</label>
        <input id="id-number" name="idNumber" inputmode="numeric" autocomplete="off" required pattern="[0-9 -]{13,17}" placeholder="x-xxxx-xxxxx-xx-x">
        <button class="btn primary" type="submit">ยืนยันอายุ ${arrow()}</button>
        <p class="muted small">ใช้วันเกิดที่กรอกตอนสมัคร ซึ่งแก้ภายหลังไม่ได้ · เลขบัตรหนึ่งใบยืนยันได้บัญชีเดียว</p>
      </form>
      <div class="panel"><h2>เราเก็บอะไรบ้าง</h2><ul class="ticks">
        <li>ค่าแฮชของเลขบัตร (ผสมรหัสลับของระบบ) และเลข 4 ตัวท้าย เพื่อกันใช้เลขซ้ำ</li>
        <li>ผลการยืนยัน "ผ่าน" กับวันที่ยืนยัน</li>
        <li>ไม่เก็บเลขบัตรเต็มและไม่เก็บรูปบัตร</li>
        <li>ช่วงนำร่องตรวจได้แค่ว่าเลขถูกรูปแบบ ยังพิสูจน์ไม่ได้ว่าเป็นบัตรของคุณจริง (ต้องใช้ e-KYC ในอนาคต)</li>
      </ul></div>
    </div>`);
}

import { html } from '../html.js';
import { arrow } from '../format.js';
import { me, eligibilityOf } from '../../selectors.js';

export function ageCheckNotice(state, now) {
  const p = me(state);
  if (p?.kind !== 'user' || !eligibilityOf(state, p.id, now).needsAgeCheck) return '';
  return html`<div class="locked"><span class="lock" aria-hidden="true">🪪</span>
    <div class="grow"><strong>ยืนยันอายุก่อนหางาน</strong><p class="muted">บัญชีอายุ 20 ปีขึ้นไปต้องยืนยันด้วยภาพหน้าบัตรและเซลฟีผ่าน iApp จึงรับงาน ทักแชท และใช้เมนูนายจ้างได้ เวิร์กช็อปทำได้ตามปกติ</p></div>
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
    <p class="lede">สำหรับผู้มีอายุ 20 ปีขึ้นไป เตรียมบัตรตัวจริงและถ่ายเซลฟีในที่สว่าง</p></header>
    <div class="two-col">
      <form class="panel stack-form" data-real="iapp">
        <h2>ยืนยันผ่าน iApp</h2>
        <label for="iapp-card">1. ถ่ายด้านหน้าบัตรประชาชนให้ครบทั้ง 4 มุม</label>
        <input id="iapp-card" name="card" type="file" accept="image/jpeg,image/png" capture="environment" required>
        <label for="iapp-selfie">2. ถ่ายเซลฟีหน้าตรง เห็นใบหน้าคนเดียว</label>
        <input id="iapp-selfie" name="selfie" type="file" accept="image/jpeg,image/png" capture="user" required>
        <p class="small muted">JPG หรือ PNG ไม่เกินภาพละ 5 MB · ตรวจได้ 3 ครั้งใน 24 ชั่วโมง</p>
        <label class="iapp-consent"><input type="checkbox" name="consent" value="iapp-v1" required>
          <span>ฉันมีอายุ 20 ปีขึ้นไป และยินยอมโดยชัดแจ้งให้ SkillBridge ส่งภาพบัตรและเซลฟีให้ iApp ประมวลผลข้อมูลชีวมิติเพื่อตรวจอายุ ตรวจว่าเป็นบุคคลจริง และเปรียบเทียบใบหน้า</span></label>
        <button class="btn primary" type="submit">ส่งภาพเพื่อตรวจสอบ</button>
        <p role="status" aria-live="polite"></p>
      </form>
      <aside class="panel"><h2>ข้อมูลของคุณ</h2><ul class="ticks">
        <li>วันเกิดบนบัตรต้องตรงกับบัญชี ระบบนี้ไม่ได้ตรวจทะเบียนราษฎร</li>
        <li>SkillBridge ไม่บันทึกภาพลงฐานข้อมูลหรือที่เก็บไฟล์ เก็บผล วันตรวจ วิธีตรวจ ค่าแฮชเลขบัตรและ 4 ตัวท้ายเพื่อป้องกันบัญชีซ้ำ</li>
        <li>เก็บเวลายินยอมและจำนวนครั้งที่ตรวจ หากไม่ยินยอมยังเรียนและทำเวิร์กช็อปได้</li>
        <li>ถอนความยินยอมหรือขอแก้ไขข้อมูลได้ที่หน้าความเป็นส่วนตัว</li>
      </ul><a href="#/privacy">ความเป็นส่วนตัวและการส่งคำขอ</a></aside>
    </div>`);
}

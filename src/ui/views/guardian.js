// Guardian consent pages: the child's invite link, and the guardian's mobile form (no account needed).

import { html } from '../html.js';
import { fmtDate, fmtDateTime, arrow } from '../format.js';
import { CONSENT_TEXT, RELATIONSHIPS, lineShareUrl } from '../../auth/guardian.js';

// Button shown to a real account that still needs a guardian (replaces the demo approval button).
export const guardianInviteButton = () =>
  html`<button class="btn small primary" type="button" data-real="guardian-invite">ส่งลิงก์ให้ผู้ปกครอง</button>`;

export function renderGuardianInvite(state, { url = '', expiresAt = '', status = 'loading', error = '' } = {}) {
  const body = status === 'ready'
    ? html`<div class="panel stack-form">
        <h2>ส่งลิงก์นี้ให้ผู้ปกครอง</h2>
        <p class="muted">ผู้ปกครองเปิดลิงก์บนมือถือ กรอกข้อมูลและยืนยันได้ในไม่กี่นาที ลิงก์ใช้ได้ครั้งเดียว หมดอายุ ${fmtDateTime(expiresAt)}</p>
        <input readonly value="${url}" aria-label="ลิงก์สำหรับผู้ปกครอง">
        <div class="row wrap">
          <a class="btn line-btn" href="${lineShareUrl(`ช่วยยืนยันการใช้งาน SkillBridge ให้หน่อยนะ ${url}`)}" target="_blank" rel="noopener"><img src="assets/line.png" width="28" height="28" alt="">ส่งทาง LINE ${arrow()}</a>
          <button class="btn" type="button" data-real="copy-invite" data-url="${url}">คัดลอกลิงก์</button>
        </div>
        <p class="muted small">เมื่อผู้ปกครองยืนยันแล้ว กลับมาที่หน้านี้หรือโหลดหน้าใหม่ บัญชีจะปลดล็อกทันที</p>
      </div>`
    : status === 'error'
      ? html`<p class="notice warn">${error || 'สร้างลิงก์ไม่สำเร็จ'}</p>`
      : html`<p class="empty">กำลังสร้างลิงก์…</p>`;
  return String(html`<header class="hero"><p class="eyebrow">ผู้ปกครองยืนยัน</p><h1>ขอให้ผู้ปกครองยืนยัน</h1>
    <p class="lede">ผู้ใช้อายุต่ำกว่า 20 ปีต้องมีผู้ปกครองยืนยันก่อนเริ่มใช้งาน</p></header>${body}`);
}

export function renderGuardianForm(state, { status = 'loading', token = '', info = null, error = '' } = {}) {
  const hero = (title, lede) => html`<header class="hero"><p class="eyebrow">สำหรับผู้ปกครอง</p><h1>${title}</h1><p class="lede">${lede}</p></header>`;
  if (status === 'loading') return String(html`${hero('กำลังตรวจลิงก์…', 'รอสักครู่')}`);
  if (status === 'invalid') return String(html`${hero('ลิงก์นี้ใช้ไม่ได้', 'ลิงก์อาจหมดอายุ ถูกใช้ไปแล้ว หรือพิมพ์ไม่ครบ ขอให้ผู้ใช้ส่งลิงก์ใหม่จากแอป')}`);
  if (status === 'done') return String(html`${hero('ยืนยันเรียบร้อย', 'ขอบคุณครับ บัญชีของผู้ใช้ปลดล็อกแล้ว คุณจะได้รับแจ้งทุกครั้งที่ผู้ใช้ตกลงรับงาน')}`);

  return String(html`${hero(`ยืนยันการใช้งานให้ ${info?.child_name ?? ''}`, 'กรอกข้อมูลของคุณ (ผู้ปกครอง) ใช้เวลาไม่กี่นาที')}
    <div class="two-col">
      <form class="panel stack-form" data-real="guardian-sign" data-token="${token}">
        <h2>ข้อมูลผู้ปกครอง</h2>
        ${error ? html`<p class="notice warn">${error}</p>` : ''}
        <label for="g-name">ชื่อ-นามสกุล</label><input id="g-name" name="guardianName" required autocomplete="name">
        <label for="g-rel">ความสัมพันธ์กับผู้ใช้</label>
        <select id="g-rel" name="relationship">${RELATIONSHIPS.map(([v, label]) => html`<option value="${v}">${label}</option>`)}</select>
        <label for="g-id">เลขบัตรประชาชน 13 หลัก</label>
        <input id="g-id" name="idNumber" required inputmode="numeric" autocomplete="off" maxlength="17" placeholder="x-xxxx-xxxxx-xx-x">
        <label for="g-birth">วันเกิด</label><input id="g-birth" name="birthDate" type="date" required>
        <p class="muted small">ระบบตรวจรูปแบบเลขบัตรและอายุ 20 ปีขึ้นไป (การตรวจเบื้องต้น ยังไม่ใช่ e-KYC) แล้วเก็บเพียงค่าแฮชกับเลข 4 ตัวท้าย</p>
        <label for="g-sign">ลงชื่อ (พิมพ์ชื่อ-นามสกุลอีกครั้ง)</label><input id="g-sign" name="signedName" required>
        <label class="radio"><input type="checkbox" name="agree" required> ข้าพเจ้าได้อ่านและยินยอมตามข้อความด้านข้าง</label>
        <button class="btn primary" type="submit">ยืนยันและลงนาม ${arrow()}</button>
      </form>
      <div class="panel"><h2>ข้อความยินยอม</h2><ul class="ticks">${CONSENT_TEXT.map((t) => html`<li>${t}</li>`)}</ul>
        ${info?.expires_at ? html`<p class="muted small">ลิงก์หมดอายุ ${fmtDate(info.expires_at)}</p>` : ''}</div>
    </div>`);
}

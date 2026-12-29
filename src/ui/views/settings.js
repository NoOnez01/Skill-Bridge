// Account settings. Profile editing and privacy requests have their own pages.
import { html } from '../html.js';
import { arrow, fmtDate } from '../format.js';
import { me, eligibilityOf } from '../../selectors.js';
import { emailNotifyPanel } from './privacy.js';
import { LINE_PROVIDER } from '../../config.js';

const KIND_TH = { user: 'ผู้ใช้', employer: 'นายจ้าง', admin: 'ผู้ดูแลระบบ' };
const TIER_TH = { minor: 'อายุ 15–17 ปี', young: 'อายุ 18–19 ปี', adult: 'อายุ 20 ปีขึ้นไป', blocked: 'อายุต่ำกว่า 15 ปี' };

function accountPanel(p) {
  return html`<div class="panel" id="account-details"><h2>ข้อมูลบัญชี</h2>
    <dl class="pdpa-list">
      <div><dt>อีเมลที่ใช้เข้าสู่ระบบ</dt><dd>${p.email || 'ยังไม่ได้เพิ่มอีเมล'}</dd></div>
      <div><dt>ประเภทบัญชี</dt><dd>${KIND_TH[p.kind] ?? '-'}</dd></div>
      ${p.birthDate ? html`<div><dt>วันเกิด</dt><dd>${fmtDate(p.birthDate)} <span class="muted small">· <a href="#/privacy">ขอแก้ไขวันเกิด</a></span></dd></div>` : ''}
    </dl>
  </div>`;
}

function identityPanel(state, p, now) {
  if (p.kind !== 'user') return '';
  const e = eligibilityOf(state, p.id, now);
  const adult = e.tier === 'adult';
  const blocked = e.tier === 'blocked';
  const verified = !blocked && (adult ? !e.needsAgeCheck : p.guardianVerified);
  const status = blocked ? 'ยังไม่ถึงเกณฑ์' : verified ? 'ยืนยันแล้ว' : adult ? 'ยังไม่ยืนยัน' : 'รอผู้ปกครอง';
  const detail = blocked ? 'ยังไม่สามารถใช้งานได้'
    : adult ? (verified ? 'รับงาน แชท และจ้างงานได้' : 'ใช้บัตรประชาชนและเซลฟีเพื่อเปิดใช้แชท รับงาน และจ้างงาน')
      : p.guardianVerified ? 'ผู้ปกครองยืนยันแล้ว' : 'ส่งลิงก์ให้ผู้ปกครองยืนยันก่อนเริ่มใช้งาน';
  return html`<section class="panel settings-action" id="identity" aria-labelledby="age-title">
    <div class="row between wrap"><h2 id="age-title">การยืนยันอายุ</h2>
      <span class="badge ${verified ? 'ok' : 'pending'}">${status}</span></div>
    <p>${TIER_TH[e.tier]} · ${detail}</p>
    ${blocked || verified ? '' : adult
      ? html`<a class="btn primary" href="#/verify-age">ยืนยันอายุผ่าน iApp ${arrow()}</a>`
      : html`<a class="btn primary" href="#/guardian-invite">ส่งลิงก์ให้ผู้ปกครอง ${arrow()}</a>`}
  </section>`;
}

// One row per way in: what is linked, and a button for what is not. All of them open the same account.
const methodRow = (name, on, detail, action = '') => html`<li class="method-row">
    ${name === 'LINE' ? html`<img class="method-logo line-logo" src="assets/line.png" width="34" height="34" alt="">`
      : name === 'Google' ? html`<img class="method-logo" src="assets/google.png" width="34" height="34" alt="">`
      : html`<svg class="method-logo mail-logo" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" aria-hidden="true"><rect x="2" y="5" width="20" height="14" rx="3"/><path d="m3 7 9 6 9-6"/></svg>`}
    <span class="method-name"><strong>${name}</strong>
    <span class="muted small">${detail}</span></span>${on ? html`<span class="badge ok">เชื่อมแล้ว</span>` : action}</li>`;

function signInPanel(linked = { status: 'off' }) {
  if (linked.status === 'off') return '';
  if (linked.status !== 'ready') {
    return html`<div class="panel" id="sign-in-methods" aria-live="polite"><h2>วิธีเข้าสู่ระบบ</h2>
      ${linked.status === 'error'
        ? html`<p>โหลดวิธีเข้าสู่ระบบไม่ได้ โปรดลองอีกครั้ง</p><button type="button" class="btn ghost" data-local="retry-identities">ลองใหม่</button>`
        : html`<p>กำลังตรวจสอบการเชื่อมต่อ…</p>`}
    </div>`;
  }
  const ids = linked.identities ?? [];
  const line = ids.find((i) => i.provider === LINE_PROVIDER);
  const google = ids.find((i) => i.provider === 'google');
  const pending = linked.pendingEmail ?? '';
  return html`<div class="panel" id="sign-in-methods"><h2>วิธีเข้าสู่ระบบ</h2>
    <p class="muted small">เชื่อมได้หลายวิธี ทุกวิธีจะเข้าสู่บัญชี SkillBridge เดิม</p>
    <ul class="method-list">
      ${methodRow('LINE', line, line ? (line.name || 'เข้าสู่ระบบด้วย LINE ได้') : 'ยังไม่ได้เชื่อม',
        html`<button class="btn line-btn small" type="button" data-real="link-line">เชื่อมต่อ LINE</button>`)}
      ${methodRow('Google', google, google ? (google.email || 'เข้าสู่ระบบด้วย Google ได้') : 'ยังไม่ได้เชื่อม',
        html`<button class="btn google-btn small" type="button" data-real="link-google">เชื่อม Google</button>`)}
      ${methodRow('อีเมล', linked.email, linked.email || (pending ? pending : 'ยังไม่ได้เพิ่ม'),
        pending ? html`<span class="badge warn">รอยืนยัน</span>` : html`<a class="btn small" href="#/settings" data-local="focus-email">เพิ่มอีเมล</a>`)}
    </ul>
    ${pending ? html`<p class="muted small">ส่งลิงก์ยืนยันไปที่ ${pending} แล้ว กดลิงก์ในอีเมลก่อนจึงจะใช้เข้าสู่ระบบได้ ถ้าไม่ได้รับ ให้ดูในโฟลเดอร์สแปม หรือกรอกด้านล่างเพื่อส่งใหม่</p>` : ''}
    ${passwordForm(linked)}
  </div>`;
}

// Add a password to a LINE/Google account (same account, same data) or change the existing one.
function passwordForm(linked) {
  const hasPassword = (linked.identities ?? []).some((i) => i.provider === 'email');
  const email = linked.email ?? '';
  if (!email) {
    return html`<form class="stack-form password-form" data-real="add-email-password">
      <h3>เพิ่มอีเมลและรหัสผ่าน</h3>
      <p class="muted small">บัญชีนี้ยังไม่มีอีเมล (LINE ไม่ได้ส่งอีเมลมาให้) ใส่อีเมลและตั้งรหัสผ่าน แล้วกดลิงก์ยืนยันที่ส่งไปในอีเมล จากนั้นเข้าสู่ระบบด้วยอีเมลและรหัสผ่านนี้ได้ ใช้บัญชีเดิม ข้อมูลเดิม</p>
      <label for="add-email">อีเมล</label>
      <input id="add-email" name="email" type="email" maxlength="254" autocomplete="email" required>
      <label for="new-pw">รหัสผ่านใหม่</label>
      <input id="new-pw" name="password" type="password" minlength="8" maxlength="72" autocomplete="new-password" required>
      <label for="new-pw2">พิมพ์รหัสผ่านอีกครั้ง</label>
      <input id="new-pw2" name="confirm" type="password" minlength="8" maxlength="72" autocomplete="new-password" required>
      <span class="hint">อย่างน้อย 8 ตัว มีทั้งตัวอักษรภาษาอังกฤษและตัวเลข · อีเมลต้องยังไม่เคยใช้กับบัญชีอื่น</span>
      <button class="btn small" type="submit">บันทึกและส่งลิงก์ยืนยัน</button>
    </form>`;
  }
  return html`<form class="stack-form password-form" data-real="set-password">
    <h3>${hasPassword ? 'เปลี่ยนรหัสผ่าน' : 'ตั้งรหัสผ่าน'}</h3>
    <p class="muted small">${hasPassword ? 'ใช้เข้าสู่ระบบด้วยอีเมล ' : 'ตั้งรหัสผ่านเพื่อเข้าสู่ระบบด้วยอีเมล '}<strong>${email}</strong>${hasPassword ? '' : ' ได้อีกทาง ใช้บัญชีเดิม ข้อมูลเดิม ไม่ต้องสมัครใหม่'}</p>
    <label for="new-pw">รหัสผ่านใหม่</label>
    <input id="new-pw" name="password" type="password" minlength="8" maxlength="72" autocomplete="new-password" required>
    <label for="new-pw2">พิมพ์รหัสผ่านอีกครั้ง</label>
    <input id="new-pw2" name="confirm" type="password" minlength="8" maxlength="72" autocomplete="new-password" required>
    <span class="hint">อย่างน้อย 8 ตัว มีทั้งตัวอักษรภาษาอังกฤษและตัวเลข</span>
    <button class="btn small" type="submit">${hasPassword ? 'เปลี่ยนรหัสผ่าน' : 'ตั้งรหัสผ่าน'}</button>
  </form>`;
}

const browserPanel = () => html`<div class="panel"><h2>แจ้งเตือนในเบราว์เซอร์</h2>
  <p class="muted small">แสดงแจ้งเตือนบนเครื่องนี้ขณะเปิดเว็บไว้ (นอกจากอีเมล)</p>
  <button class="btn small ghost" type="button" data-local="enable-notify">เปิดแจ้งเตือนในเบราว์เซอร์</button></div>`;

export function renderSettings(state, now, linked) {
  const p = me(state);
  if (!p) return '';
  const admin = p.kind === 'admin';
  return String(html`<header class="settings-title row between wrap"><h1>ตั้งค่าบัญชี</h1>
      <a class="btn ghost small" href="#/profile-settings">ตั้งค่าโปรไฟล์</a>
    </header>
    ${identityPanel(state, p, now)}
    <div class="two-col">
      <div class="col">${signInPanel(linked)}${accountPanel(p)}</div>
      <div class="col">${admin ? '' : emailNotifyPanel(state, p)}${admin ? '' : browserPanel()}
        <div class="panel"><h2>ออกจากระบบ</h2><button class="btn ghost" type="button" data-action="logout">ออกจากระบบ</button></div>
      </div>
    </div>`);
}

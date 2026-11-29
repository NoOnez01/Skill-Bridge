// Account settings (#/settings): display name, sign-in email, identity checks, Gmail notifications, PDPA data
// rights and sign-out in one place. Birth date is shown but frozen (the age rules depend on it).

import { html } from '../html.js';
import { arrow, fmtDate } from '../format.js';
import { me, eligibilityOf } from '../../selectors.js';
import { emailNotifyPanel, dataPanel } from './privacy.js';
import { IMAGE_KINDS, ACCEPT, isImageUrl, URL_FIELD } from '../../domain/profile-images.js';
import { AVATAR_PRESETS, AVATAR_PARTS, presetIdOf } from '../../domain/avatar.js';
import { avatarSvg, discoveryOf } from '../avatar-svg.js';

const KIND_TH = { user: 'ผู้ใช้', employer: 'นายจ้าง', admin: 'ผู้ดูแลระบบ' };
const TIER_TH = { minor: 'อายุ 15–17 ปี', young: 'อายุ 18–19 ปี', adult: 'อายุ 20 ปีขึ้นไป', blocked: 'อายุต่ำกว่า 15 ปี' };

function accountPanel(p) {
  return html`<div class="panel" id="account"><h2>ข้อมูลบัญชี</h2>
    <form class="stack-form" data-action="updateName">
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

// Sign-in methods. `linked` = { status: 'loading' | 'ready' | 'off', identities: [{ provider, email }] } from app.js.
const PROVIDER_TH = { google: 'Google', email: 'อีเมลและรหัสผ่าน', 'custom:line': 'LINE' };
function signInPanel(linked = { status: 'off' }) {
  if (linked.status === 'off') return '';
  const ids = linked.identities ?? [];
  const google = ids.find((i) => i.provider === 'google');
  return html`<div class="panel" id="sign-in-methods"><h2>วิธีเข้าสู่ระบบ</h2>
    ${linked.status === 'loading' ? html`<p class="muted small">กำลังโหลด...</p>` : html`<ul class="plain">${ids.map((i) => html`<li>✓ ${PROVIDER_TH[i.provider] ?? i.provider}${i.email ? html` <span class="muted small">(${i.email})</span>` : ''}</li>`)}</ul>
    ${google ? html`<p class="muted small">เข้าสู่ระบบด้วย Google ได้แล้ว ใช้บัญชีเดิม ข้อมูลเดิม</p>`
      : html`<p class="muted small">เพิ่ม Google เพื่อเข้าสู่ระบบได้อีกทาง และใช้อีเมล Gmail รับแจ้งเตือน (ข้อมูลอยู่ในบัญชีเดิม)</p>
        <button class="btn google-btn small" type="button" data-real="link-google"><span class="g-mark" aria-hidden="true">G</span> เชื่อมบัญชี Google</button>`}
      ${passwordForm(linked)}`}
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

// Profile picture: pick one of the characters, or upload a photo (the photo form is in imagesPanel below).
function avatarPanel(state, p) {
  const current = presetIdOf(discoveryOf(state, p.id)?.avatar);
  const photo = isImageUrl(p.avatarUrl);
  return html`<div class="panel" id="avatar-picker"><h2>รูปโปรไฟล์</h2>
    <p class="muted small">เลือกตัวการ์ตูน หรืออัปโหลดรูปของคุณเองด้านล่าง ${photo ? 'ตอนนี้ใช้รูปที่อัปโหลด เลือกตัวการ์ตูนเพื่อเปลี่ยนแทนรูป' : ''}</p>
    <form class="stack-form" data-action="chooseAvatar">
      <fieldset class="avatar-grid"><legend class="sr">เลือกตัวการ์ตูน</legend>
        ${AVATAR_PRESETS.map((pr) => html`<label class="avatar-choice"><input type="radio" name="preset" value="${pr.id}" ${!photo && current === pr.id ? 'checked' : ''} required>
          ${avatarSvg(pr.spec, { size: 72 })}<span>${AVATAR_PARTS.body[pr.id].name}</span></label>`)}
      </fieldset>
      <div class="row wrap"><button class="btn small" type="submit">ใช้ตัวการ์ตูนนี้</button>
        ${current && !photo ? html`<button class="btn small ghost" type="button" data-action="chooseAvatar" data-preset="">ไม่ใช้ตัวการ์ตูน</button>` : ''}</div>
    </form>
  </div>`;
}

function imagesPanel(p) {
  return html`<div class="panel" id="profile-images"><h2>รูปหน้าปกและปกหลัง</h2>
    <p class="muted small">แสดงในหน้าโปรไฟล์ให้ทุกคนที่เข้าระบบเห็น ระบบย่อรูปและลบข้อมูลตำแหน่ง (GPS) ในรูปให้ก่อนอัปโหลด</p>
    ${Object.entries(IMAGE_KINDS).map(([kind, spec]) => {
      const url = p[URL_FIELD[kind]];
      return html`<form class="image-form" data-action="setProfileImage">
        <input type="hidden" name="kind" value="${kind}">
        <strong>${spec.label}</strong> <span class="muted small">${spec.hint}</span>
        ${isImageUrl(url) ? html`<img class="image-preview ${kind}" src="${url}" alt="${spec.label}ปัจจุบัน">` : html`<p class="muted small">ยังไม่มีรูป</p>`}
        <label class="sr" for="img-${kind}">เลือก${spec.label}</label>
        <input id="img-${kind}" type="file" name="file" accept="${ACCEPT}" required>
        <div class="row wrap"><button class="btn small" type="submit">อัปโหลด</button>
          ${isImageUrl(url) ? html`<button class="btn small ghost" type="button" data-action="setProfileImage" data-kind="${kind}" data-url="">ลบรูป</button>` : ''}</div>
      </form>`;
    })}
  </div>`;
}

const browserPanel = () => html`<div class="panel"><h2>แจ้งเตือนในเบราว์เซอร์</h2>
  <p class="muted small">แสดงแจ้งเตือนบนเครื่องนี้ขณะเปิดเว็บไว้ (นอกจากอีเมล)</p>
  <button class="btn small ghost" type="button" data-local="enable-notify">เปิดแจ้งเตือนในเบราว์เซอร์</button></div>`;

export function renderSettings(state, now, linked) {
  const p = me(state);
  if (!p) return '';
  const admin = p.kind === 'admin';
  return String(html`<header class="hero"><p class="eyebrow">บัญชี</p><h1>ตั้งค่าบัญชี</h1>
      <p class="lede">จัดการชื่อ การแจ้งเตือน การยืนยันตัวตน และข้อมูลส่วนบุคคลของคุณ</p></header>
    <div class="two-col">
      <div class="col">${accountPanel(p)}${signInPanel(linked)}${admin ? '' : avatarPanel(state, p)}${admin ? '' : imagesPanel(p)}${identityPanel(state, p, now)}${admin ? '' : browserPanel()}</div>
      <div class="col">${admin ? '' : emailNotifyPanel(state, p)}${admin ? '' : dataPanel(state, p)}
        <div class="panel"><h2>ออกจากระบบ</h2><button class="btn ghost" type="button" data-action="logout">ออกจากระบบ</button></div>
      </div>
    </div>`);
}

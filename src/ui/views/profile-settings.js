// Edit the signed-in account's public profile. No profile ID is accepted from the URL.
import { html } from '../html.js';
import { me } from '../../selectors.js';
import { IMAGE_KINDS, ACCEPT, isImageUrl, URL_FIELD } from '../../domain/profile-images.js';
import { AVATAR_PRESETS, AVATAR_PARTS, presetIdOf } from '../../domain/avatar.js';
import { avatarSvg, discoveryOf } from '../avatar-svg.js';

function details(p) {
  const bio = p.kind === 'user' ? p.bio : p.about;
  return html`<section class="panel" id="profile-details"><h2>ข้อมูลที่แสดงบนโปรไฟล์</h2>
    <form class="stack-form" data-action="updateName">
      <label for="set-name">ชื่อที่แสดง</label>
      <input id="set-name" name="name" required maxlength="120" value="${p.name}" autocomplete="name">
      <button class="btn small" type="submit">บันทึกชื่อ</button>
    </form>
    ${p.kind === 'admin' ? '' : html`<form class="stack-form bio-form" data-real="update-bio">
      <label for="bio-input">${p.kind === 'user' ? 'แนะนำตัว' : 'แนะนำบริษัท'}</label>
      <textarea id="bio-input" name="bio" maxlength="300" rows="4" placeholder="${p.kind === 'user' ? 'เล่าถึงทักษะและงานที่คุณสนใจ' : 'แนะนำร้านหรือบริษัทของคุณ'}">${bio === 'บัญชีจริง' ? '' : bio}</textarea>
      <span class="hint">ไม่เกิน 300 ตัวอักษร</span>
      <button class="btn primary small" type="submit">บันทึกข้อความ</button>
    </form>`}
  </section>`;
}

// Profile picture: pick one of the characters, or upload a photo (the photo form is in imagesPanel below).
function avatarPanel(state, p) {
  const current = presetIdOf(discoveryOf(state, p.id)?.avatar);
  const photo = isImageUrl(p.avatarUrl);
  return html`<div class="panel" id="avatar-picker"><h2>รูปโปรไฟล์</h2>
    <p class="muted small">เลือกตัวการ์ตูน หรืออัปโหลดรูปของคุณเองที่หัวข้อรูปภาพ ${photo ? 'ตอนนี้ใช้รูปที่อัปโหลด เลือกตัวการ์ตูนเพื่อเปลี่ยนแทนรูป' : ''}</p>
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
  return html`<div class="panel" id="profile-images"><h2>รูปภาพและรูปปก</h2>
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

export function renderProfileSettings(state) {
  const p = me(state);
  if (!p) return '';
  const admin = p.kind === 'admin';
  return String(html`<header class="settings-title row between wrap"><h1>ตั้งค่าโปรไฟล์</h1>
    <a class="btn ghost small" href="#/profile/${p.id}">ดูโปรไฟล์ของฉัน</a>
  </header>
  <div class="two-col">
    <div class="col">${details(p)}${admin ? '' : avatarPanel(state, p)}</div>
    <div class="col">${admin ? '' : imagesPanel(p)}
      <a class="btn ghost" href="#/settings">ตั้งค่าบัญชี</a>
    </div>
  </div>`);
}

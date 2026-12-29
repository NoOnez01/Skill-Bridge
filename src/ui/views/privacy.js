// PDPA: public privacy notice (#/privacy), the consent gate after sign-in (#/consent), and the "my data" panel
// where people use their rights (copy, correct, delete, withdraw).

import { html } from '../html.js';
import { arrow, fmtDate } from '../format.js';
import { me } from '../../selectors.js';
import { PDPA_SECTIONS, PDPA_VERSION, DATA_REQUESTS } from '../../domain/pdpa.js';
import { emailTarget } from '../../../supabase/functions/_shared/email.js';

const notice = () => html`<div class="panel privacy"><h2>ประกาศความเป็นส่วนตัว (PDPA)</h2>
  <p class="muted small">ฉบับ ${PDPA_VERSION} · ข้อความตัวอย่างช่วงนำร่อง ต้องให้นักกฎหมายตรวจก่อนใช้จริง</p>
  <dl class="pdpa-list">${PDPA_SECTIONS.map(([t, d]) => html`<div><dt>${t}</dt><dd>${d}</dd></div>`)}</dl></div>`;

export function renderPrivacy(state) {
  const p = state && me(state);
  return String(html`<header class="hero"><p class="eyebrow">ความเป็นส่วนตัว</p><h1>เราดูแลข้อมูลของคุณอย่างไร</h1>
      <p class="lede">ตาม พ.ร.บ.คุ้มครองข้อมูลส่วนบุคคล พ.ศ. 2562 (PDPA) เก็บเท่าที่จำเป็น บอกชัดว่าใช้ทำอะไร และคุณขอดู แก้ ลบ หรือถอนความยินยอมได้</p></header>
    ${p && p.kind !== 'admin' ? dataPanel(state, p) : ''}
    ${notice()}`);
}

// Shown after sign-in until the current notice is accepted (app.js redirects here).
export function renderConsent(state) {
  const p = me(state);
  return String(html`<header class="hero"><p class="eyebrow">ก่อนเริ่มใช้งาน</p><h1>ขอความยินยอมตาม PDPA</h1>
      <p class="lede">${p?.pdpaVersion ? 'ประกาศความเป็นส่วนตัวมีการเปลี่ยนแปลง กรุณาอ่านและยืนยันอีกครั้ง' : 'อ่านว่าเราเก็บและใช้ข้อมูลอะไร แล้วกดยินยอมเพื่อเริ่มใช้งาน'}</p></header>
    ${notice()}
    <form class="panel stack-form" data-action="acceptPdpa">
      <label class="radio"><input type="checkbox" name="agree" required> ข้าพเจ้าอ่านและยินยอมให้เก็บและใช้ข้อมูลตามประกาศนี้</label>
      <p class="muted small">ผู้ใช้อายุต่ำกว่า 20 ปี ผู้ปกครองจะยืนยันความยินยอมอีกขั้นผ่านลิงก์บนมือถือ · ถอนความยินยอมได้ที่<a href="#/privacy">หน้าความเป็นส่วนตัว</a></p>
      <div class="row wrap"><button class="btn primary" type="submit">ยินยอมและเริ่มใช้งาน ${arrow()}</button>
        <button class="btn ghost" type="button" data-action="logout">ไม่ยินยอม ออกจากระบบ</button></div>
    </form>`);
}

// Gmail notifications: on by default, sent to the sign-in email unless another address is given.
export function emailNotifyPanel(state, p) {
  if (state.session !== p.id) return '';
  const on = p.emailNotify !== false;
  const target = emailTarget({ emailNotify: true, notifyEmail: p.notifyEmail, loginEmail: p.email });
  return html`<div class="panel" id="email-notify"><h2>การแจ้งเตือนทาง Gmail</h2>
    <p class="muted small">ส่งอีเมลเมื่อมีข้อความแชท การจ้างงาน ผลตรวจงาน หรือเกียรติบัตรใหม่ ${target ? html`ไปที่ <strong>${target}</strong>` : 'ยังไม่มีอีเมล (เข้าสู่ระบบด้วย LINE) ใส่อีเมลด้านล่างเพื่อรับแจ้งเตือน'}</p>
    <form class="stack-form" data-action="setEmailNotify">
      <label class="check"><input type="checkbox" name="on" ${on ? 'checked' : ''}> ส่งแจ้งเตือนทางอีเมล</label>
      <label class="sr" for="notify-email">อีเมลสำหรับแจ้งเตือน</label>
      <input id="notify-email" name="email" type="email" maxlength="254" value="${p.notifyEmail ?? ''}" placeholder="อีเมลอื่น (ไม่บังคับ) เช่น name@gmail.com">
      <button class="btn small" type="submit">บันทึก</button>
    </form>
  </div>`;
}

export function dataPanel(state, p) {
  if (state.session !== p.id) return '';
  const mine = (state.dataRequests ?? []).filter((r) => r.userId === p.id).reverse();
  return html`<div class="panel" id="my-data"><h2>ส่งคำขอเกี่ยวกับข้อมูลส่วนตัว</h2>
    <p class="muted small">ยินยอมเมื่อ ${p.pdpaAt ? fmtDate(p.pdpaAt) : '-'} · ฉบับ ${p.pdpaVersion ?? '-'}</p>
    <form class="inline-form" data-action="requestData">
      <label class="sr" for="dr-kind">คำขอ</label>
      <select id="dr-kind" name="kind">${Object.entries(DATA_REQUESTS).map(([k, v]) => html`<option value="${k}">${v}</option>`)}</select>
      <input name="note" maxlength="300" placeholder="รายละเอียดเพิ่มเติม (ไม่บังคับ)">
      <button class="btn small" type="submit">ส่งคำขอ</button>
    </form>
    ${mine.length ? html`<ul class="plain small">${mine.map((r) => html`<li>${DATA_REQUESTS[r.kind]} · ${fmtDate(r.at)} · ${r.status === 'open' ? 'กำลังดำเนินการ' : 'เสร็จแล้ว'}</li>`)}</ul>` : ''}
  </div>`;
}

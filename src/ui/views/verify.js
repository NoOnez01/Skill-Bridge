// Public certificate check (#/verify/:code): works signed out. Shows the certificate, a QR back to this page,
// recomputes the SHA-256 in the browser and shows the original work the certificate points to. Printable.

import { html } from '../html.js';
import { fmtDate, arrow } from '../format.js';
import { qrSvg } from '../qr.js';
import { certificateHash, evidenceHash, verifyUrl, isCode } from '../../domain/certificate.js';
import { filesList } from './growth.js';

// `vs` = { status: 'loading' | 'ready' | 'invalid', code, cert, base }. cert.work is the certified version.
export function renderVerify(_state, vs) {
  if (!vs || vs.status === 'loading') return String(html`<header class="hero center"><h1>กำลังตรวจสอบเกียรติบัตร…</h1></header>`);
  if (!vs.code) {
    return String(html`<header class="hero center"><p class="eyebrow">ตรวจสอบเกียรติบัตร</p><h1>ตรวจสอบเกียรติบัตร SkillBridge</h1>
      <p class="lede">เปิดลิงก์ที่อยู่บนเกียรติบัตร หรือสแกน QR บนเกียรติบัตรด้วยกล้องมือถือ ระบบจะแสดงผลการตรวจสอบให้ทันที</p></header>`);
  }
  if (vs.status === 'invalid' || !vs.cert || !isCode(vs.cert.code)) {
    return String(html`<header class="hero center"><p class="eyebrow">ตรวจสอบเกียรติบัตร</p><h1>ไม่พบเกียรติบัตรรหัสนี้</h1>
      <p class="lede">ตรวจรหัส 10 ตัวอีกครั้ง หรือสแกน QR บนเกียรติบัตร รหัส: ${vs?.code ?? '-'}</p></header>`);
  }
  const c = vs.cert;
  const hashOk = certificateHash(c) === c.hash;
  const workOk = c.work ? evidenceHash(c.work.text ?? '') === c.evidenceHash : false;
  const valid = hashOk && workOk && !c.revoked;
  const url = verifyUrl(vs.base ?? '', c.code);
  return String(html`
    <header class="hero no-print"><p class="eyebrow">ตรวจสอบเกียรติบัตร</p>
      <h1>${valid ? 'เกียรติบัตรนี้ถูกต้อง' : c.revoked ? 'เกียรติบัตรนี้ถูกเพิกถอนแล้ว' : 'ข้อมูลไม่ตรงกัน'}</h1>
      <div class="row wrap"><span class="badge ${valid ? 'ok' : 'warn'}">${valid ? '✓ แฮชตรงกับที่บันทึกไว้' : '✗ ตรวจสอบไม่ผ่าน'}</span></div>
      <div class="hero-cta"><button class="btn primary" type="button" data-local="print">พิมพ์ / บันทึกเป็น PDF ${arrow()}</button>
        <button class="btn ghost" type="button" data-real="copy-invite" data-url="${url}">คัดลอกลิงก์</button></div></header>
    <article class="certificate ${valid ? '' : 'invalid'}">
      <div class="cert-top"><span class="brand-mini">SkillBridge</span><span class="muted small">เกียรติบัตรดิจิทัลตรวจสอบได้</span></div>
      <p class="cert-label">มอบให้แก่</p>
      <h2 class="cert-name">${c.holderName}</h2>
      <p>ทำเวิร์กช็อป <strong>${c.workshopTitle}</strong> (${c.track}) จนจบ ได้คะแนน <strong>${c.score}/100</strong> ตามเกณฑ์ที่เปิดเผย</p>
      <p class="muted small">ออกเมื่อ ${fmtDate(c.issuedAt ?? `${c.issuedOn}T12:00:00+07:00`)} · คะแนนประเมินโดย AI (ช่วงนำร่องใช้ระบบจำลอง)</p>
      <div class="cert-foot">
        <div class="qr-box">${qrSvg(url, `QR สำหรับตรวจสอบเกียรติบัตร ${c.code}`)}</div>
        <dl class="cert-meta">
          <div><dt>รหัสตรวจสอบ</dt><dd class="code">${c.code}</dd></div>
          <div><dt>SHA-256 ของเกียรติบัตร</dt><dd class="hash">${c.hash}</dd></div>
          <div><dt>SHA-256 ของผลงานต้นฉบับ</dt><dd class="hash">${c.evidenceHash}</dd></div>
        </dl>
      </div>
    </article>
    <div class="panel no-print"><h2>ผลงานต้นฉบับที่เกียรติบัตรนี้อ้างถึง</h2>
      <p class="muted small">ระบบเก็บทุกฉบับแบบแก้ไม่ได้ แฮชด้านบนคิดจากข้อความนี้ ${workOk ? '(ตรงกัน)' : '(ไม่ตรงกัน)'}</p>
      ${c.work ? html`<p class="version-text">${c.work.text}</p>${c.work.link ? html`<p><a href="${c.work.link}" target="_blank" rel="noopener nofollow">${c.work.link}</a></p>` : ''}${filesList(c.work.files)}` : html`<p class="empty">ไม่พบผลงาน</p>`}
      <details class="how"><summary>ตรวจสอบเองอย่างไร</summary><ul>
        <li>แฮชของเกียรติบัตร = SHA-256 ของ <code>รหัส|ชื่อ|เวิร์กช็อป|คะแนน|วันที่ออก|แฮชผลงาน</code></li>
        <li>หน้านี้คิดแฮชใหม่ในเบราว์เซอร์ของคุณ แล้วเทียบกับค่าที่ฐานข้อมูลบันทึกไว้ตอนออก</li>
        <li>สิ่งที่พิสูจน์ได้: SkillBridge บันทึกผลนี้ไว้และไม่ได้แก้ภายหลัง ส่วนความแม่นยำของคะแนนยังขึ้นกับระบบให้คะแนนช่วงนำร่อง</li></ul></details>
    </div>`);
}

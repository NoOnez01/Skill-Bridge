// Small shared view pieces.

import { html } from './html.js';

const dateFmt = new Intl.DateTimeFormat('th-TH', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Bangkok' });
const dateTimeFmt = new Intl.DateTimeFormat('th-TH', {
  day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Bangkok',
});

export const fmtDate = (iso) => dateFmt.format(new Date(iso));
export const fmtDateTime = (iso) => dateTimeFmt.format(new Date(iso));

// Every AI score in the app carries the spec's label (§3).
export const scoreStamp = (total) => html`<span class="score"><b>${total}</b><small>ประเมินโดย AI</small></span>`;

// Review questions, verbatim from spec §4.
export const REVIEW_QUESTIONS = [
  ['rehire', 'จะจ้างหรือทำงานกับคนนี้อีกไหม'],
  ['onTime', 'ส่งงาน (หรือจ่ายงาน) ตรงเวลาไหม'],
  ['asAgreed', 'งานตรงตามที่ตกลงไหม'],
];

export const VERIFICATION_LABEL = { juristic: 'นิติบุคคล', individual: 'บุคคลธรรมดา', pending: 'รอตรวจเอกสาร' };

export const notFound = (what) => html`<h1>ไม่พบ${what}</h1><p class="lede">ลิงก์อาจไม่ถูกต้อง ลองเลือกจากเมนูด้านบน</p>`;

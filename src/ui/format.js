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

// Initial-letter avatar. Thai leading vowels (เ แ โ ใ ไ) are skipped so the circle shows a consonant.
export const avatar = (person, size = '') => {
  const name = person?.name ?? '?';
  const letter = (name.replace(/^[\s(]*[เแโใไ]?/, '')[0] ?? name[0] ?? '?');
  return html`<span class="avatar ${size} ${person?.kind === 'employer' ? 'is-employer' : ''}" aria-hidden="true">${letter}</span>`;
};

// Stable colour slot per track, so the same track reads the same everywhere.
export const trackClass = (state, track) => `track-${Math.max(0, [...new Set(state.workshops.map((w) => w.track))].indexOf(track)) % 3}`;

export const notFound = (what) => html`<h1>ไม่พบ${what}</h1><p class="lede">ลิงก์อาจไม่ถูกต้อง ลองเลือกจากเมนูด้านบน</p>`;

// Shared view pieces and Thai copy. Everything returns html`` (SafeHtml) so it nests without double-escaping.

import { questionsOf } from '../domain/review.js';
import { html } from './html.js';

const TZ = 'Asia/Bangkok';
const dFmt = new Intl.DateTimeFormat('th-TH', { day: 'numeric', month: 'short', year: 'numeric', timeZone: TZ });
const dtFmt = new Intl.DateTimeFormat('th-TH', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: TZ });
export const fmtDate = (iso) => dFmt.format(new Date(iso));
export const fmtDateTime = (iso) => dtFmt.format(new Date(iso));

// Initial letter, skipping Thai leading vowels (เ แ โ ใ ไ) so the circle shows a consonant.
export const initial = (name = '?') => (name.replace(/^[\s(]*[เแโใไ]?/, '')[0] ?? name[0] ?? '?');
export const avatar = (person, size = '') =>
  html`<span class="avatar ${person?.kind === 'employer' ? 'emp' : 'usr'} ${size}" aria-hidden="true">${initial(person?.name)}</span>`;

export const aiLabel = () => html`<span class="ai">ประเมินโดย AI</span>`;
export const scoreBox = (total, big = false) =>
  html`<span class="score ${big ? 'big' : ''}"><strong>${total}</strong><small>/100</small></span>`;

export const VERIFICATION_LABEL = { juristic: 'นิติบุคคล', individual: 'บุคคลธรรมดา', pending: 'รอตรวจเอกสาร' };
export const verificationBadge = (p) =>
  html`<span class="badge ${p.verification === 'pending' ? 'warn' : 'ok'}">${p.verification === 'pending' ? 'รอตรวจเอกสาร' : `ยืนยันแล้ว · ${VERIFICATION_LABEL[p.verification]}`}</span>`;

// One review's answers (one line per question of its own form) and the reviewer's comment.
export const reviewAnswers = (r) => html`<ul class="answers">${questionsOf(r.answers).map(([k, q]) => html`<li class="${r.answers[k] ? 'yes' : 'no'}">${r.answers[k] ? '✓' : '✗'} ${q}</li>`)}</ul>
  ${r.answers?.comment ? html`<blockquote class="review-comment">“${r.answers.comment}”</blockquote>` : ''}`;

export const arrow = () => html`<span class="arrow" aria-hidden="true">↗</span>`;
export const back = (href, label) => html`<a class="back" href="${href}">← ${label}</a>`;
export const notFound = (what) => html`<header class="hero center"><h1>ไม่พบ${what}</h1>
  <p class="lede">ลิงก์อาจไม่ถูกต้อง หรือรายการนี้ถูกลบไปแล้ว</p>
  <div class="hero-cta"><a class="btn primary" href="#/dashboard">กลับหน้าหลัก ${arrow()}</a></div></header>`;

export const ERROR_TEXT = {
  unknown_action: 'ระบบไม่รู้จักคำสั่งนี้',
  signed_out: 'เข้าสู่ระบบก่อนจึงทำรายการนี้ได้',
  not_found: 'ไม่พบรายการนี้ อาจถูกลบหรือลิงก์ไม่ถูกต้อง',
  unknown_email: 'ไม่พบอีเมลนี้ ลองเลือกบัญชีตัวอย่างด้านล่าง หรือสมัครใหม่',
  email_taken: 'อีเมลนี้มีบัญชีแล้ว ลองเข้าสู่ระบบแทน',
  showcase_full: 'โชว์ผลงานได้สูงสุด 12 ชิ้น ลบชิ้นเก่าก่อนเพิ่มใหม่',
  too_long: 'ข้อความยาวเกินไป ชื่อไม่เกิน 120 ตัวอักษร คำอธิบายไม่เกิน 1,000 ตัวอักษร',
  need_db_update: 'ฐานข้อมูลยังไม่อัปเดต บันทึกได้ทีละ 1 ทักษะ ทีมงานต้องรัน supabase db push ก่อนจึงจะบันทึกหลายทักษะได้',
  need_answer: 'ตอบโจทย์อย่างน้อย 1 ข้อก่อน จึงจะวิเคราะห์ผลได้',
  bad_image: 'ใช้รูป JPG, PNG หรือ WebP ขนาดไม่เกิน 15MB',
  linking_off: 'ยังเชื่อมบัญชีไม่ได้ ทีมงานต้องเปิด "Allow manual linking" ใน Supabase ก่อน',
  password_short: 'รหัสผ่านต้องยาวอย่างน้อย 8 ตัวอักษร',
  password_long: 'รหัสผ่านยาวเกินไป (ไม่เกิน 72 ตัวอักษร)',
  password_weak: 'รหัสผ่านต้องมีทั้งตัวอักษรภาษาอังกฤษและตัวเลข',
  password_mismatch: 'รหัสผ่านสองช่องไม่ตรงกัน',
  bad_name: 'ชื่อต้องมี 1–120 ตัวอักษร',
  bad_email: 'รูปแบบอีเมลไม่ถูกต้อง',
  bad_birthdate: 'กรอกวันเกิดให้ครบ',
  too_young: 'ผู้ใช้อายุต่ำกว่า 15 ปียังสมัครไม่ได้ตามกฎหมายคุ้มครองแรงงาน',
  wrong_role: 'บัญชีนี้ทำขั้นตอนนี้ไม่ได้',
  not_eligible: 'ผู้ใช้นี้ยังทำขั้นตอนนี้ไม่ได้ตามเงื่อนไขอายุ หรือรอผู้ปกครองยืนยัน',
  empty: 'กรอกข้อมูลก่อนส่ง',
  no_version: 'ส่งงานอย่างน้อย 1 ฉบับก่อนตรวจ',
  limit_reached: 'ใช้สิทธิ์ตรวจฟรีครบแล้วสำหรับเวิร์กช็อปนี้',
  already_graded: 'AI ตรวจฉบับนี้แล้ว ส่งฉบับแก้ก่อนจึงตรวจใหม่ได้',
  deadline_passed: 'รุ่นนี้ปิดรับงานแล้ว รอรุ่นถัดไป',
  employer_unverified: 'ต้องยืนยันตัวตนนายจ้างก่อน ทีมงานกำลังตรวจเอกสาร',
  blocked: 'มีการบล็อกระหว่างสองบัญชีนี้ จึงติดต่อกันไม่ได้',
  invalid_transition: 'ทำขั้นตอนนี้ตอนนี้ไม่ได้ สถานะงานเปลี่ยนไปแล้ว',
  stale: 'หน้าจอยังไม่อัปเดต ระบบจึงไม่ทำซ้ำ ดูสถานะล่าสุดแล้วลองอีกครั้ง',
  not_completed: 'รีวิวได้หลังทั้งสองฝ่ายยืนยันปิดงานแล้ว',
  already_reviewed: 'คุณรีวิวงานนี้ไปแล้ว',
  invalid_days: 'จำนวนวันต้องเป็นเลขจำนวนเต็ม 1–365',
  quota_full: 'ใช้สิทธิ์ประเมินฟรีของเดือนนี้ครบแล้ว',
  no_draft: 'ยังไม่ได้เริ่มแบบประเมิน',
  draft_not_finished: 'ตอบโจทย์ให้ครบก่อน',
  invalid_result: 'ผลการวิเคราะห์ไม่ถูกต้อง ลองวิเคราะห์ใหม่อีกครั้ง',
  bad_url: 'ลิงก์ต้องขึ้นต้นด้วย https:// หรือ http://',
  bad_range: 'ชั่วโมงเรียนต้องมากกว่า 0 และระดับเป้าหมายต้องสูงกว่าระดับเริ่มต้น',
  bad_rubric: 'เกณฑ์คะแนนต้องมีคำสำคัญทุกข้อ และรวมคะแนนได้ 100 พอดี',
  too_many: 'แนบงานได้สูงสุด 3 ชิ้น',
  invite_invalid: 'ลิงก์นี้หมดอายุหรือถูกใช้ไปแล้ว ขอให้ผู้ใช้ส่งลิงก์ใหม่',
  bad_id_number: 'เลขบัตรประชาชนไม่ถูกต้อง ตรวจสอบ 13 หลักอีกครั้ง',
  guardian_too_young: 'ผู้ปกครองต้องอายุ 20 ปีขึ้นไป',
  bad_relationship: 'เลือกความสัมพันธ์กับผู้ใช้',
  bad_email: 'อีเมลไม่ถูกต้อง ตัวอย่าง: name@gmail.com',
  consent_required: 'ติ๊กยินยอมตามข้อความก่อนยืนยัน',
  already_verified: 'ผู้ปกครองยืนยันบัญชีนี้แล้ว',
  not_needed: 'ผู้ใช้อายุ 20 ปีขึ้นไปไม่ต้องมีผู้ปกครองยืนยัน',
  not_adult: 'เมนูนายจ้าง (ทักแชทและจ้างงาน) ใช้ได้เมื่ออายุ 20 ปีขึ้นไป',
  need_text: 'โจทย์นี้ต้องมีคำอธิบายผลงาน',
  need_link: 'โจทย์นี้ต้องแนบลิงก์ผลงาน',
  need_files: 'โจทย์นี้ต้องแนบไฟล์ผลงาน',
  text_off: 'โจทย์นี้ไม่รับคำอธิบาย ส่งเป็นลิงก์หรือไฟล์แทน',
  link_off: 'โจทย์นี้ไม่รับลิงก์',
  files_off: 'โจทย์นี้ไม่รับไฟล์',
  file_kind: 'ชนิดไฟล์นี้ไม่ตรงกับที่เจ้าของโจทย์กำหนด',
  need_course: 'เลือกคอร์สที่เวิร์กช็อปนี้อยู่',
  bad_mode: 'เลือกรูปแบบการเรียน ออนไลน์หรือออนไซต์',
  need_location: 'คอร์สออนไซต์ต้องระบุสถานที่',
  age_unverified: 'ยืนยันอายุด้วยเลขบัตรประชาชน 13 หลักก่อน จึงรับงาน ทักแชท หรือจ้างงานได้',
  not_needed_age: 'บัญชีอายุต่ำกว่า 20 ปีใช้การยืนยันของผู้ปกครองแทน',
  id_used: 'เลขบัตรนี้ใช้ยืนยันบัญชีอื่นไปแล้ว ติดต่อทีมงานถ้าเป็นบัญชีของคุณ',
  bad_amount: 'ค่าจ้างต้องเป็นจำนวนเต็มบาท 0–1,000,000',
  cannot_pay: 'ชำระได้หลังผู้รับงานส่งงานแล้ว และยังไม่เคยชำระ',
  already_requested: 'ส่งคำขอนี้ไปแล้ว ทีมงานกำลังดำเนินการ',
  time_up: 'เวลาส่วนตัวของเวิร์กช็อปนี้หมดแล้ว ฉบับที่ส่งไว้ยังตรวจและขึ้นพอร์ตได้',
  too_many_files: 'แนบไฟล์ได้สูงสุด 5 ไฟล์ต่อฉบับ',
  file_too_big: 'ไฟล์ใหญ่เกิน 50MB',
  file_type: 'ชนิดไฟล์นี้แนบไม่ได้ ใช้รูป วิดีโอ PDF zip หรือไฟล์โค้ด',
  not_completed_ws: 'ต้องทำเวิร์กช็อปจบ (ตรวจด้วย AI ก่อนวันปิดรุ่น) ก่อนออกเกียรติบัตร',
  below_pass: 'ได้คะแนน 60 ขึ้นไปจึงออกเกียรติบัตรได้',
  cert_revoked: 'เกียรติบัตรของงานนี้ถูกเพิกถอนแล้ว ติดต่อทีมงาน',
  upload_failed: 'อัปโหลดไฟล์ไม่สำเร็จ ลองใหม่อีกครั้ง',
};

export const SUCCESS_TEXT = {
  submitVersion: 'บันทึกฉบับใหม่แล้ว',
  startWorkshop: 'เริ่มนับเวลาแล้ว สู้ ๆ!',
  chooseAvatar: 'บันทึกรูปโปรไฟล์แล้ว',
  issueCertificate: 'ออกเกียรติบัตรแล้ว',
  adminRevokeCertificate: 'เพิกถอนเกียรติบัตรแล้ว',
  requestGrade: 'AI ตรวจงานเสร็จแล้ว',
  hire: 'ส่งการยืนยันจ้างแล้ว รอผู้ใช้กดรับงาน',
  jobAction: 'อัปเดตสถานะงานแล้ว',
  review: 'บันทึกรีวิวแล้ว',
  disputeReview: 'ส่งเรื่องโต้แย้งแล้ว ทีมงานจะตรวจสอบ',
  report: 'ส่งรายงานถึงทีมงานแล้ว',
  block: 'บล็อกแล้ว',
  verifyAge: 'ยืนยันอายุแล้ว รับงานและใช้เมนูนายจ้างได้',
  payJob: 'ชำระค่าจ้างเข้าระบบแล้ว (จำลอง)',
  acceptPdpa: 'บันทึกความยินยอมแล้ว',
  requestData: 'ส่งคำขอถึงทีมงานแล้ว จะตอบกลับภายใน 30 วัน',
  updateName: 'บันทึกชื่อแล้ว',
  addShowcase: 'เพิ่มผลงานในพอร์ตแล้ว',
  removeShowcase: 'ลบผลงานออกจากพอร์ตแล้ว',
  setProfileImage: 'อัปเดตรูปโปรไฟล์แล้ว',
  setEmailNotify: 'บันทึกการแจ้งเตือนทาง Gmail แล้ว',
  adminCloseDataRequest: 'ปิดคำขอแล้ว',
  approveGuardian: 'ผู้ปกครองยืนยันแล้ว (จำลอง)',
  approveEmployer: 'เอกสารผ่านการตรวจแล้ว (จำลอง)',
  advanceDays: 'ข้ามเวลาแล้ว (โหมดสาธิต)',
  signup: 'สมัครสมาชิกแล้ว (จำลอง)',
};

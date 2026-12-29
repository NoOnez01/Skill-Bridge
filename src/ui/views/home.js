// Landing page for signed-out visitors.

import { html } from '../html.js';
import { fmtDate, arrow } from '../format.js';
import { FIELDS } from '../../data/skills/fields.js';
import { workshopCover } from '../workshop-cover.js';

import { courseArt } from '../course-art.js';
import { isImageUrl } from '../../domain/profile-images.js';

const openCohort = (w, now) => w.cohorts.find((c) => Date.parse(c.deadline) >= Date.parse(now)) ?? w.cohorts.at(-1);

function featured(course) {
  if (!course) return '';
  return html`<a class="featured-course" href="#/courses/${course.id}">
    ${isImageUrl(course.imageUrl) ? html`<img src="${course.imageUrl}" alt="">` : courseArt(course)}
    <div><span class="chip">คอร์สแนะนำ</span>
      <strong>${course.title}</strong>
      <span>${course.free ? 'เรียนฟรี' : 'มีค่าเรียน'} · ${course.hours} ชม. · ${course.mode === 'onsite' ? 'ออนไซต์' : 'ออนไลน์'}</span>
      <b class="go">ดูรายละเอียด ${arrow()}</b>
    </div>
  </a>`;
}

const STEPS = [
  ['ทำเวิร์กช็อป', 'เลือกโจทย์จริงจากคอร์สที่เรียน ทำพร้อมเพื่อนในรุ่น ส่งได้หลายฉบับก่อนเดดไลน์'],
  ['ให้ AI ช่วยตรวจ', 'ได้คะแนนตามเกณฑ์ที่เปิดให้ดูล่วงหน้า พร้อมเหตุผล ตรวจฟรี 3 ครั้ง'],
  ['เก็บเข้าพอร์ต', 'งานที่ทำจบขึ้นโปรไฟล์ นายจ้างเห็นฉบับแรกจนฉบับล่าสุด'],
  ['รับงานแรก', 'คุยและยืนยันจ้างในระบบ ทุกขั้นบันทึกไว้ รีวิวกันได้เมื่อปิดงาน'],
];
const FLOW = [['ยืนยันจ้าง', 'ผู้จ้าง'], ['รับงาน', 'ผู้รับงาน'], ['ส่งงานแล้ว', 'ผู้รับงาน'], ['ปิดงาน', 'ผู้จ้าง'], ['ยืนยันปิดงาน', 'ผู้รับงาน']];
const AGES = [
  ['ต่ำกว่า 15', 'ยังใช้งานไม่ได้', false],
  ['15–17', 'ทำเวิร์กช็อปและเก็บพอร์ตได้ ต้องมีผู้ปกครองยืนยัน', false],
  ['18–19', 'ใช้ได้ทุกฟีเจอร์ ผู้ปกครองยืนยันและได้รับแจ้งเมื่อรับงาน', true],
  ['20+', 'ใช้ได้ทุกฟีเจอร์', false],
];
const FAQ = [
  ['คะแนน "ประเมินโดย AI" ในต้นแบบนี้ใช้ AI จริงไหม', 'ยังไม่ใช่ ต้นแบบนี้จำลองการตรวจด้วยการนับประเด็นสำคัญตามเกณฑ์แต่ละข้อ เพื่อให้ลองดูว่าผู้ใช้และนายจ้างเชื่อถือคะแนนแบบนี้แค่ไหน'],
  ['เครดิตคิดอย่างไร', 'นับจากผู้รีวิวที่ไม่ซ้ำกัน ไม่ใช่จำนวนงาน รีวิวจากบัญชีที่ยืนยันตัวตนมีน้ำหนักมากกว่า และทุกคนเห็นวิธีคิดเดียวกัน ผู้ที่ยังไม่มีรีวิวจะติดป้าย "ผู้ใช้ใหม่" แทนเครดิตศูนย์'],
  ['อายุต่ำกว่า 18 ปีใช้ได้ไหม', 'อายุ 15–17 ปีทำเวิร์กช็อปและเก็บพอร์ตได้เมื่อผู้ปกครองยืนยัน แต่ยังรับงานและแชทกับนายจ้างไม่ได้'],
  ['ถ้าส่งงานแล้วนายจ้างเงียบหาย', 'ถ้านายจ้างไม่ปิดงานภายใน 14 วันหลังส่งงาน ระบบปิดให้อัตโนมัติเป็น "ส่งงานแล้ว นายจ้างไม่ยืนยัน" และนับเป็นข้อมูลลบต่อเครดิตนายจ้าง'],
  ['เก็บข้อมูลส่วนตัวอะไรบ้าง', 'เก็บแค่วันเกิดและผลการยืนยันตัวตน ไม่เก็บรูปบัตรและเลขบัตรประชาชนเต็ม แชทเข้ารหัสและระบบอ่านไม่ได้ (ในต้นแบบเป็นการจำลอง)'],
];

// Numbers shown on the landing page, all counted from the live data: every course, workshops whose current round is
// still open, and the career fields those courses cover.
export function landingStats(state, now = new Date().toISOString()) {
  const courses = state.courses ?? [];
  const openWorkshops = state.workshops.filter((w) => {
    const c = openCohort(w, now);
    return c && Date.parse(c.deadline) >= Date.parse(now);
  }).length;
  const fields = new Set(courses.map((c) => c.fieldId).filter(Boolean)).size || FIELDS.length;
  return { courses: courses.length, workshops: state.workshops.length, openWorkshops, fields };
}

export function renderHome(state, query = {}, now) {
  const pick = state.courses?.find((c) => c.free && state.workshops.some((w) => w.courseId === c.id)) ?? state.courses?.[0];
  const tracks = [...new Set(state.workshops.map((w) => w.track))];
  const picked = tracks.includes(query.track) ? query.track : '';
  const shown = state.workshops.filter((w) => w.cohorts.length && (!picked || w.track === picked));
  const st = landingStats(state, now);

  return String(html`
  <header class="hero home-hero">
    <div class="home-hero-grid">
      <div>
        <p class="eyebrow">สำหรับผู้เรียนอายุ 15 ปีขึ้นไป</p>
        <h1>ฝึกทักษะใหม่<br><span>สร้างพอร์ตจากงานจริง</span></h1>
        <p class="lede">เลือกคอร์ส ทำโจทย์เวิร์กช็อป แล้วเก็บผลงานไว้สมัครงาน</p>
        <form class="home-search" role="search" data-nav="courses">
          <input type="hidden" name="all" value="1">
          <input type="search" name="q" aria-label="ค้นหาคอร์ส" placeholder="เช่น กราฟิก">
          <button class="btn primary" type="submit">ค้นหา</button>
        </form>
        <div class="browse-links"><a href="#/courses?all=1">ดูทุกคอร์ส</a><a href="#/courses?all=1&amp;free=1">ดูเฉพาะคอร์สฟรี</a></div>
      </div>
      ${featured(pick)}
    </div>
    <dl class="hero-stats">
      <div><dt>คอร์สทั้งหมด</dt><dd>${st.courses}</dd></div>
      <div><dt>เวิร์กช็อปเปิดรับ</dt><dd>${st.openWorkshops}</dd></div>
      <div><dt>สายงาน</dt><dd>${st.fields}</dd></div>
      <div><dt>ตรวจฟรีต่องาน</dt><dd>3 <small>ครั้ง</small></dd></div>
    </dl>
  </header>

  ${shown.length ? html`<section class="band" id="courses">
    <div class="band-head row between wrap">
      <div><p class="eyebrow">เวิร์กช็อปแนะนำ</p><h2 class="section-title">เลือกโจทย์ที่อยากลอง</h2><a href="#/courses?all=1">ดูคอร์สทั้งหมด ↗</a></div>
      <div class="tabs" role="tablist">
        <button type="button" role="tab" data-go="#/home" data-scroll="courses" ${picked ? '' : html`aria-selected="true"`}>ทั้งหมด</button>
        ${tracks.map((t) => html`<button type="button" role="tab" data-go="#/home?track=${encodeURIComponent(t)}" data-scroll="courses" ${picked === t ? html`aria-selected="true"` : ''}>${t}</button>`)}
      </div>
    </div>
    <div class="course-grid">${shown.map((w) => {
      const c = openCohort(w, now);
      const open = Date.parse(c.deadline) >= Date.parse(now);
      return html`<a class="card course" href="#/workshops/${w.id}">
        ${workshopCover(w, open)}
        <h3>${w.title}</h3>
        <ul class="meta"><li>ส่งภายใน ${fmtDate(c.deadline)}</li><li>${open ? 'เปิดรับ' : 'ปิดรับแล้ว'}</li></ul>
        <div class="row between">${c.sponsorEmployerId ? html`<span class="chip sponsor">มีบริษัทสนับสนุน</span>` : html`<span class="muted small">ฟรี</span>`}
          <span class="go">${state.session ? 'ดูโจทย์' : 'เข้าสู่ระบบเพื่อดูโจทย์'} ${arrow()}</span></div>
      </a>`;
    })}</div>
  </section>` : ''}

  <section class="band">
    <div class="band-head center"><p class="eyebrow">ใช้งานอย่างไร</p><h2 class="section-title">จากโจทย์แรก ถึงงานแรก<br><span class="soft-ink">ใน 4 ขั้น</span></h2></div>
    <ol class="how-steps">${STEPS.map(([t, d], i) => html`<li><span class="n">${i + 1}</span><h3>${t}</h3><p>${d}</p></li>`)}</ol>
  </section>

  <section class="band dark-band">
    <div class="dark-grid">
      <div>
        <p class="eyebrow">ปลอดภัยทั้งสองฝ่าย</p>
        <h2 class="section-title">จ้างงานแบบยืนยันสองฝ่าย<br><span class="soft-dark">ติดตามสถานะได้ทุกขั้น</span></h2>
        <ul class="feature-list">
          <li><strong>บัญชีเดียว ทั้งเรียนและจ้าง</strong><span>ทุกคนสมัครเป็นผู้ใช้ อายุ 20 ปีขึ้นไปเห็นเมนูนายจ้าง ค้นหา ทักแชท และจ้างงานได้</span></li>
          <li><strong>ผู้ปกครองได้รับแจ้ง</strong><span>ทุกครั้งที่ผู้ใช้อายุต่ำกว่า 20 ปีกดรับงาน</span></li>
          <li><strong>ปิดงานอัตโนมัติใน 14 วัน</strong><span>ถ้านายจ้างเงียบหลังส่งงาน ระบบปิดให้และนับเป็นข้อมูลลบต่อเครดิตนายจ้าง</span></li>
          <li><strong>รายงานและบล็อก</strong><span>เลือกแนบเฉพาะข้อความที่ต้องการ ระบบอ่านแชทเองไม่ได้</span></li>
        </ul>
      </div>
      <div class="flow-card">
        <p class="eyebrow">ขั้นตอนการจ้าง</p>
        <ol class="flow">${FLOW.map(([t, who], i) => html`<li><span class="dot">${i + 1}</span><span>${t}</span><span class="who">${who}</span></li>`)}</ol>
      </div>
    </div>
  </section>

  <section class="band lime-band">
    <div class="lime-grid">
      <div>
        <p class="eyebrow">อยากจ้างคน? (อายุ 20 ปีขึ้นไป)</p>
        <h2 class="section-title">หาคนจากผลงานจริง ไม่ใช่แค่เรซูเม่</h2>
        <p>ค้นด้วยคำหรืออธิบายงานที่อยากได้ ระบบหาจากความหมายของผลงาน ดูเครดิตที่โปร่งใส และเกียรติบัตรที่ตรวจสอบได้</p>
        <a class="btn primary" href="#/signup">สมัครแล้วค้นหาคนเก่ง ${arrow()}</a>
      </div>
      <div class="lime-stats">
        <div><span class="big">${st.courses}</span><span>คอร์สให้เรียน</span></div>
        <div><span class="big">${st.fields}</span><span>สายงาน</span></div>
      </div>
    </div>
  </section>

  <section class="band">
    <div class="band-head center"><p class="eyebrow">กติกาตามช่วงอายุ</p><h2 class="section-title">ใช้ได้ตามวัย<br><span class="soft-ink">กติกาเดียวกันสำหรับทุกคน</span></h2></div>
    <div class="age-tiles">${AGES.map(([age, d, hi]) => html`<div class="age-tile ${hi ? 'hi' : ''}"><span class="age">${age}</span><p>${d}</p></div>`)}</div>
  </section>

  <section class="band">
    <div class="band-head center"><p class="eyebrow">คำถามที่พบบ่อย</p><h2 class="section-title">เรื่องที่ควรรู้ก่อนเริ่ม</h2></div>
    <div class="faq">${FAQ.map(([q, a], i) => html`<details ${i === 0 ? 'open' : ''}><summary>${q}</summary><p>${a}</p></details>`)}</div>
  </section>

  <section class="cta-sky">
    <h2>เส้นทางงานแรกของคุณ<br><span class="soft">เริ่มที่นี่</span></h2>
    <div class="hero-cta">
      <a class="btn primary" href="#/courses?all=1">เลือกคอร์ส ${arrow()}</a>
      <a class="btn dark" href="#/login">เข้าสู่ระบบ</a>
    </div>
  </section>`);
}

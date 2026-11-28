// Landing page for signed-out visitors.

import { html } from '../html.js';
import { fmtDate, avatar, aiLabel, arrow } from '../format.js';
import { creditOf } from '../../selectors.js';
import { bestGrade } from '../../domain/workshop.js';

const openCohort = (w, now) => w.cohorts.find((c) => Date.parse(c.deadline) >= Date.parse(now)) ?? w.cohorts.at(-1);

function heroVisual(state) {
  const sub = state.submissions.find((s) => s.id === 's1');
  const user = state.people.u1;
  const ws = state.workshops.find((w) => w.id === sub?.workshopId);
  const credit = creditOf(state, 'u1');
  return html`<div class="hero-visual" aria-hidden="true">
    <div class="float-card fc-port">
      <div class="row">${avatar(user)}<span><strong>${user.name}</strong><span class="muted small">พอร์ตผลงาน</span></span></div>
      <span class="ws-track">${ws?.track}</span>
      <p class="fc-title">${ws?.title}</p>
      <div class="row">${sub ? html`<span class="score"><strong>${bestGrade(sub)}</strong><small>/100</small></span>` : ''}${aiLabel()}</div>
    </div>
    <div class="float-card fc-job">
      <p class="eyebrow">การจ้างงาน</p>
      <p class="fc-title">ออกแบบเมนูร้านกาแฟสาขาใหม่</p>
      <ol class="mini-steps"><li class="done"></li><li class="done"></li><li class="done"></li><li class="done"></li><li></li></ol>
      <span class="muted small">รอผู้ใช้ยืนยันปิดงาน</span>
    </div>
    <div class="float-card fc-credit">
      <p class="eyebrow">เครดิต</p>
      <span class="big">${credit.score ?? '–'}</span>
      <span class="small">คิดจากผู้รีวิว ${credit.uniqueReviewers} รายที่ไม่ซ้ำกัน</span>
    </div>
    <span class="fc-note">ตัวอย่างจากข้อมูลจำลอง</span>
  </div>`;
}

const STEPS = [
  ['ทำเวิร์กช็อป', 'เลือกโจทย์จริงจากคอร์สที่เรียน ทำพร้อมเพื่อนในรุ่น ส่งได้หลายฉบับก่อนเดดไลน์'],
  ['ให้ AI ช่วยตรวจ', 'ได้คะแนนตามเกณฑ์ที่เปิดให้ดูล่วงหน้า พร้อมเหตุผล ตรวจฟรี 3 ครั้ง'],
  ['เก็บเข้าพอร์ต', 'งานที่ทำจบขึ้นโปรไฟล์ นายจ้างเห็นฉบับแรกจนฉบับล่าสุด'],
  ['รับงานแรก', 'คุยและยืนยันจ้างในระบบ ทุกขั้นบันทึกไว้ รีวิวกันได้เมื่อปิดงาน'],
];
const FLOW = [['ยืนยันจ้าง', 'นายจ้าง'], ['รับงาน', 'ผู้ใช้'], ['ส่งงานแล้ว', 'ผู้ใช้'], ['ปิดงาน', 'นายจ้าง'], ['ยืนยันปิดงาน', 'ผู้ใช้']];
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

export function renderHome(state, query = {}, now) {
  const users = Object.values(state.people).filter((p) => p.kind === 'user');
  const employers = Object.values(state.people).filter((p) => p.kind === 'employer' && p.verification !== 'pending');
  const tracks = [...new Set(state.workshops.map((w) => w.track))];
  const picked = tracks.includes(query.track) ? query.track : '';
  const shown = state.workshops.filter((w) => !picked || w.track === picked);
  const sponsored = state.workshops.filter((w) => w.cohorts.some((c) => c.sponsorEmployerId)).length;

  return String(html`
  <header class="hero home-hero">
    <div class="home-hero-grid">
      <div>
        <p class="eyebrow">แพลตฟอร์มฝึกงานจากงานจริง สำหรับอายุ 15 ปีขึ้นไป</p>
        <h1>พิสูจน์ฝีมือด้วยผลงานจริง แล้วได้งานแรกของคุณ</h1>
        <ul class="hero-ticks">
          <li>ทำโจทย์จากธุรกิจจริง ส่งได้หลายฉบับ ร่างแรกเก็บไว้เสมอ</li>
          <li>ให้ AI ช่วยตรวจตามเกณฑ์ที่เปิดเผยทุกข้อ ตรวจฟรี 3 ครั้งต่องาน</li>
          <li>จ้างงานแบบยืนยันสองฝ่าย มีผู้ปกครองดูแลสำหรับอายุต่ำกว่า 20 ปี</li>
        </ul>
        <div class="hero-cta">
          <a class="btn primary" href="#/signup">เริ่มเวิร์กช็อปฟรี ${arrow()}</a>
          <a class="btn ghost" href="#/signup?kind=employer">ฉันเป็นนายจ้าง</a>
        </div>
      </div>
      ${heroVisual(state)}
    </div>
    <dl class="hero-stats">
      <div><dt>เวิร์กช็อปเปิดรับ</dt><dd>${state.workshops.length}</dd></div>
      <div><dt>สายงาน</dt><dd>${tracks.length}</dd></div>
      <div><dt>ตรวจด้วย AI ฟรี</dt><dd>3 <small>ครั้ง/งาน</small></dd></div>
      <div><dt>ปิดงานอัตโนมัติใน</dt><dd>14 <small>วัน</small></dd></div>
    </dl>
  </header>

  <section class="band">
    <div class="band-head center"><p class="eyebrow">ใช้งานอย่างไร</p><h2 class="section-title">จากโจทย์แรก ถึงงานแรก<br><span class="soft-ink">ใน 4 ขั้น</span></h2></div>
    <ol class="how-steps">${STEPS.map(([t, d], i) => html`<li><span class="n">${i + 1}</span><h3>${t}</h3><p>${d}</p></li>`)}</ol>
  </section>

  <section class="band dark-band">
    <div class="dark-grid">
      <div>
        <p class="eyebrow">ปลอดภัยทั้งสองฝ่าย</p>
        <h2 class="section-title">จ้างงานแบบยืนยันสองฝ่าย<br><span class="soft-dark">ไม่มีใครถูกเท</span></h2>
        <ul class="feature-list">
          <li><strong>นายจ้างต้องยืนยันตัวตน</strong><span>นิติบุคคลหรือบุคคลธรรมดา มีป้ายบอกประเภท ทีมงานตรวจเอกสารก่อนทักแชทหรือจ้างได้</span></li>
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
        <p class="eyebrow">สำหรับนายจ้าง</p>
        <h2 class="section-title">หาคนจากผลงานจริง ไม่ใช่แค่เรซูเม่</h2>
        <p>ค้นหาตามสายงานและคะแนนขั้นต่ำ ดูเครดิตที่โปร่งใส และสนับสนุนรุ่นเวิร์กช็อปเพื่อให้ได้พิจารณาผู้ทำจบก่อน</p>
        <a class="btn ink" href="#/signup?kind=employer">ค้นหาคนเก่ง ${arrow()}</a>
      </div>
      <div class="lime-stats">
        <div><span class="big">${users.length}</span><span>คนที่ค้นหาได้ตอนนี้</span></div>
        <div><span class="big">${sponsored}</span><span>รุ่นที่มีบริษัทสนับสนุน</span></div>
        <div class="span2"><span class="small muted">บริษัทในต้นแบบ (สมมติ)</span>
          <div class="row wrap">${employers.map((e) => html`<span class="logo-chip">${avatar(e)}${e.name}</span>`)}</div></div>
      </div>
    </div>
  </section>

  <section class="band">
    <div class="band-head center"><p class="eyebrow">กติกาตามช่วงอายุ</p><h2 class="section-title">ใช้ได้ตามวัย<br><span class="soft-ink">กติกาเดียวกันสำหรับทุกคน</span></h2></div>
    <div class="age-tiles">${AGES.map(([age, d, hi]) => html`<div class="age-tile ${hi ? 'hi' : ''}"><span class="age">${age}</span><p>${d}</p></div>`)}</div>
  </section>

  <section class="band">
    <div class="band-head center"><p class="eyebrow">คำถามที่พบบ่อย</p><h2 class="section-title">มีคำถาม? เรามีคำตอบ</h2></div>
    <div class="faq">${FAQ.map(([q, a], i) => html`<details ${i === 0 ? 'open' : ''}><summary>${q}</summary><p>${a}</p></details>`)}</div>
  </section>

  <section class="band">
    <div class="band-head"><p class="eyebrow">เลือกสายที่ใช่</p><h2 class="section-title">เริ่มจากสายที่คุณสนใจ<br><span class="soft-ink">แล้วต่อยอดเป็นพอร์ต</span></h2></div>
    <div class="track-tiles">${tracks.map((t, i) => {
      const ws = state.workshops.filter((w) => w.track === t);
      const subs = state.submissions.filter((s) => ws.some((w) => w.id === s.workshopId)).length;
      return html`<button type="button" class="track-tile t-${(i % 3) + 1}" data-go="#/home?track=${encodeURIComponent(t)}" data-scroll="courses">
        <p class="eyebrow">สายงาน</p><strong>${t}</strong>
        <span class="small">${ws.length} เวิร์กช็อป · ${subs} ผลงานส่งแล้ว</span>
        ${ws.some((w) => w.cohorts.some((c) => c.sponsorEmployerId)) ? html`<span class="chip sponsor">มีบริษัทสนับสนุน</span>` : ''}
      </button>`;
    })}</div>
  </section>

  <section class="band" id="courses">
    <div class="band-head row between wrap">
      <div><p class="eyebrow">เวิร์กช็อปแนะนำ</p><h2 class="section-title">โจทย์ที่เปิดรับตอนนี้</h2></div>
      <div class="tabs" role="tablist">
        <button type="button" role="tab" data-go="#/home" data-scroll="courses" ${picked ? '' : html`aria-selected="true"`}>ทั้งหมด</button>
        ${tracks.map((t) => html`<button type="button" role="tab" data-go="#/home?track=${encodeURIComponent(t)}" data-scroll="courses" ${picked === t ? html`aria-selected="true"` : ''}>${t}</button>`)}
      </div>
    </div>
    <div class="course-grid">${shown.map((w) => {
      const c = openCohort(w, now);
      const open = Date.parse(c.deadline) >= Date.parse(now);
      const peers = new Set(state.submissions.filter((s) => s.cohortId === c.id).map((s) => s.userId)).size;
      return html`<a class="card course" href="#/workshops/${w.id}">
        <div class="course-cover cover-${w.cover ?? 1}"><span class="ws-track">${w.track}</span><span class="live ${open ? '' : 'closed'}">${open ? 'เปิดรับ' : 'ปิดแล้ว'}</span></div>
        <h3>${w.title}</h3>
        <ul class="meta"><li>ส่งภายใน ${fmtDate(c.deadline)}</li><li>ทำพร้อมเพื่อนในรุ่น ${peers} คน</li></ul>
        <div class="row between">${c.sponsorEmployerId ? html`<span class="chip sponsor">มีบริษัทสนับสนุน</span>` : html`<span class="muted small">ฟรี</span>`}
          <span class="go">ดูโจทย์ ${arrow()}</span></div>
      </a>`;
    })}</div>
  </section>

  <section class="cta-sky">
    <h2>เส้นทางงานแรกของคุณ<br><span class="soft">เริ่มที่นี่</span></h2>
    <div class="hero-cta">
      <a class="btn primary" href="#/signup">เริ่มเวิร์กช็อปฟรี ${arrow()}</a>
      <a class="btn dark" href="#/login">เข้าสู่ระบบ</a>
    </div>
  </section>`);
}

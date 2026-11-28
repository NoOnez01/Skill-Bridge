// Main page: the journey from course to hire, open workshops, recent portfolio work, and why it can be trusted.

import { html } from '../html.js';
import { fmtDate, scoreStamp, avatar, trackClass } from '../format.js';
import { searchTalent } from '../../domain/search.js';

const JOURNEY = [
  ['เรียนคอร์ส', 'เลือกคอร์สในสายงานที่สนใจ'],
  ['ทำ workshop', 'โจทย์จริงจากหัวข้อที่เรียน ทำพร้อมเพื่อนในรุ่น'],
  ['AI ตรวจตามเกณฑ์', 'เห็นเกณฑ์ก่อนส่ง ได้คะแนนพร้อมเหตุผล'],
  ['ผลงานขึ้นพอร์ต', 'เก็บทุกฉบับเป็นหลักฐานว่าทำเอง'],
  ['นายจ้างทักและจ้าง', 'คุย ยืนยันจ้าง และรีวิวกันในระบบ'],
];

const openCohort = (w, now) => w.cohorts.find((c) => Date.parse(c.deadline) >= Date.parse(now)) ?? w.cohorts.at(-1);

export function renderHome(state, now = new Date().toISOString()) {
  // Preview ranks by score only, whoever is viewing.
  const talent = searchTalent({ ...state, role: 'user' }, {}, now).filter((r) => r.bestScore !== null).slice(0, 3);

  return String(html`
    <section class="hero">
      <h1 class="hero-title">ผลงานจาก workshop<br>คือใบสมัครงานของคุณ</h1>
      <p class="hero-lede">ทำโจทย์จริงจากคอร์สที่เรียน ให้ AI ตรวจตามเกณฑ์ที่เปิดเผย แล้วให้นายจ้างในเชียงใหม่เห็นผลงาน ทักแชท และจ้างงานได้ในที่เดียว</p>
      <div class="row cta">
        <button class="btn big" type="button" data-local="goAs" data-role="user" data-href="#/workshops">เริ่มทำ workshop</button>
        <button class="btn big secondary" type="button" data-local="goAs" data-role="employer" data-href="#/search">ฉันเป็นนายจ้าง ค้นหาผู้สมัคร</button>
      </div>
      <ol class="journey" aria-label="เส้นทางจากเรียนสู่การได้งาน">
        ${JOURNEY.map(([title, desc], i) => html`<li style="--i:${i}"><strong>${title}</strong><span>${desc}</span></li>`)}
      </ol>
    </section>

    <section class="home-section">
      <div class="section-head"><h2>Workshop ที่เปิดรับ</h2><a href="#/workshops">ดูทั้งหมด</a></div>
      <ul class="tiles">
        ${state.workshops.map((w) => {
          const c = openCohort(w, now);
          const peers = new Set(state.submissions.filter((s) => s.cohortId === c.id).map((s) => s.userId)).size;
          return html`<li class="tile ${trackClass(state, w.track)}">
            <span class="chip">${w.track}</span>
            <a class="title" href="#/workshops/${w.id}">${w.title}</a>
            <span class="muted">ส่งภายใน ${fmtDate(c.deadline)}</span>
            <span class="row">
              <span class="muted">ทำอยู่ ${peers} คน</span>
              ${c.sponsorEmployerId ? html`<span class="badge priority">มีบริษัทสนับสนุน</span>` : ''}
            </span>
          </li>`;
        })}
      </ul>
    </section>

    <section class="home-section">
      <div class="section-head"><h2>ผลงานในพอร์ต</h2><button class="linklike" type="button" data-local="goAs" data-role="employer" data-href="#/search">ค้นหาเพิ่ม</button></div>
      <ul class="people">
        ${talent.map((r) => html`<li>
          ${avatar(state.people[r.userId], 'lg')}
          <div>
            <a class="title" href="#/profile/${r.userId}">${r.name}</a>
            <span class="row">${r.tracks.map((t) => html`<span class="chip ${trackClass(state, t)}">${t}</span>`)}
              ${r.isNew ? html`<span class="badge new">ผู้ใช้ใหม่</span>` : html`<span class="badge">เครดิต ${r.credit}</span>`}</span>
          </div>
          ${scoreStamp(r.bestScore)}
        </li>`)}
      </ul>
    </section>

    <section class="home-section trust">
      <h2>ทำไมจ้างผ่าน SkillBridge ได้อย่างมั่นใจ</h2>
      <dl>
        <div><dt>เครดิตที่ปั่นไม่ได้</dt>
          <dd>เครดิตนับจากนายจ้างที่ไม่ซ้ำกัน ไม่ใช่จำนวนงาน และเปิดให้ทุกคนเห็นวิธีคิด ผู้ใช้ที่ยังไม่มีรีวิวจะติดป้าย "ผู้ใช้ใหม่" พร้อมคะแนน workshop แทนเครดิตศูนย์</dd></div>
        <div><dt>นายจ้างยืนยันตัวตนทุกราย</dt>
          <dd>มีป้ายบอกว่าเป็นนิติบุคคลหรือบุคคลธรรมดา ทีมงานตรวจเอกสารก่อนจึงทักแชทหรือจ้างได้</dd></div>
        <div><dt>ยืนยันการจ้างทั้งสองฝ่าย</dt>
          <dd>ถ้านายจ้างไม่ปิดงานภายใน 14 วันหลังผู้ใช้ส่งงาน ระบบปิดให้อัตโนมัติและนับเป็นข้อมูลลบต่อเครดิตนายจ้าง</dd></div>
        <div><dt>ปลอดภัยสำหรับนักศึกษา</dt>
          <dd>ยืนยันอายุด้วยบัตรประชาชนโดยไม่เก็บรูปบัตร ผู้ใช้อายุต่ำกว่า 20 ปีต้องมีผู้ปกครองยืนยัน และผู้ปกครองได้รับแจ้งทุกครั้งที่รับงาน</dd></div>
      </dl>
    </section>
  `);
}

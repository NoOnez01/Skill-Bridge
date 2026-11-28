// Employer-side search for people by completed workshop work.

import { html } from '../html.js';
import { scoreStamp, avatar, trackClass } from '../format.js';
import { searchTalent } from '../../domain/search.js';

export function renderSearch(state, params = {}, now = new Date().toISOString()) {
  const query = params.q ?? '';
  const track = params.track ?? '';
  const min = params.min ?? '';
  const results = searchTalent(state, { query, track, minScore: min }, now);
  const tracks = [...new Set(state.workshops.map((w) => w.track))];

  return String(html`
    <h1>ค้นหาผู้สมัคร</h1>
    <p class="lede">ดูผลงานจริงจาก workshop ที่ทำจบแล้ว คะแนนประเมินโดย AI ตามเกณฑ์ที่เปิดเผย</p>
    <form data-nav="search" class="panel stack" role="search">
      <div>
        <label class="field-label" for="q">ชื่อหรือหัวข้อผลงาน</label>
        <input id="q" type="search" name="q" value="${query}" placeholder="เช่น โลโก้ เว็บ คอนเทนต์">
      </div>
      <div class="row">
        <label style="flex:1 1 160px"><span class="field-label">สายงาน</span>
          <select class="field" name="track">
            <option value="">ทุกสายงาน</option>
            ${tracks.map((t) => html`<option value="${t}" ${t === track ? 'selected' : ''}>${t}</option>`)}
          </select></label>
        <label style="flex:1 1 120px"><span class="field-label">คะแนนขั้นต่ำ</span>
          <input type="number" name="min" min="0" max="100" value="${min}" placeholder="0"></label>
      </div>
      <div class="row"><button class="btn" type="submit">ค้นหา</button></div>
    </form>

    <h2>${results.length ? `พบ ${results.length} คน` : 'ไม่พบผู้สมัคร'}</h2>
    ${results.length === 0 ? html`<p class="muted">ไม่มีผลงานที่ตรงกับ "${query}" ลองลดคะแนนขั้นต่ำหรือเลือกทุกสายงาน</p>` : ''}
    <ul class="entry-list">
      ${results.map((r) => html`<li class="with-avatar">
        ${avatar(state.people[r.userId], 'lg')}<div>
        <a class="title" href="#/profile/${r.userId}">${r.name}</a>
        <span class="row">
          ${r.sponsorPriority ? html`<span class="badge priority">ทำจบรุ่นที่บริษัทคุณสนับสนุน</span>` : ''}
          ${r.isNew ? html`<span class="badge new">ผู้ใช้ใหม่</span>` : html`<span class="badge">เครดิต ${r.credit}</span>`}
          ${r.tracks.map((t) => html`<span class="chip ${trackClass(state, t)}">${t}</span>`)}
        </span>
        ${r.bestScore !== null ? scoreStamp(r.bestScore) : html`<span class="muted">ยังไม่มีผลงานที่ทำจบ</span>`}
      </div></li>`)}
    </ul>
  `);
}

export const routes = {
  search: (state, _path, query, now) => renderSearch(state, query, now),
};

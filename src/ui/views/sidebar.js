// Left navigation after sign-in (a drawer on small screens). Replaces the floating account menu.

import { html } from '../html.js';
import { avatar } from '../format.js';
import { me, unreadCount } from '../../selectors.js';

const KIND_TH = { user: 'ผู้ใช้', employer: 'นายจ้าง', admin: 'ผู้ดูแลระบบ' };

export function renderSidebar(state, current) {
  const p = me(state);
  if (!p) return '';
  const unread = unreadCount(state, p.id);
  const link = (route, href, label, extra = '') =>
    html`<a class="side-link" href="${href}" ${current === route ? html`aria-current="page"` : ''}>${label}${extra}</a>`;
  const links = p.kind === 'admin'
    ? [link('admin', '#/admin', 'ผู้ดูแลระบบ'), link('workshops', '#/workshops', 'เวิร์กช็อป'), link('notifications', '#/notifications', 'การแจ้งเตือน')]
    : [
      link('dashboard', '#/dashboard', 'หน้าหลัก'),
      p.kind === 'employer' ? link('search', '#/search', 'ค้นหาคนเก่ง') : '',
      link('skills', '#/skills', 'ทักษะของฉัน'),
      link('assessment', '#/assessment', 'ประเมินทักษะ'),
      link('workshops', '#/workshops', 'เวิร์กช็อป'),
      link('profile', `#/profile/${p.id}`, p.kind === 'user' ? 'พอร์ตของฉัน' : 'โปรไฟล์บริษัท'),
      link('chats', '#/chats', 'แชทและงาน'),
      link('notifications', '#/notifications', 'การแจ้งเตือน', unread ? html` <span class="count">${unread}</span>` : ''),
      p.admin ? link('admin', '#/admin', 'ผู้ดูแลระบบ') : '',
    ];
  return String(html`
    <a class="brand side-brand" href="#/dashboard"><span class="mark" aria-hidden="true"></span>SkillBridge</a>
    <div class="side-me">${avatar(p, 'md')}<span><strong>${p.name}</strong><span class="small">${KIND_TH[p.kind] ?? ''}</span></span></div>
    <nav class="side-nav" aria-label="เมนูหลัก">${links}</nav>
    <div class="side-foot">
      <label class="menu-label" for="switch">สลับบัญชีตัวอย่าง</label>
      <select id="switch">${Object.values(state.people).map((x) => html`<option value="${x.id}" ${x.id === p.id ? 'selected' : ''}>${x.name}</option>`)}</select>
      <button class="side-link danger" type="button" data-action="logout">ออกจากระบบ</button>
    </div>`);
}

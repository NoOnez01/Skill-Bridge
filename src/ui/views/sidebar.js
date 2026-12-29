// Left navigation after sign-in (a drawer on small screens). Replaces the floating account menu.

import { html } from '../html.js';
import { avatarOf } from '../avatar-svg.js';
import { me, unreadCount, canEmploy } from '../../selectors.js';

const KIND_TH = { user: 'ผู้ใช้', employer: 'นายจ้าง', admin: 'ผู้ดูแลระบบ' };

export function renderSidebar(state, current, now = new Date().toISOString(), query = {}) {
  const p = me(state);
  if (!p) return '';
  const unread = unreadCount(state, p.id);
  const link = (route, href, label, extra = '') =>
    html`<a class="side-link" href="${href}" ${current === route && !(route === 'chats' && query.as === 'employer') ? html`aria-current="page"` : ''}>${label}${extra}</a>`;
  const links = p.kind === 'admin'
    ? [link('admin', '#/admin', 'ผู้ดูแลระบบ'), link('workshops', '#/workshops', 'เวิร์กช็อป'), link('notifications', '#/notifications', 'การแจ้งเตือน')]
    : [
      link('dashboard', '#/dashboard', 'หน้าหลัก'),
      link(current === 'assessment' ? 'assessment' : 'skills', '#/skills', 'ทักษะของฉัน'),
      html`<a class="side-link" href="#/courses" ${current === 'courses' || current === 'workshops' ? html`aria-current="page"` : ''}>คอร์สและเวิร์กช็อป</a>`,
      link('profile', `#/profile/${p.id}`, p.kind === 'user' ? 'พอร์ตของฉัน' : 'โปรไฟล์บริษัท'),
      link('chats', '#/chats', 'แชทและงาน'),
      link('notifications', '#/notifications', 'การแจ้งเตือน', unread ? html` <span class="count">${unread}</span>` : ''),
      p.admin ? link('admin', '#/admin', 'ผู้ดูแลระบบ') : '',
    ];
  // Employer menu: users aged 20+ (and legacy employer accounts) can search, chat and hire.
  const employerLinks = p.kind !== 'admin' && canEmploy(state, p.id, now)
    ? html`<p class="side-group">นายจ้าง</p>${link('search', '#/search', 'ค้นหาคนเก่ง')}<a class="side-link" href="#/chats?as=employer" ${current === 'chats' && query.as === 'employer' ? html`aria-current="page"` : ''}>งานที่ฉันจ้าง</a>`
    : '';
  return String(html`
    <a class="brand side-brand" aria-label="SkillBridge หน้าหลัก" href="#/dashboard"><span class="brand-symbol" aria-hidden="true"></span><span class="brand-wordmark" aria-hidden="true"></span></a>
    <div class="side-me">${avatarOf(state, p, 'md')}<span><strong>${p.name}</strong><span class="small">${KIND_TH[p.kind] ?? ''}</span></span></div>
    <nav class="side-nav" aria-label="เมนูหลัก">${links}${employerLinks}</nav>
    <div class="side-foot">
      ${link('profile-settings', '#/profile-settings', 'ตั้งค่าโปรไฟล์')}
      ${link('settings', '#/settings', 'ตั้งค่าบัญชี')}
      <button class="side-link danger" type="button" data-action="logout">ออกจากระบบ</button>
    </div>`);
}

// Read-only helpers shared by the store and the views. No mutation, no DOM.

import { eligibility, localDate } from './domain/age.js';
import { computeCredit } from './domain/credit.js';

export const personOf = (state, id) => (typeof id === 'string' && Object.hasOwn(state.people, id) ? state.people[id] : null);
export const me = (state) => personOf(state, state.session);

export const eligibilityOf = (state, userId, now) => eligibility(state.people[userId], localDate(now));

export const isVerified = (state, id, now) => {
  const p = personOf(state, id);
  if (!p) return false;
  return p.kind === 'user' ? eligibilityOf(state, id, now).canUse : p.verification !== 'pending';
};

// Hiring side: users aged 20+ (eligibility tier "adult"); legacy employer accounts once their documents passed.
export function canEmploy(state, id, now) {
  const p = personOf(state, id);
  if (!p) return false;
  if (p.kind === 'employer') return p.verification !== 'pending';
  const e = eligibilityOf(state, id, now);
  return p.kind === 'user' && e.tier === 'adult' && !e.needsAgeCheck;
}

export const isBlocked = (state, a, b) => state.blocks.some(([x, y]) => (x === a && y === b) || (x === b && y === a));
export const iBlocked = (state, a, b) => state.blocks.some(([x, y]) => x === a && y === b);

// Talent search is only for verified accounts (spec §5 safety). Returns why when it is locked.
export function canSearch(state, id, now) {
  const p = personOf(state, id);
  if (!p) return { ok: false, reason: 'เข้าสู่ระบบก่อนเพื่อค้นหาคนเก่ง' };
  if (p.kind === 'user' && canEmploy(state, id, now)) return { ok: true };
  if (p.kind === 'employer') {
    return p.verification === 'pending'
      ? { ok: false, reason: 'ทีมงานกำลังตรวจเอกสารยืนยันตัวตนของคุณ เมื่อผ่านแล้วจึงค้นหาและทักแชทได้' }
      : { ok: true };
  }
  const e = eligibilityOf(state, id, now);
  if (e.tier === 'blocked') return { ok: false, reason: 'ผู้ใช้อายุต่ำกว่า 15 ปียังใช้งานไม่ได้' };
  if (!e.canUse) return { ok: false, reason: 'รอผู้ปกครองยืนยันผ่านลิงก์บนมือถือ เมื่อยืนยันแล้วจึงค้นหาได้' };
  return { ok: true };
}

export const creditOf = (state, id) => computeCredit(id, state);

export const myNotifications = (state, id) =>
  state.notifications.filter((n) => n.to === id || n.to === `guardian:${id}`);
export const unreadCount = (state, id) => state.notifications.filter((n) => n.to === id && !n.read).length;

export const chatsOf = (state, id) => state.chats.filter((c) => c.employerId === id || c.userId === id);
export const otherPartyId = (chat, id) => (chat.employerId === id ? chat.userId : chat.employerId);
export const jobsBetween = (state, employerId, userId) =>
  state.jobs.filter((j) => j.employerId === employerId && j.userId === userId);

// Behavioural gamification and nudges (pure). Everything is derived from activity already stored (versions,
// grades, assessments, discovery, starts, certificates), so nothing extra is saved.

import { localDate } from './age.js';
import { isComplete, bestGrade } from './workshop.js';
import { timerState } from './timer.js';

const DAY = 86_400_000;
export const XP = { version: 20, grade: 10, complete: 100, certificate: 50, assessment: 40, discovery: 30, start: 5 };
export const LEVEL_STEP = 200;

const mySubs = (state, uid) => (state.submissions ?? []).filter((s) => s.userId === uid);
const workshopOf = (state, s) => state.workshops.find((w) => w.id === s.workshopId);
const cohortOf = (state, s) => workshopOf(state, s)?.cohorts.find((c) => c.id === s.cohortId);
const completed = (state, uid) => mySubs(state, uid).filter((s) => { const c = cohortOf(state, s); return c && isComplete(s, c); });

// Every dated thing the user did, oldest first.
export function activity(state, uid) {
  const events = [];
  for (const s of mySubs(state, uid)) {
    for (const v of s.versions) events.push({ kind: 'version', at: v.at });
    for (const g of s.grades) events.push({ kind: 'grade', at: g.at });
  }
  for (const a of state.assessments ?? []) if (a.userId === uid) events.push({ kind: 'assessment', at: a.at });
  for (const d of state.discoveries ?? []) if (d.userId === uid) events.push({ kind: 'discovery', at: d.at });
  for (const st of state.starts ?? []) if (st.userId === uid) events.push({ kind: 'start', at: st.at });
  for (const c of state.certificates ?? []) if (c.userId === uid && !c.revoked) events.push({ kind: 'certificate', at: c.issuedAt });
  return events.filter((e) => e.at && !Number.isNaN(Date.parse(e.at))).sort((a, b) => Date.parse(a.at) - Date.parse(b.at));
}

export function xpOf(state, uid) {
  const fromEvents = activity(state, uid).reduce((sum, e) => sum + (XP[e.kind] ?? 0), 0);
  return fromEvents + completed(state, uid).length * XP.complete;
}

export const levelOf = (xp) => ({ level: Math.floor(xp / LEVEL_STEP) + 1, into: xp % LEVEL_STEP, need: LEVEL_STEP });

// Consecutive Bangkok calendar days with activity, ending today (or yesterday: the streak is still alive today).
export function streakOf(state, uid, now) {
  const days = new Set(activity(state, uid).map((e) => localDate(e.at)));
  let day = localDate(now);
  if (!days.has(day)) day = localDate(new Date(Date.parse(now) - DAY).toISOString());
  let n = 0;
  while (days.has(day)) {
    n++;
    day = localDate(new Date(Date.parse(`${day}T12:00:00+07:00`) - DAY).toISOString());
  }
  return { days: n, activeToday: days.has(localDate(now)) };
}

export const BADGES = [
  ['first-step', '🚀', 'ก้าวแรก', 'ส่งงานฉบับแรก'],
  ['finisher', '🏁', 'ทำจบ', 'ทำเวิร์กช็อปจบ 1 โจทย์'],
  ['triple', '🏆', 'สามโจทย์', 'ทำเวิร์กช็อปจบ 3 โจทย์'],
  ['high-score', '⭐', 'คะแนนสูง', 'ได้คะแนน 80 ขึ้นไป'],
  ['improver', '📈', 'แก้แล้วดีขึ้น', 'ส่งฉบับแก้แล้วคะแนนเพิ่ม'],
  ['streak-3', '🔥', 'ไฟติด', 'มีกิจกรรม 3 วันติด'],
  ['certified', '🎓', 'มีเกียรติบัตร', 'ได้เกียรติบัตรดิจิทัล'],
  ['self-aware', '🧭', 'รู้จักตัวเอง', 'ทำแบบค้นหาตัวตนแล้ว'],
  ['skill-mapped', '🗺️', 'มีแผนที่ทักษะ', 'ประเมินทักษะแล้ว'],
];

export function badgesOf(state, uid, now) {
  const subs = mySubs(state, uid);
  const done = completed(state, uid).length;
  const earned = new Set();
  if (subs.some((s) => s.versions.length)) earned.add('first-step');
  if (done >= 1) earned.add('finisher');
  if (done >= 3) earned.add('triple');
  if (subs.some((s) => (bestGrade(s) ?? 0) >= 80)) earned.add('high-score');
  if (subs.some((s) => s.grades.length >= 2 && s.grades.at(-1).total > s.grades[0].total)) earned.add('improver');
  if (streakOf(state, uid, now).days >= 3) earned.add('streak-3');
  if ((state.certificates ?? []).some((c) => c.userId === uid && !c.revoked)) earned.add('certified');
  if ((state.discoveries ?? []).some((d) => d.userId === uid)) earned.add('self-aware');
  if ((state.assessments ?? []).some((a) => a.userId === uid)) earned.add('skill-mapped');
  return BADGES.map(([id, icon, name, how]) => ({ id, icon, name, how, earned: earned.has(id) }));
}

// Workshops the user started (or sent work to) but has not finished, with their personal clock.
export function inProgress(state, uid, now) {
  const keys = new Map();
  for (const st of state.starts ?? []) if (st.userId === uid) keys.set(`${st.workshopId}|${st.cohortId}`, st);
  for (const s of mySubs(state, uid)) keys.set(`${s.workshopId}|${s.cohortId}`, keys.get(`${s.workshopId}|${s.cohortId}`) ?? { workshopId: s.workshopId, cohortId: s.cohortId });
  return [...keys.values()].map(({ workshopId, cohortId }) => {
    const w = state.workshops.find((x) => x.id === workshopId);
    const c = w?.cohorts.find((x) => x.id === cohortId);
    if (!w || !c) return null;
    const sub = mySubs(state, uid).find((s) => s.workshopId === workshopId && s.cohortId === cohortId);
    if (sub && isComplete(sub, c)) return null;
    return { workshop: w, cohort: c, sub: sub ?? null, timer: timerState(state, uid, w, c, now) };
  }).filter((x) => x && !x.timer.timeUp).sort((a, b) => a.timer.msLeft - b.timer.msLeft);
}

const daysSince = (iso, now) => (iso ? Math.floor((Date.parse(now) - Date.parse(iso)) / DAY) : null);

// The mascot's mood and what it says. Order matters: an urgent deadline beats everything.
export function mascot(state, uid, now) {
  const acts = activity(state, uid);
  const idle = daysSince(acts.at(-1)?.at, now);
  const streak = streakOf(state, uid, now);
  const urgent = inProgress(state, uid, now).find((x) => x.timer.msLeft < 2 * DAY);
  if (urgent) return { mood: 'worried', text: `"${urgent.workshop.title}" เหลือเวลาไม่ถึง 2 วันแล้ว ส่งฉบับที่ทำได้ก่อน แล้วค่อยแก้ทีหลังก็ได้นะ`, href: `#/workshops/${urgent.workshop.id}` };
  if (idle === null) return { mood: 'calm', text: 'สวัสดี! เริ่มจากแบบค้นหาตัวตน 3 นาที แล้วฉันจะแนะนำโจทย์ที่เหมาะกับคุณ', href: '#/discover' };
  if (streak.activeToday) return { mood: 'cheer', text: streak.days >= 2 ? `สตรีค ${streak.days} วันแล้ว! เก่งมาก พรุ่งนี้มาต่ออีกนิดนะ` : 'วันนี้ทำแล้ว เยี่ยมเลย! พรุ่งนี้มาต่อเพื่อเริ่มสตรีค', href: '' };
  if (idle >= 3) return { mood: 'miss', text: `หายไป ${idle} วันแล้ว คิดถึงนะ กลับมาทำต่ออีกแค่ 10 นาทีก็ยังดี`, href: '#/workshops' };
  return { mood: 'calm', text: streak.days ? `อย่าลืมทำอะไรสักอย่างวันนี้ เพื่อรักษาสตรีค ${streak.days} วันไว้` : 'วันนี้ลองส่งฉบับแก้สักชิ้น หรือเริ่มโจทย์ใหม่ดูไหม', href: '#/workshops' };
}

// Drop-off risk for the team (admin). Points: idle days, unfinished started work, a clock about to run out.
export function dropOffRisk(state, uid, now) {
  const acts = activity(state, uid);
  if (!acts.length) return null;
  const idle = daysSince(acts.at(-1).at, now);
  const open = inProgress(state, uid, now);
  const reasons = [];
  let points = 0;
  if (idle >= 7) { points += 2; reasons.push(`ไม่มีกิจกรรม ${idle} วัน`); } else if (idle >= 3) { points += 1; reasons.push(`ไม่มีกิจกรรม ${idle} วัน`); }
  if (open.length) { points += 1; reasons.push(`เริ่มแล้วยังไม่จบ ${open.length} โจทย์`); }
  const urgent = open.filter((x) => x.timer.msLeft < 2 * DAY);
  if (urgent.length) { points += 2; reasons.push(`เวลาใกล้หมด: ${urgent.map((x) => x.workshop.title).join(', ')}`); }
  if (open.some((x) => !x.sub)) { points += 1; reasons.push('กดเริ่มแล้วแต่ยังไม่ส่งงานเลย'); }
  const level = points >= 4 ? 'high' : points >= 2 ? 'mid' : 'low';
  return { userId: uid, points, level, idle, lastAt: acts.at(-1).at, reasons };
}

export function atRiskUsers(state, now) {
  return Object.values(state.people)
    .filter((p) => p.kind === 'user')
    .map((p) => dropOffRisk(state, p.id, now))
    .filter((r) => r && r.level !== 'low')
    .sort((a, b) => b.points - a.points || b.idle - a.idle);
}

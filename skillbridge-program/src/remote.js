// Shared Supabase snapshot loader & state mapper. Translates DB rows (uuid) <-> app state (`sb:<uuid>`).

import { SCHEMA_VERSION, seed } from './data/seed.js';
import { COURSES } from './data/skills/courses.js';
import { publicPersonFromRow } from './auth/profile.js';
import { gradeLatest } from './domain/workshop.js';
import * as sb from './auth/supabase-auth.js';

export const toAppId = (uuid) => {
  if (!uuid) return null;
  const s = String(uuid);
  return s.startsWith('sb:') ? s : `sb:${s}`;
};
export const toDbId = (id) => String(id ?? '').replace(/^sb:/, '');

const mapWorkshop = (w) => ({
  ...w,
  cohorts: (w.cohorts ?? []).map((c) => ({
    ...c,
    sponsorEmployerId: toAppId(c.sponsorEmployerId),
  })),
});

// Live initial state when no demo personas are shown.
export function emptyState(now = new Date().toISOString()) {
  const workshops = seed(now).workshops.map((w) => ({
    ...w,
    cohorts: w.cohorts.map((c) => ({ ...c, sponsorEmployerId: null })),
  }));
  return {
    version: SCHEMA_VERSION,
    nextId: 1,
    clockOffsetDays: 0,
    session: null,
    people: {},
    workshops,
    submissions: [],
    jobs: [],
    reviews: [],
    chats: [],
    notifications: [],
    blocks: [],
    reports: [],
    assessments: [],
    courses: COURSES.map((c) => ({ ...c })),
    audits: [],
    views: [],
    drafts: {},
    skillPrefs: {},
    problemReviews: {},
  };
}

export function landingToState(landing, prevState = emptyState(landing?.now)) {
  const base = emptyState(landing?.now);
  return {
    ...base,
    workshops: Array.isArray(landing?.workshops) ? landing.workshops.map(mapWorkshop) : (prevState?.workshops ?? base.workshops),
    courses: Array.isArray(landing?.courses) && landing.courses.length ? landing.courses : (prevState?.courses ?? base.courses),
  };
}

export function snapshotToState(snapshot, prevState = emptyState(snapshot?.now)) {
  const base = emptyState(snapshot?.now);
  const people = {};
  for (const row of snapshot?.people ?? []) {
    const p = publicPersonFromRow(row);
    people[p.id] = p;
  }
  const session = snapshot?.me?.id ? toAppId(snapshot.me.id) : null;
  const skillPrefs = {};
  for (const pref of snapshot?.skillPrefs ?? []) {
    const uid = toAppId(pref.userId);
    if (uid) skillPrefs[uid] = { targetFieldId: pref.targetFieldId ?? null, hideGraph: Boolean(pref.hideGraph) };
  }
  return {
    ...base,
    session: session && Object.hasOwn(people, session) ? session : null,
    people,
    workshops: Array.isArray(snapshot?.workshops) ? snapshot.workshops.map(mapWorkshop) : (prevState?.workshops?.length ? prevState.workshops : base.workshops),
    submissions: (snapshot?.submissions ?? []).map((s) => ({
      ...s,
      userId: toAppId(s.userId),
      versions: s.versions ?? [],
      grades: s.grades ?? [],
    })),
    assessments: (snapshot?.assessments ?? []).map((a) => ({
      ...a,
      userId: toAppId(a.userId),
      attachments: a.attachments ?? [],
    })),
    chats: (snapshot?.chats ?? []).map((c) => ({
      id: c.id,
      employerId: toAppId(c.employerId),
      userId: toAppId(c.userId),
      messages: (c.messages ?? []).map((m) => ({
        id: m.id,
        fromId: toAppId(m.fromId),
        text: m.text,
        at: m.at,
      })),
    })),
    blocks: (snapshot?.blocks ?? []).map(([a, b]) => [toAppId(a), toAppId(b)]),
    reports: (snapshot?.reports ?? []).map((r) => ({
      id: r.id,
      byId: toAppId(r.byId),
      targetId: toAppId(r.targetId),
      chatId: r.chatId ?? null,
      messages: (r.messages ?? []).map((m) => ({
        fromId: toAppId(m.fromId),
        text: m.text,
        at: m.at,
      })),
      at: r.at,
    })),
    jobs: (snapshot?.jobs ?? []).map((j) => ({
      id: j.id,
      employerId: toAppId(j.employerId),
      userId: toAppId(j.userId),
      title: j.title,
      status: j.status,
      submittedAt: j.submittedAt ?? null,
      history: (j.history ?? []).map((h) => ({
        ...h,
        actorId: h.actorId === 'system' ? 'system' : toAppId(h.actorId),
      })),
    })),
    reviews: (snapshot?.reviews ?? []).map((rv) => ({
      id: rv.id,
      jobId: rv.jobId,
      fromId: toAppId(rv.fromId),
      toId: toAppId(rv.toId),
      answers: rv.answers,
      status: rv.status,
      at: rv.at,
    })),
    notifications: (snapshot?.notifications ?? []).map((n) => ({
      id: n.id,
      to: String(n.to ?? '').startsWith('guardian:') ? `guardian:${toAppId(n.to.slice(9))}` : toAppId(n.to),
      text: n.text,
      href: n.href ?? '',
      read: Boolean(n.read),
      at: n.at,
    })),
    skillPrefs,
    courses: Array.isArray(snapshot?.courses) && snapshot.courses.length ? snapshot.courses : (prevState?.courses?.length ? prevState.courses : base.courses),
    problemReviews: snapshot?.problemReviews ?? {},
    audits: (snapshot?.audits ?? []).map((a) => ({ ...a, by: toAppId(a.by) })),
    views: (snapshot?.views ?? []).map((v) => ({ ...v, employerId: toAppId(v.employerId), userId: toAppId(v.userId) })),
    kpiChatsCount: snapshot?.kpiChatsCount ?? null,
    drafts: prevState?.drafts ?? {},
  };
}

export async function loadPublicLanding() {
  return sb.publicLanding();
}

export async function loadSnapshot() {
  return sb.mySnapshot();
}

export async function updateBio(bio) {
  return sb.updateBio(bio);
}

export async function submitVersion(workshopId, cohortId, text) {
  return sb.submitVersion(workshopId, cohortId, text);
}

export async function requestGrade(submissionId, state, now) {
  const sub = state.submissions.find((x) => x.id === submissionId);
  if (!sub) return { ok: false, error: 'not_found' };
  const w = state.workshops.find((x) => x.id === sub.workshopId);
  if (!w) return { ok: false, error: 'not_found' };
  const r = gradeLatest(sub, w, now);
  if (!r.ok) return r;
  const g = r.sub.grades.at(-1);
  await sb.recordGrade(submissionId, g.total, g.criteria);
  return { ok: true };
}

export async function saveAssessment(payload) {
  return sb.saveAssessment(payload);
}

export async function setTargetField(fieldId) {
  return sb.setTargetField(fieldId);
}

export async function setHideGraph(hide) {
  return sb.setHideGraph(hide);
}

export async function startChat(userId) {
  return sb.startChat(toDbId(userId));
}

export async function sendMessage(chatId, text) {
  return sb.sendMessage(chatId, text);
}

export async function blockUser(otherId) {
  return sb.blockUser(toDbId(otherId));
}

export async function reportUser({ targetId, chatId = null, messageIds = [] }) {
  return sb.reportUser({ targetId: toDbId(targetId), chatId: chatId || null, messageIds });
}

export async function hire(userId, title) {
  const dbUserId = toDbId(userId);
  const jobId = await sb.hire(dbUserId, title);
  const chatId = await sb.startChat(dbUserId);
  return { jobId, chatId };
}

export async function jobAction(jobId, action, from = null) {
  return sb.jobAction(jobId, action, from);
}

export async function addReview(jobId, answers) {
  return sb.addReview(jobId, answers);
}

export async function disputeReview(reviewId) {
  return sb.disputeReview(reviewId);
}

export async function readNotifications() {
  return sb.readNotifications();
}

export async function trackView(userId) {
  return sb.trackView(toDbId(userId));
}

export async function adminApproveEmployer(employerId, state) {
  const p = state.people[employerId];
  if (p?.kind !== 'employer') return { ok: false, error: 'not_found' };
  await sb.adminSetProfile(toDbId(employerId), 'verification', p.requestedType ?? 'individual');
  return { ok: true };
}

export async function adminSetGuardian(userId, value) {
  await sb.adminSetProfile(toDbId(userId), 'guardian_verified', value === true || value === 'true');
  return { ok: true };
}

export async function adminCourseSave({ id, fieldId, title, provider, url, hours, free, axisId, from, to }) {
  await sb.adminCourseSave({
    id: id || null,
    fieldId,
    title,
    provider,
    url,
    hours: Number(hours),
    free: free === true || free === 'on' || free === 'true',
    axisId,
    from: Number(from),
    to: Number(to),
  });
  return { ok: true };
}

export async function adminCourseDelete(id) {
  await sb.adminCourseDelete(id);
  return { ok: true };
}

export async function adminWorkshopSave({ title, track, fieldId, axes = [], courseRef = '', outcomes = '', rubric = '', deadline }) {
  const rows = String(rubric).split('\n').map((l) => l.split('|').map((x) => x.trim())).filter((r) => r[0]);
  const parsed = rows.map(([label, weight, kws = ''], i) => ({
    id: `r${i + 1}`, label, weight: Number(weight), keywords: kws.split(',').map((k) => k.trim()).filter(Boolean),
  }));
  if (!parsed.length || parsed.some((r) => !(r.weight > 0) || !r.keywords.length) || parsed.reduce((a, r) => a + r.weight, 0) !== 100) {
    return { ok: false, error: 'bad_rubric' };
  }
  const axisList = [].concat(axes).flatMap((x) => String(x).split(',')).map((x) => x.trim()).filter(Boolean);
  const outcomeList = String(outcomes).split('\n').map((o) => o.trim()).filter(Boolean);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(deadline ?? ''))) return { ok: false, error: 'bad_birthdate' };
  const workshopId = await sb.adminWorkshopSave({
    title, track, fieldId, axes: axisList, courseRef, outcomes: outcomeList, rubric: parsed, deadline,
  });
  return { ok: true, workshopId };
}

export async function adminWorkshopClose(id) {
  await sb.adminWorkshopClose(id);
  return { ok: true };
}

export async function adminProblemReview(problemId, reviewed) {
  await sb.adminProblemReview(problemId, reviewed === true || reviewed === 'true');
  return { ok: true };
}

export async function adminResolveJob(jobId, outcome) {
  await sb.adminResolveJob(jobId, outcome);
  return { ok: true };
}

export async function adminResolveReview(reviewId, outcome) {
  await sb.adminResolveReview(reviewId, outcome);
  return { ok: true };
}

export async function adminAudit({ kind, refId, verdict, note = '' }) {
  await sb.adminAudit({ kind, refId, verdict, note });
  return { ok: true };
}

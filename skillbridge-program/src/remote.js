// Shared Supabase snapshot loader & state mapper. Translates DB rows (uuid) <-> app state (`sb:<uuid>`).

import { SCHEMA_VERSION, seed } from './data/seed.js';
import { COURSES } from './data/skills/courses.js';
import { publicPersonFromRow } from './auth/profile.js';
import { gradeLatest } from './domain/workshop.js';
import { rulesFromForm, linkCourses } from './domain/course.js';
import { PDPA_VERSION } from './domain/pdpa.js';
import * as sb from './auth/supabase-auth.js';
import { SUPABASE_URL } from './config.js';
import { publicImageUrl } from './domain/profile-images.js';
import { publicFileUrl } from './domain/media.js';

export const toAppId = (uuid) => {
  if (!uuid) return null;
  const s = String(uuid);
  return s.startsWith('sb:') ? s : `sb:${s}`;
};
export const toDbId = (id) => String(id ?? '').replace(/^sb:/, '');

const mapWorkshop = (w) => ({
  ...w,
  imageUrl: w.image ? publicFileUrl(SUPABASE_URL, w.image) : (w.imageUrl ?? ''),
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
    discoveries: [],
    starts: [],
    certificates: [],
    dataRequests: [],
    drafts: {},
    skillPrefs: {},
    problemReviews: {},
  };
}

export function landingToState(landing, prevState = emptyState(landing?.now)) {
  const st = baseLandingToState(landing, prevState);
  return { ...st, workshops: linkCourses(st.workshops, st.courses) };
}

function baseLandingToState(landing, prevState) {
  const base = emptyState(landing?.now);
  return {
    ...base,
    workshops: Array.isArray(landing?.workshops) ? landing.workshops.map(mapWorkshop) : (prevState?.workshops ?? base.workshops),
    courses: Array.isArray(landing?.courses) && landing.courses.length ? withCourseImages(landing.courses) : (prevState?.courses ?? base.courses),
  };
}

export function snapshotToState(snapshot, prevState = emptyState(snapshot?.now)) {
  const state = baseSnapshotToState(snapshot, prevState);
  return { ...state, workshops: linkCourses(state.workshops, state.courses), ...growthRest(snapshot?.growth, state.people, state.session, state.jobs) };
}

function baseSnapshotToState(snapshot, prevState) {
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
    courses: Array.isArray(snapshot?.courses) && snapshot.courses.length ? withCourseImages(snapshot.courses) : (prevState?.courses?.length ? prevState.courses : base.courses),
    problemReviews: snapshot?.problemReviews ?? {},
    audits: (snapshot?.audits ?? []).map((a) => ({ ...a, by: toAppId(a.by) })),
    views: (snapshot?.views ?? []).map((v) => ({ ...v, employerId: toAppId(v.employerId), userId: toAppId(v.userId) })),
    kpiChatsCount: snapshot?.kpiChatsCount ?? null,

    drafts: prevState?.drafts ?? {},
  };
}

// Rows from growth_snapshot(). Missing (migration not pushed yet) → empty lists, the rest of the app still works.
export function growthToState(growth) {
  return {
    discoveries: (growth?.discoveries ?? []).filter((d) => d && d.avatar).map((d) => ({ ...d, userId: toAppId(d.userId) })),
    starts: (growth?.starts ?? []).map((st) => ({ ...st, userId: toAppId(st.userId) })),
    certificates: (growth?.certificates ?? []).map((c) => ({ ...c, userId: toAppId(c.userId) })),
    ageVerifiedIds: (growth?.ageVerified ?? []).map(toAppId),
    myConsent: growth?.myConsent ?? null,
    myNotify: growth?.myNotify ?? null,
    images: growth?.images ?? [],
    showcase: (growth?.showcase ?? []).map((x) => ({
      id: x.id, userId: toAppId(x.userId), title: x.title, description: x.description ?? '', url: x.url ?? '',
      imageUrl: x.image ? publicFileUrl(SUPABASE_URL, x.image) : '', at: x.at,
    })),
    jobPayments: growth?.jobPayments ?? [],
    dataRequests: (growth?.dataRequests ?? []).map((r) => ({ ...r, userId: toAppId(r.userId) })),
  };
}

// Growth lists for the state; also marks people whose 20+ age check passed (from growth_snapshot().ageVerified).
function growthRest(growth, people, session, jobs) {
  if (!growth) {
    for (const p of Object.values(people)) Object.assign(p, { ageVerified: true, pdpaVersion: PDPA_VERSION });
    const { ageVerifiedIds: _a, myConsent: _m, myNotify: _n, jobPayments: _j, images: _i, ...empty } = growthToState(null);
    return empty;
  }
  const { ageVerifiedIds, myConsent, myNotify, jobPayments, images, ...lists } = growthToState(growth);
  for (const im of images) {
    const p = people[toAppId(im.userId)];
    if (p) Object.assign(p, { avatarUrl: im.avatar ? publicImageUrl(SUPABASE_URL, im.avatar) : '', coverUrl: im.cover ? publicImageUrl(SUPABASE_URL, im.cover) : '' });
  }
  for (const id of ageVerifiedIds) if (people[id]) people[id].ageVerified = true;
  if (session && people[session] && myConsent) Object.assign(people[session], { pdpaVersion: myConsent.version ?? null, pdpaAt: myConsent.at ?? null });
  if (session && people[session] && myNotify) Object.assign(people[session], { emailNotify: myNotify.on !== false, notifyEmail: myNotify.email ?? '' });
  for (const pay of jobPayments) {
    const j = jobs.find((x) => x.id === pay.jobId);
    if (j) Object.assign(j, { amount: Number(pay.amount) || 0, payment: pay.payment ?? { status: 'unpaid' } });
  }
  return lists;
}

export const payJob = (jobId) => sb.payJob(jobId);
export const acceptPdpa = (version) => sb.acceptPdpa(version);
export const requestData = (kind, note) => sb.requestData(kind, note);
export const setEmailNotify = (on, email) => sb.setEmailNotify(on, email);
export const setProfileImage = (kind, path) => sb.setProfileImage(kind, path);
export const addShowcase = (item) => sb.addShowcase(item);
export const removeShowcase = (id) => sb.removeShowcase(id);
export const uploadShowcaseImage = (path, blob) => sb.uploadShowcaseImage(path, blob);
export const uploadProfileImage = (path, blob) => sb.uploadProfileImage(path, blob);
export const adminCloseDataRequest = (id) => sb.adminCloseDataRequest(id);

export async function verifyMyAge(idNumber) {
  return sb.verifyMyAge(idNumber);
}

export async function loadPublicLanding() {
  return sb.publicLanding();
}

export async function loadSnapshot() {
  const [snap, growth] = await Promise.all([sb.mySnapshot(), sb.growthSnapshot().catch(() => null)]);
  return snap?.me ? { ...snap, growth } : snap;
}

export const updateName = (name) => sb.updateName(name);

export async function updateBio(bio) {
  return sb.updateBio(bio);
}

export async function submitVersion(workshopId, cohortId, text, files = [], link = '') {
  return sb.submitVersion(workshopId, cohortId, text, files, link);
}

export async function startWorkshop(workshopId, cohortId) {
  return sb.startWorkshop(workshopId, cohortId);
}

// Profile character from Settings (null removes it).
export async function setAvatar(spec) {
  return sb.setAvatar(spec);
}

export async function issueCertificate(submissionId) {
  return sb.issueCertificate(submissionId);
}

export async function verifyCertificate(code) {
  return sb.verifyCertificate(code);
}

export async function adminRevokeCertificate(code) {
  await sb.adminRevokeCertificate(code);
  return { ok: true };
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

export async function hire(userId, title, amount = 0) {
  const dbUserId = toDbId(userId);
  const jobId = await sb.hire(dbUserId, title, amount);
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

export async function adminCourseSave({ id, fieldId, title, provider, url, hours, free, axisId, from, to, mode = 'online', location = '', schedule = '', axes = null }) {
  const savedId = await sb.adminCourseSave({
    mode, location, schedule, axes,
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
  return { ok: true, id: savedId || id };
}

export const adminCourseMedia = (id, summary, imagePath) => sb.adminCourseMedia(id, summary, imagePath);
export const adminWorkshopMedia = (id, imagePath) => sb.adminWorkshopMedia(id, imagePath);

// Course rows from the database carry an image path; the app shows its public URL.
const withCourseImages = (list) => list.map((c) => (c.image && !c.imageUrl ? { ...c, imageUrl: publicFileUrl(SUPABASE_URL, c.image) } : c));

export async function adminCourseDelete(id) {
  await sb.adminCourseDelete(id);
  return { ok: true };
}

export async function adminWorkshopSave({ id = '', title, track, fieldId, axes = [], courseId = '', courseRef = '', outcomes = '', rubric = '', deadline, timeLimitDays = 7, ...rest }) {
  if (!courseId) return { ok: false, error: 'need_course' };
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
  const args = {
    title, track, fieldId, axes: axisList, courseRef, outcomes: outcomeList, rubric: parsed, deadline,
    courseId, timeLimitDays: Number(timeLimitDays), submitRules: rulesFromForm(rest),
  };
  if (id) {
    try {
      await sb.adminWorkshopUpdate({ id, ...args });
    } catch (e) {
      if (e?.code === 'PGRST202' || /schema cache|Could not find the function/i.test(e?.message ?? '')) return { ok: false, error: 'need_db_update' };
      throw e;
    }
    return { ok: true, workshopId: id };
  }
  const workshopId = await sb.adminWorkshopSave(args);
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

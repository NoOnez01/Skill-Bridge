// App state: mock sign-in, gated actions over the pure domain modules, auto-close tick, localStorage persistence.

import { eligibility, localDate } from './domain/age.js';
import { createJob, applyAction, tick } from './domain/hire.js';
import { addVersion, gradeLatest } from './domain/workshop.js';
import { seed, SCHEMA_VERSION } from './data/seed.js';
import { nextProblem, quota } from './domain/assessment.js';
import { isAssessmentResult } from './domain/assessor.js';
import { fieldById } from './data/skills/fields.js';
import { PART1_ITEMS } from './data/skills/part1.js';
import { problemsFor, problemById } from './data/skills/problems.js';
import { isAdmin } from './domain/admin.js';
import { personOf, eligibilityOf, isBlocked, isVerified, canEmploy } from './selectors.js';
import { presetSpec } from './domain/avatar.js';
import { startOf, personalDeadline } from './domain/timer.js';
import { checkAttached } from './domain/media.js';
import { rulesOf, checkSubmission, rulesFromForm, MODES, MAX_SUMMARY, axesFromForm } from './domain/course.js';
import { isValidThaiId } from './auth/guardian.js';
import { PDPA_VERSION, DATA_REQUESTS } from './domain/pdpa.js';
import { parseAmount, canPay } from './domain/payment.js';
import { cleanAnswers, formRoleFor } from './domain/review.js';
import { isImageKind, isImageUrl, URL_FIELD } from './domain/profile-images.js';
import { checkShowcase } from './domain/showcase.js';
import { isEmail } from '../supabase/functions/_shared/email.js';
import { certEligibility, certifiedVersion, evidenceHash, certificateHash, CODE_ALPHABET } from './domain/certificate.js';

export const STORAGE_KEY = 'skillbridge-proto-v1';
const DAY = 86_400_000;

const fail = (error) => ({ ok: false, error });
const OK = { ok: true };
const text = (v) => String(v ?? '').trim();

// Actions a signed-out visitor may run.
const PUBLIC = new Set(['login', 'loginEmail', 'logout', 'signup', 'advanceDays', 'externalLogin']);

const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const LISTS = ['workshops', 'submissions', 'jobs', 'reviews', 'chats', 'notifications', 'blocks', 'reports', 'assessments', 'courses', 'audits', 'views', 'discoveries', 'starts', 'certificates', 'dataRequests', 'showcase'];
const isValidState = (s) => isObj(s) && s.version === SCHEMA_VERSION && isObj(s.people)
  && (s.session === null || Object.hasOwn(s.people, s.session)) && LISTS.every((k) => Array.isArray(s[k]))
  && isObj(s.drafts) && isObj(s.skillPrefs) && isObj(s.problemReviews);

const newId = (s, prefix) => `${prefix}${s.nextId++}-${Date.now().toString(36)}`;
const notify = (s, to, msg, now, href = '') => s.notifications.push({ to, text: msg, href, at: now, read: false });

const HANDLERS = {
  login(s, { personId }) {
    if (!personOf(s, personId)) return fail('not_found');
    s.session = personId;
    return OK;
  },

  loginEmail(s, { email }) {
    const e = text(email).toLowerCase();
    const p = Object.values(s.people).find((x) => x.email.toLowerCase() === e);
    if (!p) return fail('unknown_email');
    s.session = p.id;
    return OK;
  },

  // A real Supabase account (mapped by auth/profile.js). Its record lives next to the demo personas.
  externalLogin(s, { person }) {
    if (!person || typeof person.id !== 'string' || !person.id.startsWith('sb:')) return fail('wrong_role');
    if (person.kind !== 'user' && person.kind !== 'employer') return fail('wrong_role');
    s.people[person.id] = { ...person };
    s.session = person.id;
    return OK;
  },

  logout(s) {
    s.session = null;
    return OK;
  },

  signup(s, { kind = 'user', name, email, birthDate, employerType }, now) {
    if (kind !== 'user') return fail('wrong_role'); // sign-up is user-only; 20+ users can also hire
    const n = text(name);
    const e = text(email).toLowerCase();
    if (!n || !e) return fail('empty');
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e)) return fail('bad_email');
    if (Object.values(s.people).some((p) => p.email.toLowerCase() === e)) return fail('email_taken');
    const id = newId(s, kind === 'employer' ? 'e' : 'u');
    if (kind === 'employer') {
      const type = employerType === 'juristic' ? 'juristic' : 'individual';
      s.people[id] = { id, kind: 'employer', name: n, email: e, verification: 'pending', requestedType: type, about: 'สมัครใหม่ รอทีมงานตรวจเอกสาร', verified: false };
    } else {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(String(birthDate ?? ''))) return fail('bad_birthdate');
      const elig = eligibility({ birthDate, guardianVerified: false }, localDate(now));
      if (elig.tier === 'blocked') return fail('too_young');
      s.people[id] = { id, kind: 'user', name: n, email: e, birthDate, guardianVerified: !elig.needsGuardian, bio: 'ผู้ใช้ใหม่', verified: false };
    }
    s.session = id;
    return { ok: true, personId: id };
  },

  // Users 20+ confirm their age with a 13-digit Thai ID (checksum) before taking work. Only the result and the
  // last 4 digits are kept here; the database stores a peppered hash so one ID can't verify two accounts.
  verifyAge(s, { idNumber }, now) {
    const p = s.people[s.session];
    if (p.kind !== 'user') return fail('wrong_role');
    const e = eligibilityOf(s, p.id, now);
    if (e.tier !== 'adult') return fail('not_needed_age');
    if (p.ageVerified) return fail('already_verified');
    const digits = String(idNumber ?? '').replace(/\D/g, '');
    if (!isValidThaiId(digits)) return fail('bad_id_number');
    p.ageVerified = true;
    p.idLast4 = digits.slice(-4);
    return OK;
  },

  // Demo only: stands in for the guardian's mobile confirmation link.
  approveGuardian(s, { userId }) {
    const p = personOf(s, userId);
    if (p?.kind !== 'user') return fail('not_found');
    p.guardianVerified = true;
    return OK;
  },

  // Demo only: stands in for the team checking an employer's documents.
  approveEmployer(s, { employerId }) {
    const p = personOf(s, employerId);
    if (p?.kind !== 'employer') return fail('not_found');
    p.verification = p.requestedType ?? 'individual';
    return OK;
  },

  // Starts the personal clock for a workshop (once; pressing again keeps the first start).
  startWorkshop(s, { workshopId, cohortId }, now) {
    const uid = s.session;
    if (s.people[uid].kind !== 'user') return fail('wrong_role');
    if (!eligibilityOf(s, uid, now).canWorkshop) return fail('not_eligible');
    const cohort = s.workshops.find((w) => w.id === workshopId)?.cohorts.find((c) => c.id === cohortId);
    if (!cohort) return fail('not_found');
    if (Date.parse(now) > Date.parse(cohort.deadline)) return fail('deadline_passed');
    if (!startOf(s, uid, workshopId, cohortId)) s.starts.push({ userId: uid, workshopId, cohortId, at: now });
    return OK;
  },

  submitVersion(s, { workshopId, cohortId, text: body = '', link = '', files }, now) {
    const uid = s.session;
    if (s.people[uid].kind !== 'user') return fail('wrong_role');
    if (!eligibilityOf(s, uid, now).canWorkshop) return fail('not_eligible');
    const workshop = s.workshops.find((w) => w.id === workshopId);
    const cohort = workshop?.cohorts.find((c) => c.id === cohortId);
    if (!cohort) return fail('not_found');
    if (Date.parse(now) > Date.parse(cohort.deadline)) return fail('deadline_passed');
    const start = startOf(s, uid, workshopId, cohortId);
    if (start && Date.parse(now) > Date.parse(personalDeadline(start.at, workshop, cohort))) return fail('time_up');
    const attached = checkAttached(files, uid);
    if (!attached.ok) return attached;
    const okRules = checkSubmission(rulesOf(workshop), { text: body, link, files: attached.files });
    if (!okRules.ok) return okRules;
    if (!start) s.starts.push({ userId: uid, workshopId, cohortId, at: now }); // the first version starts the clock
    let sub = s.submissions.find((x) => x.userId === uid && x.workshopId === workshopId && x.cohortId === cohortId);
    if (!sub) {
      sub = { id: newId(s, 's'), workshopId, cohortId, userId: uid, versions: [], grades: [] };
      s.submissions.push(sub);
    }
    Object.assign(sub, addVersion(sub, String(body), now));
    const v = sub.versions[sub.versions.length - 1];
    if (text(link)) v.link = text(link);
    if (attached.files.length) v.files = attached.files;
    return OK;
  },

  // Profile character picked in Settings (state.discoveries keeps one { userId, avatar } row per person).
  // Picking a character replaces an uploaded profile photo; an empty preset removes the character.
  chooseAvatar(s, { preset = '' }, now) {
    const uid = s.session;
    s.discoveries = s.discoveries.filter((d) => d.userId !== uid);
    if (!preset) return OK;
    const spec = presetSpec(preset);
    if (!spec) return fail('bad_image');
    s.discoveries.push({ userId: uid, at: now, avatar: spec });
    s.people[uid].avatarUrl = '';
    return OK;
  },

  // Demo/local twin of the issue_certificate RPC: same rules, same hash recipe.
  issueCertificate(s, { submissionId }, now) {
    const sub = s.submissions.find((x) => x.id === submissionId);
    if (!sub) return fail('not_found');
    if (sub.userId !== s.session) return fail('wrong_role');
    const existing = s.certificates.find((c) => c.submissionId === sub.id);
    if (existing?.revoked) return fail('cert_revoked');
    if (existing) return { ok: true, code: existing.code };
    const w = s.workshops.find((x) => x.id === sub.workshopId);
    const elig = certEligibility(sub, w);
    if (!elig.ok) return elig;
    const best = certifiedVersion(sub);
    // Local codes come from a small LCG seeded by the id counter + clock (the database uses gen_random_bytes).
    let seedN = (s.nextId++ * 2654435761 + Date.parse(now)) >>> 0;
    const nextChar = () => { seedN = (Math.imul(seedN, 1664525) + 1013904223) >>> 0; return CODE_ALPHABET[seedN >>> 27]; };
    let code;
    do code = Array.from({ length: 10 }, nextChar).join(''); while (s.certificates.some((c) => c.code === code));
    const cert = {
      code, userId: sub.userId, submissionId: sub.id, workshopId: w.id, holderName: s.people[sub.userId].name, workshopTitle: w.title,
      track: w.track, score: best.total, issuedOn: localDate(now), issuedAt: now, evidenceHash: evidenceHash(best.version.text), revoked: false,
    };
    cert.hash = certificateHash(cert);
    s.certificates.push(cert);
    return { ok: true, code };
  },

  adminRevokeCertificate(s, { code }) {
    const c = s.certificates.find((x) => x.code === code);
    if (!c) return fail('not_found');
    c.revoked = true;
    return OK;
  },

  requestGrade(s, { submissionId }, now) {
    const sub = s.submissions.find((x) => x.id === submissionId);
    if (!sub) return fail('not_found');
    if (sub.userId !== s.session) return fail('wrong_role');
    const r = gradeLatest(sub, s.workshops.find((w) => w.id === sub.workshopId), now);
    if (!r.ok) return r;
    Object.assign(sub, r.sub);
    return OK;
  },

  hire(s, { userId, title, amount = 0 }, now) {
    const eid = s.session;
    if (s.people[eid].kind === 'employer' && !isVerified(s, eid, now)) return fail('employer_unverified');
    if (!canEmploy(s, eid, now)) return fail(eligibilityOf(s, eid, now).needsAgeCheck ? 'age_unverified' : 'not_adult');
    if (userId === eid) return fail('wrong_role');
    if (personOf(s, userId)?.kind !== 'user') return fail('not_found');
    if (!eligibilityOf(s, userId, now).canAcceptJobs) return fail('not_eligible');
    if (isBlocked(s, eid, userId)) return fail('blocked');
    if (!text(title)) return fail('empty');
    const baht = parseAmount(amount);
    if (baht === null) return fail('bad_amount');
    const job = { ...createJob({ id: newId(s, 'j'), employerId: eid, userId, title: text(title) }, now), amount: baht, payment: { status: 'unpaid' } };
    s.jobs.push(job);
    notify(s, userId, `${s.people[eid].name} ยืนยันจ้างงาน "${job.title}" รอคุณกดรับงาน`, now);
    return { ok: true, jobId: job.id };
  },

  // `from` is the status the button was rendered for: a stale click can't fire the next step.
  jobAction(s, { jobId, action, from }, now) {
    const i = s.jobs.findIndex((j) => j.id === jobId);
    if (i < 0) return fail('not_found');
    const job = s.jobs[i];
    if (from !== undefined && from !== job.status) return fail('stale');
    const r = applyAction(job, action, s.session, now);
    if (!r.ok) return r;
    s.jobs[i] = r.job;
    const other = s.session === job.employerId ? job.userId : job.employerId;
    const who = s.people[s.session].name;
    const MSG = {
      accept: `${who} รับงาน "${job.title}" แล้ว`,
      decline: `${who} ปฏิเสธงาน "${job.title}"`,
      submit: `${who} ส่งงาน "${job.title}" แล้ว กรุณาตรวจและปิดงานภายใน 14 วัน`,
      close: `${who} ปิดงาน "${job.title}" แล้ว กรุณายืนยันปิดงาน`,
      confirmClose: `ปิดงาน "${job.title}" เรียบร้อย รีวิวอีกฝ่ายได้แล้ว`,
      dispute: `${who} โต้แย้งงาน "${job.title}" ทีมงานจะตรวจสอบ`,
    };
    notify(s, other, MSG[action], now);
    if (action === 'accept' && eligibilityOf(s, s.session, now).needsGuardian) {
      notify(s, `guardian:${s.session}`, `ผู้ใช้ตกลงรับงาน: ${job.title}`, now);
    }
    return OK;
  },

  // Anyone allowed to chat can start one. The side that can hire becomes the chat's employer (the caller if both can).
  startChat(s, { userId }, now) {
    const me = s.session;
    const other = personOf(s, userId);
    if (!other || userId === me) return fail(other ? 'wrong_role' : 'not_found');
    if (s.people[me].kind === 'employer' && !isVerified(s, me, now)) return fail('employer_unverified');
    const iHire = canEmploy(s, me, now);
    const theyHire = canEmploy(s, userId, now);
    let employerId;
    let workerId;
    if (iHire && other.kind === 'user') { employerId = me; workerId = userId; } else if (theyHire && s.people[me].kind === 'user') { employerId = userId; workerId = me; } else {
      return fail(eligibilityOf(s, me, now).needsAgeCheck ? 'age_unverified' : 'not_adult');
    }
    if (!eligibilityOf(s, workerId, now).canChat) return fail(workerId === me && eligibilityOf(s, me, now).needsAgeCheck ? 'age_unverified' : 'not_eligible');
    if (isBlocked(s, employerId, workerId)) return fail('blocked');
    let chat = s.chats.find((c) => c.employerId === employerId && c.userId === workerId);
    if (!chat) {
      chat = { id: newId(s, 'ch'), employerId, userId: workerId, messages: [] };
      s.chats.push(chat);
    }
    return { ok: true, chatId: chat.id };
  },

  sendMessage(s, { chatId, text: body }, now) {
    const chat = s.chats.find((c) => c.id === chatId);
    if (!chat) return fail('not_found');
    if (s.session !== chat.employerId && s.session !== chat.userId) return fail('wrong_role');
    if (isBlocked(s, chat.employerId, chat.userId)) return fail('blocked');
    if (!text(body)) return fail('empty');
    chat.messages.push({ fromId: s.session, text: String(body), at: now });
    return OK;
  },

  // Mock payment: the employer pays the agreed amount into escrow after the worker accepted. Nothing real moves.
  payJob(s, { jobId }, now) {
    const job = s.jobs.find((j) => j.id === jobId);
    if (!job) return fail('not_found');
    if (s.session !== job.employerId) return fail('wrong_role');
    if (!canPay(job, s.session)) return fail('cannot_pay');
    job.payment = { status: 'held', paidAt: now, ref: `MOCK-${job.id.slice(0, 6).toUpperCase()}-${Date.parse(now).toString(36).toUpperCase()}` };
    notify(s, job.userId, `${s.people[job.employerId].name} ชำระค่าจ้าง "${job.title}" เข้าระบบแล้ว (จำลอง) เงินจะโอนให้เมื่อปิดงาน`, now);
    return OK;
  },

  // PDPA: record consent to the current privacy notice.
  acceptPdpa(s, { agree }, now) {
    if (!(agree === true || agree === 'on' || agree === 'true')) return fail('consent_required');
    const p = s.people[s.session];
    p.pdpaVersion = PDPA_VERSION;
    p.pdpaAt = now;
    return OK;
  },

  // Portfolio showcase: work the owner picks to show (local mode keeps an image URL; real accounts upload in app.js).
  addShowcase(s, { title, description = '', url = '', imageUrl = '' }, now) {
    const res = checkShowcase({ title, description, url }, s.showcase.filter((x) => x.userId === s.session).length);
    if (!res.ok) return fail(res.error);
    if (imageUrl && !isImageUrl(imageUrl)) return fail('bad_image');
    const id = newId(s, 'sc');
    s.showcase.push({ id, userId: s.session, ...res.item, imageUrl, at: now });
    return { ok: true, id };
  },

  removeShowcase(s, { id }) {
    const i = s.showcase.findIndex((x) => x.id === id && x.userId === s.session);
    if (i < 0) return fail('not_found');
    s.showcase.splice(i, 1);
    return OK;
  },

  updateName(s, { name }) {
    const clean = text(name);
    if (!clean || clean.length > 120) return fail('bad_name');
    s.people[s.session].name = clean;
    return OK;
  },

  // Profile picture (รูปหน้าปก) / portfolio cover (ปกหลัง). Local mode keeps the URL; real accounts upload (app.js).
  setProfileImage(s, { kind, url = '' }) {
    if (!isImageKind(kind)) return fail('bad_image');
    if (url && !isImageUrl(url)) return fail('bad_image');
    s.people[s.session][URL_FIELD[kind]] = url;
    return OK;
  },

  // Gmail notifications: on/off and an optional address other than the sign-in email.
  setEmailNotify(s, { on, email = '' }) {
    const addr = text(email);
    if (addr && !isEmail(addr)) return fail('bad_email');
    Object.assign(s.people[s.session], { emailNotify: on === true || on === 'on' || on === 'true', notifyEmail: addr });
    return OK;
  },

  // PDPA rights requests (copy, correct, delete, withdraw). The team handles them from the admin page.
  requestData(s, { kind, note = '' }, now) {
    if (!Object.hasOwn(DATA_REQUESTS, kind)) return fail('not_found');
    if (s.dataRequests.some((r) => r.userId === s.session && r.kind === kind && r.status === 'open')) return fail('already_requested');
    s.dataRequests.push({ id: newId(s, 'dr'), userId: s.session, kind, note: text(note).slice(0, 300), status: 'open', at: now });
    return OK;
  },

  adminCloseDataRequest(s, { id }) {
    const r = s.dataRequests.find((x) => x.id === id);
    if (!r) return fail('not_found');
    r.status = 'done';
    return OK;
  },

  review(s, { jobId, answers }, now) {
    const job = s.jobs.find((j) => j.id === jobId);
    if (!job) return fail('not_found');
    const uid = s.session;
    if (uid !== job.employerId && uid !== job.userId) return fail('wrong_role');
    if (s.reviews.some((r) => r.jobId === jobId && r.fromId === uid)) return fail('already_reviewed');
    if (job.status !== 'completed') return fail('not_completed');
    const toId = uid === job.employerId ? job.userId : job.employerId;
    const clean = cleanAnswers(formRoleFor(job, uid), answers ?? {});
    s.reviews.push({ id: newId(s, 'r'), jobId, fromId: uid, toId, answers: clean, status: 'active', at: now });
    notify(s, toId, `${s.people[uid].name} รีวิวงาน "${job.title}" แล้ว`, now);
    return OK;
  },

  disputeReview(s, { reviewId }) {
    const r = s.reviews.find((x) => x.id === reviewId);
    if (!r) return fail('not_found');
    if (s.session !== r.fromId && s.session !== r.toId) return fail('wrong_role');
    r.status = 'disputed';
    return OK;
  },

  report(s, { targetId, chatId, messageIndexes = [] }, now) {
    if (!personOf(s, targetId)) return fail('not_found');
    let messages = [];
    if (chatId) {
      const chat = s.chats.find((c) => c.id === chatId);
      if (!chat) return fail('not_found');
      if (s.session !== chat.employerId && s.session !== chat.userId) return fail('wrong_role');
      messages = [].concat(messageIndexes).map((i) => chat.messages[Number(i)]).filter(Boolean).map((m) => ({ ...m }));
    }
    s.reports.push({ byId: s.session, targetId, chatId: chatId ?? null, messages, at: now });
    return OK;
  },

  block(s, { otherId }) {
    if (!personOf(s, otherId) || otherId === s.session) return fail('not_found');
    if (!isBlocked(s, s.session, otherId)) s.blocks.push([s.session, otherId]);
    return OK;
  },

  // ---------- skill assessment ----------
  draftStart(s, { targetFieldId = null, kind = 'full', axisId = null }, now) {
    const uid = s.session;
    const target = targetFieldId || null;
    if (target && !fieldById(target)) return fail('not_found');
    const left = quota(s.assessments, uid, now);
    if (kind === 'axis') {
      if (!target || !fieldById(target).axes.some((a) => a.id === axisId)) return fail('not_found');
      if (left.axisLeft === 0) return fail('quota_full');
      const draft = { stage: 'part2', targetFieldId: target, part1: [], fieldId: target, part2: [], current: null, kind: 'axis', axisId };
      draft.current = nextDraftProblem(draft);
      s.drafts[uid] = draft;
      return OK;
    }
    if (left.fullLeft === 0) return fail('quota_full');
    s.drafts[uid] = { stage: 'part1', targetFieldId: target, part1: [], fieldId: null, part2: [], current: null, kind: 'full', axisId: null };
    return OK;
  },

  draftPart1(s, { itemId, choice }) {
    const d = s.drafts[s.session];
    if (!d) return fail('no_draft');
    if (d.stage !== 'part1' || PART1_ITEMS[d.part1.length]?.id !== itemId) return fail('stale');
    const c = Number(choice);
    if (c !== 0 && c !== 1) return fail('empty');
    d.part1.push({ itemId, choice: c });
    if (d.part1.length === PART1_ITEMS.length) {
      if (d.targetFieldId) { d.fieldId = d.targetFieldId; d.stage = 'part2'; d.current = nextDraftProblem(d); } else d.stage = 'pick';
    }
    return OK;
  },

  draftPick(s, { fieldId }) {
    const d = s.drafts[s.session];
    if (!d) return fail('no_draft');
    if (d.stage !== 'pick') return fail('stale');
    if (!fieldById(fieldId)) return fail('not_found');
    Object.assign(d, { fieldId, stage: 'part2' });
    d.current = nextDraftProblem(d);
    return OK;
  },

  draftPart2(s, { problemId, choice, reason = '' }) {
    const d = s.drafts[s.session];
    if (!d) return fail('no_draft');
    if (d.stage !== 'part2' || !d.current || d.current !== problemId) return fail('stale');
    const c = Number(choice);
    if (!Number.isInteger(c) || !problemById(problemId).options[c]) return fail('empty');
    d.part2.push({ problemId, choice: c, reason: String(reason).trim().slice(0, 200) });
    d.current = nextDraftProblem(d);
    // After the last problem a full assessment offers the optional "attach past work" step; a re-check is ready.
    if (d.current === null) { d.stage = d.kind === 'axis' ? 'ready' : 'attach'; d.attachments ??= []; }
    return OK;
  },

  // Skip the current interest item or problem. Skipped answers carry choice null: they add nothing to RIASEC or to any
  // axis (an axis with no answers stays "not measured"). At least one problem must be answered.
  draftSkip(s, { itemId = null, problemId = null }) {
    const d = s.drafts[s.session];
    if (!d) return fail('no_draft');
    if (d.stage === 'part1') {
      if (PART1_ITEMS[d.part1.length]?.id !== itemId) return fail('stale');
      d.part1.push({ itemId, choice: null, skipped: true });
      if (d.part1.length === PART1_ITEMS.length) {
        if (d.targetFieldId) { d.fieldId = d.targetFieldId; d.stage = 'part2'; d.current = nextDraftProblem(d); } else d.stage = 'pick';
      }
      return OK;
    }
    if (d.stage !== 'part2' || !d.current || d.current !== problemId) return fail('stale');
    const total = d.kind === 'axis' ? 2 : 3;
    const answered = d.part2.filter((a) => !a.skipped).length;
    if (answered === 0 && d.part2.length === total - 1) return fail('need_answer');
    d.part2.push({ problemId, choice: null, reason: '', skipped: true });
    d.current = nextDraftProblem(d);
    if (d.current === null) { d.stage = d.kind === 'axis' ? 'ready' : 'attach'; d.attachments ??= []; }
    return OK;
  },

  // Past work as links (no file upload in the prototype). Evidence only: it never raises a level by itself.
  draftAttach(s, { title, url, note = '', axes }) {
    const d = s.drafts[s.session];
    if (!d) return fail('no_draft');
    if (d.stage !== 'attach') return fail('stale');
    const t = String(title ?? '').trim();
    const u = String(url ?? '').trim();
    if (!t || !u) return fail('empty');
    if (!/^https?:\/\/[^\s]+$/i.test(u) || u.length > 300) return fail('bad_url');
    const own = new Set(fieldById(d.fieldId).axes.map((a) => a.id));
    const list = (Array.isArray(axes) ? axes : String(axes ?? '').split(',')).map((a) => String(a).trim()).filter(Boolean);
    if (!list.length || !list.every((a) => own.has(a))) return fail('not_found');
    if (d.attachments.length >= 3) return fail('too_many');
    d.attachments.push({ title: t.slice(0, 80), url: u, note: String(note).trim().slice(0, 300), axes: [...new Set(list)] });
    return OK;
  },

  draftDetach(s, { index }) {
    const d = s.drafts[s.session];
    if (!d || d.stage !== 'attach') return fail('no_draft');
    const i = Number(index);
    if (!Number.isInteger(i) || !d.attachments[i]) return fail('not_found');
    d.attachments.splice(i, 1);
    return OK;
  },

  // `skip` = go to the analysis without past work (drops anything attached in this step).
  draftFinish(s, { skip = false } = {}) {
    const d = s.drafts[s.session];
    if (!d) return fail('no_draft');
    if (d.stage !== 'attach') return fail('stale');
    if (skip === true || skip === 'true' || skip === '1') d.attachments = [];
    d.stage = 'ready';
    return OK;
  },

  draftCancel(s) {
    if (!s.drafts[s.session]) return fail('no_draft');
    delete s.drafts[s.session];
    return OK;
  },

  saveAssessment(s, { result }, now) {
    const uid = s.session;
    const d = s.drafts[uid];
    if (!d) return fail('no_draft');
    if (d.stage !== 'ready' || d.current !== null) return fail('draft_not_finished');
    if (!isAssessmentResult(result) || result.fieldId !== d.fieldId) return fail('invalid_result');
    // Results may come from a real (remote) assessor: only this field's axes, and every level must carry quoted evidence.
    const axisIds = new Set(fieldById(d.fieldId).axes.map((a) => a.id));
    const sound = result.axes.every((a) => axisIds.has(a.axisId)
      && (a.level === null || (a.evidence.length > 0 && a.evidence.every((e) => e && typeof e.quote === 'string' && e.quote.trim()))));
    if (!sound) return fail('invalid_result');
    const clean = {
      fieldId: result.fieldId,
      engine: typeof result.engine === 'string' ? result.engine.slice(0, 60) : 'mock',
      axes: result.axes.map(({ axisId, level, confidence, evidence, descriptorRef, note }) => ({
        axisId, level, confidence, descriptorRef: descriptorRef ?? null,
        ...(typeof note === 'string' && note.trim() ? { note: note.trim().slice(0, 200) } : {}),
        evidence: evidence.map((e) => ({
          problemId: e.problemId == null ? null : String(e.problemId), quote: e.quote.slice(0, 200),
          ...(typeof e.url === 'string' && /^https?:\/\//i.test(e.url) ? { url: e.url.slice(0, 300) } : {}),
        })),
      })),
      riasec: result.riasec && typeof result.riasec === 'object' ? result.riasec : {},
      fieldFit: Array.isArray(result.fieldFit) ? result.fieldFit.filter((f) => f && fieldById(f.fieldId)) : [],
    };
    const kept = d.kind === 'axis' ? { ...clean, axes: clean.axes.filter((a) => a.axisId === d.axisId) } : clean;
    s.assessments.push({ id: newId(s, 'as'), userId: uid, fieldId: d.fieldId, kind: d.kind, at: now, result: kept, attachments: d.attachments ?? [] });
    delete s.drafts[uid];
    s.skillPrefs[uid] ??= { targetFieldId: null, hideGraph: false };
    if (d.kind === 'full' && !s.skillPrefs[uid].targetFieldId) s.skillPrefs[uid].targetFieldId = d.fieldId;
    return OK;
  },

  setTargetField(s, { fieldId }) {
    if (!fieldById(fieldId)) return fail('not_found');
    s.skillPrefs[s.session] = { hideGraph: false, ...s.skillPrefs[s.session], targetFieldId: fieldId };
    return OK;
  },

  setHideGraph(s, { hide }) {
    s.skillPrefs[s.session] = { targetFieldId: null, ...s.skillPrefs[s.session], hideGraph: hide === true || hide === 'true' };
    return OK;
  },

  // ---------- admin (team) ----------
  adminApproveEmployer(s, { employerId }) {
    const p = personOf(s, employerId);
    if (p?.kind !== 'employer') return fail('not_found');
    p.verification = p.requestedType ?? 'individual';
    return OK;
  },

  adminSetGuardian(s, { userId, value }) {
    const p = personOf(s, userId);
    if (p?.kind !== 'user') return fail('not_found');
    p.guardianVerified = value === true || value === 'true';
    return OK;
  },

  // Add a course, or edit an existing one (same id). Up to 3 skills; summary, picture (local: URL) or removeImage.
  adminCourseSave(s, payload) {
    const { id, fieldId, title, provider, url, hours, free, mode = 'online', location = '', schedule = '', summary = '', imageUrl = '', removeImage } = payload;
    if (text(summary).length > MAX_SUMMARY) return fail('too_long');
    if (imageUrl && !isImageUrl(imageUrl)) return fail('bad_image');
    if (!Object.hasOwn(MODES, mode)) return fail('bad_mode');
    if (mode === 'onsite' && !text(location)) return fail('need_location');
    const field = fieldById(fieldId);
    if (!field) return fail('not_found');
    if (!text(title) || !text(provider)) return fail('empty');
    const link = text(url);
    if (link && link !== '#' && !/^https?:\/\/\S+$/i.test(link)) return fail('bad_url');
    const ax = axesFromForm(payload, field);
    if (!ax.ok) return fail(ax.error);
    const h = Number(hours);
    if (!(h > 0)) return fail('bad_range');
    const prev = s.courses.find((c) => c.id === id);
    const drop = removeImage === true || removeImage === 'on' || removeImage === 'true';
    const course = { id: id || newId(s, 'c-'), fieldId, title: text(title).slice(0, 120), provider: text(provider).slice(0, 80), url: link ? link.slice(0, 300) : '#',
      axes: ax.axes, hours: h, free: free === true || free === 'on' || free === 'true',
      mode, location: mode === 'onsite' ? text(location).slice(0, 120) : '', schedule: text(schedule).slice(0, 120),
      summary: text(summary), imageUrl: imageUrl || (drop ? '' : prev?.imageUrl ?? '') };
    const i = s.courses.findIndex((c) => c.id === course.id);
    if (i >= 0) s.courses[i] = course; else s.courses.push(course);
    return { ok: true, id: course.id };
  },

  adminCourseDelete(s, { id }) {
    const i = s.courses.findIndex((c) => c.id === id);
    if (i < 0) return fail('not_found');
    s.courses.splice(i, 1);
    return OK;
  },

  // Rubric lines: "label|weight|keyword1,keyword2"; weights must add up to 100.
  // Every workshop belongs to a course; the owner sets what a submission must contain and the personal time limit.
  adminWorkshopSave(s, { id: editId = '', title, track, fieldId, axes = [], courseId, courseRef = '', outcomes = '', rubric = '', deadline, timeLimitDays = 7, imageUrl = '', removeImage, ...rest }, now) {
    const existing = editId ? s.workshops.find((w) => w.id === editId) : null;
    if (editId && !existing) return fail('not_found');
    if (imageUrl && !isImageUrl(imageUrl)) return fail('bad_image');
    const dropImage = removeImage === true || removeImage === 'on' || removeImage === 'true';
    if (!s.courses.some((c) => c.id === courseId)) return fail('need_course');
    const limit = Number(timeLimitDays);
    if (!Number.isInteger(limit) || limit < 1 || limit > 60) return fail('bad_range');
    const rows = String(rubric).split('\n').map((l) => l.split('|').map((x) => x.trim())).filter((r) => r[0]);
    const parsed = rows.map(([label, weight, kws = ''], i) => ({ id: `r${i + 1}`, label, weight: Number(weight), keywords: kws.split(',').map((k) => k.trim()).filter(Boolean) }));
    if (!parsed.length || parsed.some((r) => !(r.weight > 0) || !r.keywords.length) || parsed.reduce((a, r) => a + r.weight, 0) !== 100) return fail('bad_rubric');
    const field = fieldById(fieldId);
    if (!field) return fail('not_found');
    if (!text(title) || !text(track)) return fail('empty');
    const axisList = (Array.isArray(axes) ? axes : String(axes).split(',')).map((a) => String(a).trim()).filter(Boolean);
    if (!axisList.every((a) => field.axes.some((x) => x.id === a))) return fail('not_found');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(String(deadline ?? ''))) return fail('bad_birthdate');
    if (existing) {
      Object.assign(existing, {
        title: text(title).slice(0, 120), track: text(track).slice(0, 40), courseRef: text(courseRef),
        learningOutcomes: String(outcomes).split('\n').map((o) => o.trim()).filter(Boolean),
        rubric: parsed.map((r) => ({ ...r, id: `${existing.id}${r.id}` })), fieldId, axes: axisList,
        courseId, timeLimitDays: limit, submitRules: rulesFromForm(rest),
        imageUrl: imageUrl || (dropImage ? '' : existing.imageUrl ?? ''),
      });
      const last = existing.cohorts.at(-1);
      if (last) last.deadline = `${deadline}T16:59:59Z`;
      return { ok: true, workshopId: existing.id };
    }
    const id = newId(s, 'w');
    s.workshops.push({
      id, title: text(title).slice(0, 120), track: text(track).slice(0, 40), cover: 1 + (s.workshops.length % 3), courseRef: text(courseRef),
      learningOutcomes: String(outcomes).split('\n').map((o) => o.trim()).filter(Boolean),
      rubric: parsed.map((r) => ({ ...r, id: `${id}${r.id}` })), fieldId, axes: axisList, targetLevel: 2,
      courseId, timeLimitDays: limit, ownerId: s.session, submitRules: rulesFromForm(rest), imageUrl,
      cohorts: [{ id: newId(s, 'c'), startsAt: now, deadline: `${deadline}T16:59:59Z`, sponsorEmployerId: null }],
    });
    return { ok: true, workshopId: id };
  },

  adminWorkshopClose(s, { id }, now) {
    const w = s.workshops.find((x) => x.id === id);
    if (!w) return fail('not_found');
    for (const c of w.cohorts) if (Date.parse(c.deadline) > Date.parse(now)) c.deadline = now;
    return OK;
  },

  adminProblemReview(s, { problemId, reviewed }) {
    if (!problemById(problemId)) return fail('not_found');
    if (reviewed === true || reviewed === 'true') s.problemReviews[problemId] = true; else delete s.problemReviews[problemId];
    return OK;
  },

  adminResolveJob(s, { jobId, outcome }) {
    const job = s.jobs.find((j) => j.id === jobId);
    if (!job) return fail('not_found');
    if (job.status !== 'disputed' || !['completed', 'auto_closed'].includes(outcome)) return fail('invalid_transition');
    job.status = outcome;
    job.history.push({ action: `team:${outcome}`, actorId: s.session, at: new Date().toISOString() });
    return OK;
  },

  adminResolveReview(s, { reviewId, outcome }) {
    const r = s.reviews.find((x) => x.id === reviewId);
    if (!r) return fail('not_found');
    if (!['active', 'removed'].includes(outcome)) return fail('invalid_transition');
    r.status = outcome;
    return OK;
  },

  adminAudit(s, { kind, refId, verdict, note = '' }, now) {
    if (!['grade', 'assessment'].includes(kind) || !['ok', 'wrong'].includes(verdict) || !refId) return fail('empty');
    s.audits.push({ id: newId(s, 'au'), kind, refId: String(refId), verdict, note: text(note).slice(0, 300), by: s.session, at: now });
    return OK;
  },

  // Spec §7 KPI "employer opened a portfolio": recorded when an employer opens a user's profile.
  trackView(s, { userId }, now) {
    if (!canEmploy(s, s.session, now) || personOf(s, userId)?.kind !== 'user' || userId === s.session) return fail('wrong_role');
    s.views.push({ employerId: s.session, userId, at: now });
    return OK;
  },

  readNotifications(s) {
    for (const n of s.notifications) if (n.to === s.session) n.read = true;
    return OK;
  },

  // Demo only: lets an interview show the 14-day auto-close without waiting.
  advanceDays(s, { days, fromOffset }) {
    if (fromOffset !== undefined && Number(fromOffset) !== (s.clockOffsetDays ?? 0)) return fail('stale');
    const n = Number(days);
    if (!Number.isInteger(n) || n < 1 || n > 365) return fail('invalid_days');
    s.clockOffsetDays = (s.clockOffsetDays ?? 0) + n;
    return OK;
  },
};

// Next problem for a draft: the adaptive path for a full assessment; for an axis re-check, the base problem of the
// first slot covering that axis, then its hard variant only if the base answer showed Working (2) or above.
function nextDraftProblem(d) {
  if (d.kind !== 'axis') return nextProblem(d.fieldId, d.part2)?.problemId ?? null;
  const slot = problemsFor(d.fieldId).filter((p) => p.axes.includes(d.axisId)).map((p) => p.slot).sort()[0];
  const base = problemsFor(d.fieldId).find((p) => p.slot === slot && p.variant === 'base');
  if (!d.part2.length) return base.id;
  if (d.part2.length >= 2) return null;
  const prev = d.part2[0];
  return problemById(prev.problemId).options[prev.choice].levels[d.axisId] >= 2 ? `${d.fieldId}.s${slot}.hard` : null;
}

const shift = (iso, days) => new Date(Date.parse(iso) + days * DAY).toISOString();

// Keeps derived state true for the current clock: auto-close and each person's verified flag.
function settle(s, now) {
  s.jobs = s.jobs.map((j) => tick(j, now));
  for (const id of Object.keys(s.people)) s.people[id].verified = isVerified(s, id, now);
}

function load(storage, initial, realNow) {
  try {
    const raw = storage.getItem(STORAGE_KEY);
    const s = raw ? JSON.parse(raw) : null;
    if (!isValidState(s)) return initial(realNow);
    settle(s, shift(realNow, s.clockOffsetDays ?? 0)); // throws on malformed data → seed
    return s;
  } catch {
    return initial(realNow);
  }
}

function save(storage, s) {
  try { storage.setItem(STORAGE_KEY, JSON.stringify(s)); } catch { /* storage blocked: keep working in memory */ }
}

export function createStore({ storage, now: realNow = () => new Date().toISOString(), initial = seed, persist = true }) {
  let state = persist ? load(storage, initial, realNow()) : initial(realNow());
  const now = () => shift(realNow(), state.clockOffsetDays ?? 0);
  settle(state, now());
  if (persist) save(storage, state);
  const listeners = new Set();

  return {
    getState: () => state,
    now,
    subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn); },
    hydrate(nextState) {
      const next = structuredClone(nextState);
      next.drafts = state.drafts ?? {};
      settle(next, now());
      state = next;
      if (persist) save(storage, state);
      for (const fn of listeners) fn(state);
      return OK;
    },
    dispatch(action) {
      const type = action?.type;
      if (typeof type !== 'string' || !Object.hasOwn(HANDLERS, type)) return fail('unknown_action');
      if (state.session === null && !PUBLIC.has(type)) return fail('signed_out');
      if (type.startsWith('admin') && !isAdmin(state.people[state.session])) return fail('wrong_role');
      const draft = structuredClone(state);
      const result = HANDLERS[type](draft, action, now());
      if (!result.ok) return result;
      settle(draft, shift(realNow(), draft.clockOffsetDays ?? 0));
      state = draft;
      if (persist) save(storage, state);
      for (const fn of listeners) fn(state);
      return result;
    },
  };
}

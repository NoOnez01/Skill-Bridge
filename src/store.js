// App state: gated actions over the pure domain modules, persisted to localStorage.

import { eligibility, localDate } from './domain/age.js';
import { createJob, applyAction, tick } from './domain/hire.js';
import { addVersion, gradeLatest } from './domain/workshop.js';
import { seed, SCHEMA_VERSION } from './data/seed.js';

export const STORAGE_KEY = 'skillbridge-proto-v1';

const fail = (error) => ({ ok: false, error });
const OK = { ok: true };

export const actorId = (state) => state.actingAs[state.role];
export const today = (now) => localDate(now);
export const userEligibility = (state, userId, now) => eligibility(state.people[userId], today(now));
export const isBlocked = (state, a, b) =>
  state.blocks.some(([x, y]) => (x === a && y === b) || (x === b && y === a));

const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const LISTS = ['workshops', 'submissions', 'jobs', 'reviews', 'chats', 'notifications', 'blocks', 'reports'];

// Saved state from another version, or hand-edited/corrupt data, is discarded rather than half-used.
function isValidState(state) {
  return isObj(state)
    && state.version === SCHEMA_VERSION
    && isObj(state.people) && isObj(state.actingAs)
    && Object.hasOwn(state.people, state.actingAs.user ?? '') && Object.hasOwn(state.people, state.actingAs.employer ?? '')
    && LISTS.every((k) => Array.isArray(state[k]));
}

function load(storage, initial, now) {
  try {
    const raw = storage.getItem(STORAGE_KEY);
    const state = raw ? JSON.parse(raw) : null;
    if (!isValidState(state)) return initial(now);
    state.jobs = state.jobs.map((j) => tick(j, now)); // throws on malformed jobs → seed
    return state;
  } catch {
    return initial(now);
  }
}

function save(storage, state) {
  try {
    storage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Storage blocked or full: the prototype keeps working in memory.
  }
}

const newId = (state, prefix) => {
  const id = `${prefix}${state.nextId}-${Date.now().toString(36)}`;
  state.nextId += 1;
  return id;
};

// Each handler gets a draft clone of the state and either mutates it and returns OK, or returns a failure.
const handlers = {
  setRole(s, { role }) {
    if (!(role in s.actingAs)) return fail('unknown_role');
    s.role = role;
    return OK;
  },

  setActingAs(s, { role, id }) {
    if (s.people[id]?.kind !== role) return fail('unknown_person');
    s.actingAs[role] = id;
    return OK;
  },

  submitVersion(s, { workshopId, cohortId, text }, now) {
    const me = actorId(s);
    if (s.role !== 'user') return fail('wrong_role');
    if (!userEligibility(s, me, now).canWorkshop) return fail('not_eligible');
    const workshop = s.workshops.find((w) => w.id === workshopId);
    const cohort = workshop?.cohorts.find((c) => c.id === cohortId);
    if (!cohort) return fail('not_found');
    if (Date.parse(now) > Date.parse(cohort.deadline)) return fail('deadline_passed');
    if (!String(text ?? '').trim()) return fail('empty');
    let sub = s.submissions.find((x) => x.userId === me && x.workshopId === workshopId && x.cohortId === cohortId);
    if (!sub) {
      sub = { id: newId(s, 's'), workshopId, cohortId, userId: me, versions: [], grades: [] };
      s.submissions.push(sub);
    }
    Object.assign(sub, addVersion(sub, String(text), now));
    return OK;
  },

  requestGrade(s, { submissionId }, now) {
    const sub = s.submissions.find((x) => x.id === submissionId);
    if (!sub) return fail('not_found');
    if (s.role !== 'user' || sub.userId !== actorId(s)) return fail('wrong_role');
    const r = gradeLatest(sub, s.workshops.find((w) => w.id === sub.workshopId), now);
    if (!r.ok) return r;
    Object.assign(sub, r.sub);
    return OK;
  },

  hire(s, { userId, title }, now) {
    const me = actorId(s);
    if (s.role !== 'employer') return fail('wrong_role');
    if (!s.people[me].verified) return fail('employer_unverified');
    if (s.people[userId]?.kind !== 'user') return fail('not_found');
    if (!userEligibility(s, userId, now).canAcceptJobs) return fail('not_eligible');
    if (isBlocked(s, me, userId)) return fail('blocked');
    if (!String(title ?? '').trim()) return fail('empty');
    const job = createJob({ id: newId(s, 'j'), employerId: me, userId, title: String(title).trim() }, now);
    s.jobs.push(job);
    return { ok: true, jobId: job.id };
  },

  // `from` is the status the button was rendered for, so a double-click can't fire the next step.
  jobAction(s, { jobId, action, from }, now) {
    const i = s.jobs.findIndex((j) => j.id === jobId);
    if (i < 0) return fail('not_found');
    const job = s.jobs[i];
    if (from !== undefined && from !== job.status) return fail('stale');
    const me = actorId(s);
    const r = applyAction(job, action, me, now);
    if (!r.ok) return r;
    s.jobs[i] = r.job;
    if (action === 'accept' && userEligibility(s, me, now).needsGuardian) {
      s.notifications.push({ to: `guardian:${me}`, text: `ผู้ใช้ตกลงรับงาน: ${job.title}`, at: now });
    }
    return OK;
  },

  startChat(s, { userId }, now) {
    const me = actorId(s);
    if (s.role !== 'employer') return fail('wrong_role');
    if (!s.people[me].verified) return fail('employer_unverified');
    if (s.people[userId]?.kind !== 'user') return fail('not_found');
    if (!userEligibility(s, userId, now).canChat) return fail('not_eligible');
    if (isBlocked(s, me, userId)) return fail('blocked');
    let chat = s.chats.find((c) => c.employerId === me && c.userId === userId);
    if (!chat) {
      chat = { id: newId(s, 'ch'), employerId: me, userId, messages: [] };
      s.chats.push(chat);
    }
    return { ok: true, chatId: chat.id };
  },

  sendMessage(s, { chatId, text }, now) {
    const chat = s.chats.find((c) => c.id === chatId);
    if (!chat) return fail('not_found');
    const me = actorId(s);
    if (me !== chat.employerId && me !== chat.userId) return fail('wrong_role');
    if (isBlocked(s, chat.employerId, chat.userId)) return fail('blocked');
    if (!String(text ?? '').trim()) return fail('empty');
    chat.messages.push({ fromId: me, text: String(text), at: now });
    return OK;
  },

  review(s, { jobId, answers }, now) {
    const job = s.jobs.find((j) => j.id === jobId);
    if (!job) return fail('not_found');
    const me = actorId(s);
    if (me !== job.employerId && me !== job.userId) return fail('wrong_role');
    if (job.status !== 'completed') return fail('not_completed');
    if (s.reviews.some((r) => r.jobId === jobId && r.fromId === me)) return fail('already_reviewed');
    const toId = me === job.employerId ? job.userId : job.employerId;
    const clean = {
      rehire: Boolean(answers?.rehire), onTime: Boolean(answers?.onTime), asAgreed: Boolean(answers?.asAgreed),
    };
    s.reviews.push({ id: newId(s, 'r'), jobId, fromId: me, toId, answers: clean, status: 'active', at: now });
    return OK;
  },

  disputeReview(s, { reviewId }) {
    const review = s.reviews.find((r) => r.id === reviewId);
    if (!review) return fail('not_found');
    const me = actorId(s);
    if (me !== review.fromId && me !== review.toId) return fail('wrong_role');
    review.status = 'disputed';
    return OK;
  },

  report(s, { targetId, chatId, messageIndexes = [] }, now) {
    const me = actorId(s);
    let messages = [];
    if (chatId) {
      const chat = s.chats.find((c) => c.id === chatId);
      if (!chat) return fail('not_found');
      if (me !== chat.employerId && me !== chat.userId) return fail('wrong_role');
      messages = messageIndexes.map((i) => chat.messages[i]).filter(Boolean).map((m) => ({ ...m }));
    }
    if (!s.people[targetId]) return fail('not_found');
    s.reports.push({ byId: me, targetId, chatId: chatId ?? null, messages, at: now });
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

  block(s, { otherId }) {
    const me = actorId(s);
    if (!s.people[otherId] || otherId === me) return fail('not_found');
    if (!isBlocked(s, me, otherId)) s.blocks.push([me, otherId]);
    return OK;
  },
};

const tickAll = (state, now) => {
  state.jobs = state.jobs.map((j) => tick(j, now));
};

const shiftDays = (iso, days) => new Date(Date.parse(iso) + days * 86_400_000).toISOString();

export function createStore({ storage, now: realNow = () => new Date().toISOString(), initial = seed }) {
  let state = load(storage, initial, realNow());
  const now = () => shiftDays(realNow(), state.clockOffsetDays ?? 0);
  tickAll(state, now());
  save(storage, state);
  const listeners = new Set();

  return {
    getState: () => state,
    now,
    subscribe(fn) {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
    dispatch(action) {
      const handler = handlers[action?.type];
      if (!handler) return fail('unknown_action');
      const t = now();
      const draft = structuredClone(state);
      const result = handler(draft, action, t);
      if (!result.ok) return result;
      tickAll(draft, shiftDays(realNow(), draft.clockOffsetDays ?? 0));
      state = draft;
      save(storage, state);
      for (const fn of listeners) fn(state);
      return result;
    },
  };
}

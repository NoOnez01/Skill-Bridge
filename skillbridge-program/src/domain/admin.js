// Admin helpers (pure): who is an admin, and the pilot KPIs from spec §7.

import { eligibility, localDate } from './age.js';
import { isComplete } from './workshop.js';

export const isAdmin = (person) => Boolean(person && (person.kind === 'admin' || person.admin === true));

const HIRED = new Set(['accepted', 'submitted', 'closed', 'completed', 'auto_closed', 'disputed']);

export function kpis(state, now = new Date().toISOString()) {
  const people = Object.values(state.people);
  const cohortOf = (s) => state.workshops.find((w) => w.id === s.workshopId)?.cohorts.find((c) => c.id === s.cohortId);
  return {
    portfoliosCompleted: state.submissions.filter((s) => { const c = cohortOf(s); return c && isComplete(s, c); }).length,
    employerViews: (state.views ?? []).length,
    chatsStarted: state.kpiChatsCount ?? state.chats.length,
    hiresConfirmed: state.jobs.filter((j) => HIRED.has(j.status)).length,
    users: people.filter((p) => p.kind === 'user').length,
    employers: people.filter((p) => p.kind === 'employer').length,
    pendingEmployers: people.filter((p) => p.kind === 'employer' && p.verification === 'pending').length,
    guardianPending: people.filter((p) => p.kind === 'user' && !p.guardianVerified
      && eligibility({ birthDate: p.birthDate, ageGroup: p.ageGroup, guardianVerified: false }, localDate(now)).needsGuardian).length,
    openDisputes: state.jobs.filter((j) => j.status === 'disputed').length + state.reviews.filter((r) => r.status === 'disputed').length,
    reports: state.reports.length,
    assessments: (state.assessments ?? []).length,
  };
}

// Workshops from spec §3: append-only versions as proof of own work, mock AI grading on a public rubric,
// cohorts with deadlines, sponsor-company priority.

import { gradableText } from './course.js';

export const FREE_GRADES = 3;

export function addVersion(sub, text, now) {
  return { ...sub, versions: [...sub.versions, { text, at: now }] };
}

// Deterministic stand-in for the AI grader. Substring match because Thai has no spaces between words.
export function gradeText(workshop, text) {
  const haystack = text.toLowerCase();
  const criteria = workshop.rubric.map(({ id, weight, keywords }) => {
    const found = [...new Set(keywords)].filter((k) => haystack.includes(k.toLowerCase()));
    return {
      id,
      score: Math.round((weight * found.length) / keywords.length),
      reason: `พบประเด็น ${found.length} จาก ${keywords.length} ข้อ: ${found.join(', ') || '-'}`,
    };
  });
  return { total: criteria.reduce((sum, c) => sum + c.score, 0), criteria };
}

export const gradesRemaining = (sub) => Math.max(0, FREE_GRADES - sub.grades.length);

export function gradeLatest(sub, workshop, now) {
  if (sub.versions.length === 0) return { ok: false, error: 'no_version' };
  const versionIndex = sub.versions.length - 1;
  if (sub.grades.some((g) => g.versionIndex === versionIndex)) return { ok: false, error: 'already_graded' };
  if (gradesRemaining(sub) === 0) return { ok: false, error: 'limit_reached' };
  const grade = { versionIndex, ...gradeText(workshop, gradableText(sub.versions[versionIndex])), at: now };
  return { ok: true, sub: { ...sub, grades: [...sub.grades, grade] } };
}

export function isComplete(sub, cohort) {
  return sub.grades.some((g) => Date.parse(sub.versions[g.versionIndex].at) <= Date.parse(cohort.deadline));
}

export function bestGrade(sub) {
  return sub.grades.length === 0 ? null : Math.max(...sub.grades.map((g) => g.total));
}

export function sponsorPriority(employerId, { workshops, submissions }) {
  const cohorts = new Map();
  for (const w of workshops) {
    for (const c of w.cohorts) if (c.sponsorEmployerId === employerId) cohorts.set(c.id, c);
  }
  return submissions
    .filter((s) => cohorts.has(s.cohortId) && isComplete(s, cohorts.get(s.cohortId)))
    .sort((a, b) => bestGrade(b) - bestGrade(a))
    .map((s) => s.userId)
    .filter((id, i, all) => all.indexOf(id) === i);
}

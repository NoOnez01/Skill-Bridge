// Company talent search over completed workshop work.

import { eligibility, localDate } from './age.js';
import { bestGrade, isComplete, sponsorPriority } from './workshop.js';
import { computeCredit } from './credit.js';

const completed = (state, userId) =>
  state.submissions
    .filter((s) => s.userId === userId)
    .map((s) => ({ s, w: state.workshops.find((w) => w.id === s.workshopId) }))
    .filter(({ s, w }) => w && isComplete(s, w.cohorts.find((c) => c.id === s.cohortId) ?? { deadline: '' }));

export function searchTalent(state, { query = '', track = '', minScore = 0 } = {}, now) {
  const q = String(query).trim().toLowerCase();
  const min = Number(minScore) || 0;
  const employerId = state.role === 'employer' ? state.actingAs.employer : null;
  const priority = new Set(employerId ? sponsorPriority(employerId, state) : []);

  return Object.values(state.people)
    .filter((p) => p.kind === 'user' && eligibility(p, localDate(now)).canUse)
    .map((p) => {
      const work = completed(state, p.id);
      const scores = work.map(({ s }) => bestGrade(s));
      const credit = computeCredit(p.id, state);
      return {
        userId: p.id,
        name: p.name,
        tracks: [...new Set(work.map(({ w }) => w.track))],
        titles: work.map(({ w }) => w.title),
        bestScore: scores.length ? Math.max(...scores) : null,
        isNew: credit.isNew,
        credit: credit.score,
        sponsorPriority: priority.has(p.id),
      };
    })
    .filter((r) => !track || r.tracks.includes(track))
    .filter((r) => min === 0 || (r.bestScore ?? -1) >= min)
    .filter((r) => !q || [r.name, ...r.titles].some((t) => t.toLowerCase().includes(q)))
    .sort((a, b) => (b.sponsorPriority - a.sponsorPriority) || ((b.bestScore ?? -1) - (a.bestScore ?? -1)));
}

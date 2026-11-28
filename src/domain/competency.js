// Work-based skill profile (pure): finished workshops → levels on the skill axes each workshop trains.
// The rubric score of the best graded version maps to a level; an axis keeps its highest level and lists its sources.

import { isComplete, bestGrade } from './workshop.js';
import { fieldById, LEVEL_TH } from '../data/skills/fields.js';

export const levelFromScore = (score) => (score >= 85 ? 3 : score >= 60 ? 2 : score >= 30 ? 1 : 0);

export function competencies(state, userId) {
  const byAxis = new Map();
  for (const s of state.submissions ?? []) {
    if (s.userId !== userId) continue;
    const w = state.workshops.find((x) => x.id === s.workshopId);
    const c = w?.cohorts.find((x) => x.id === s.cohortId);
    if (!w || !c || !isComplete(s, c)) continue;
    const score = bestGrade(s) ?? 0;
    const field = fieldById(w.fieldId);
    for (const axisId of w.axes ?? []) {
      const axis = field?.axes.find((a) => a.id === axisId);
      if (!axis) continue;
      const cur = byAxis.get(axisId) ?? { axisId, fieldId: field.id, fieldName: field.name, name: axis.name, level: 0, score: 0, sources: [] };
      cur.sources.push({ workshopId: w.id, title: w.title, score });
      if (score > cur.score) { cur.score = score; cur.level = levelFromScore(score); }
      byAxis.set(axisId, cur);
    }
  }
  return [...byAxis.values()].map((x) => ({ ...x, levelName: LEVEL_TH[x.level] })).sort((a, b) => b.score - a.score);
}

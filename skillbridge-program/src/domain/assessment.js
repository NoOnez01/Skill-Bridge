// Skill assessment rules (pure): RIASEC interests, career-field fit, adaptive problem order, the mock assessor,
// per-field skill records, gaps, recommendations and the monthly quota.

import { FIELDS, fieldById } from '../data/skills/fields.js';
import { PART1_ITEMS } from '../data/skills/part1.js';
import { problemsFor, problemById } from '../data/skills/problems.js';

const LETTERS = ['R', 'I', 'A', 'S', 'E', 'C'];
const LETTER_TH = { R: 'ลงมือทำ', I: 'คิดวิเคราะห์', A: 'สร้างสรรค์', S: 'ช่วยเหลือผู้คน', E: 'โน้มน้าวและนำ', C: 'จัดระบบ' };

export function riasecScores(part1) {
  const total = Object.fromEntries(LETTERS.map((k) => [k, 0]));
  for (const { itemId, choice } of part1) {
    const opt = PART1_ITEMS.find((i) => i.id === itemId)?.options[choice];
    for (const [k, v] of Object.entries(opt?.riasec ?? {})) total[k] += v;
  }
  const max = Math.max(...Object.values(total));
  return Object.fromEntries(LETTERS.map((k) => [k, max ? total[k] / max : 0]));
}

export function fieldFit(riasec, fields = FIELDS, n = 3) {
  const top = [...LETTERS].sort((a, b) => riasec[b] - riasec[a]).slice(0, 2);
  const reason = `คุณชอบ${LETTER_TH[top[0]]} (${top[0]}) และ${LETTER_TH[top[1]]} (${top[1]}) ซึ่งตรงกับสายนี้`;
  return fields
    .map((f) => ({ fieldId: f.id, score: 1 - LETTERS.reduce((s, k) => s + Math.abs(riasec[k] - f.riasec[k]), 0) / LETTERS.length, reason }))
    .sort((a, b) => b.score - a.score)
    .slice(0, n);
}

const optionMean = (problem, choice) => {
  const levels = Object.values(problem.options[choice]?.levels ?? {});
  return levels.length ? levels.reduce((a, b) => a + b, 0) / levels.length : 0;
};

export function nextProblem(fieldId, part2) {
  const slot = part2.length + 1;
  if (slot > 3) return null;
  let variant = 'base';
  if (part2.length) {
    const prev = part2[part2.length - 1];
    if (optionMean(problemById(prev.problemId), prev.choice) >= 2) variant = 'hard';
  }
  const p = problemsFor(fieldId).find((x) => x.slot === slot && x.variant === variant);
  return p ? { problemId: p.id } : null;
}

const hasKeyword = (reason, words) => {
  const r = reason.toLowerCase();
  return words.some((w) => r.includes(w.toLowerCase()));
};

export function mockAssess({ fieldId, part1 = [], part2 = [] }) {
  const field = fieldById(fieldId);
  const byAxis = new Map(field.axes.map((a) => [a.id, []]));
  for (const ans of part2) {
    const p = problemById(ans.problemId);
    if (!p || p.fieldId !== fieldId) continue;
    const opt = p.options[ans.choice];
    if (!opt) continue;
    const reason = String(ans.reason ?? '').trim();
    for (const axisId of p.axes) {
      const level = Math.min(4, opt.levels[axisId] + (reason && hasKeyword(reason, p.keywords[axisId]) ? 1 : 0));
      byAxis.get(axisId)?.push({ level, problemId: p.id, quote: reason ? reason.slice(0, 200) : `เลือก: ${opt.label}` });
    }
  }
  const axes = field.axes.map(({ id }) => {
    const hits = byAxis.get(id);
    if (!hits.length) return { axisId: id, level: null, confidence: 'low', evidence: [], descriptorRef: null };
    const levels = hits.map((h) => h.level);
    const level = Math.round(levels.reduce((a, b) => a + b, 0) / levels.length);
    const agree = hits.length >= 2 && Math.max(...levels) - Math.min(...levels) <= 1;
    return {
      axisId: id, level, confidence: agree ? 'mid' : 'low',
      evidence: hits.map(({ problemId, quote }) => ({ problemId, quote })),
      descriptorRef: `${id}#${level}`,
    };
  });
  const riasec = riasecScores(part1);
  return { fieldId, axes, riasec, fieldFit: fieldFit(riasec) };
}

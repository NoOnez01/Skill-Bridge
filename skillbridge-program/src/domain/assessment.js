// Skill assessment rules (pure): RIASEC interests, career-field fit, adaptive problem order, the mock assessor,
// per-field skill records, gaps, recommendations and the monthly quota.

import { FIELDS, LEVELS, fieldById } from '../data/skills/fields.js';
import { COURSES } from '../data/skills/courses.js';
import { bestGrade } from './workshop.js';
import { localDate } from './age.js';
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

// A keyword counts only when it isn't negated just before it ("ไม่เคยใช้ git", "never used git").
const NEGATION = /(ไม่|never|not |no |don't|didn't)[^.!?\n]{0,12}$/;
const hasKeyword = (reason, words) => {
  const r = reason.toLowerCase();
  return words.some((w) => {
    const k = w.toLowerCase();
    for (let i = r.indexOf(k); i !== -1; i = r.indexOf(k, i + 1)) {
      if (!NEGATION.test(r.slice(Math.max(0, i - 16), i))) return true;
    }
    return false;
  });
};

export function mockAssess({ fieldId, part1 = [], part2 = [], attachments = [] }) {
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
  // Attached past work can't be checked by the mock, so it is evidence only: it raises confidence on axes that were
  // already measured (never above mid) and leaves the level alone.
  for (const work of attachments) {
    for (const axisId of work.axes ?? []) {
      const a = axes.find((x) => x.axisId === axisId);
      if (!a || a.level === null) continue;
      a.evidence.push({ problemId: null, quote: `แนบงาน: ${work.title}`, url: work.url });
      a.confidence = 'mid';
    }
  }
  const riasec = riasecScores(part1);
  return { fieldId, axes, riasec, fieldFit: fieldFit(riasec) };
}

// ---------- per-field skill record ----------
const RANK = { low: 0, mid: 1, high: 2 };

// Latest full assessment for the field, then later axis re-checks, then workshop evidence (which never lowers a level).
export function axisRecord(fieldId, assessments, workshopEvidence = []) {
  const field = fieldById(fieldId);
  const mine = assessments.filter((a) => a.fieldId === fieldId).sort((a, b) => Date.parse(a.at) - Date.parse(b.at));
  const latestFull = mine.filter((a) => a.kind === 'full').at(-1);
  const rec = Object.fromEntries(field.axes.map((ax) => [ax.id, { level: null, confidence: 'low', evidence: [], sources: [], rechecks: [] }]));
  for (const a of latestFull?.result.axes ?? []) {
    if (!Object.hasOwn(rec, a.axisId) || a.level === null) continue;
    Object.assign(rec[a.axisId], { level: a.level, confidence: a.confidence === 'mid' ? 'mid' : 'low', evidence: [...a.evidence], sources: ['assessment'] });
  }
  for (const chk of mine.filter((a) => a.kind === 'axis' && (!latestFull || Date.parse(a.at) > Date.parse(latestFull.at)))) {
    for (const a of chk.result.axes) {
      const r = Object.hasOwn(rec, a.axisId) ? rec[a.axisId] : null;
      if (!r || a.level === null) continue;
      r.level = a.level;
      r.evidence.push(...a.evidence);
      r.rechecks.push(a.level);
      if (!r.sources.includes('recheck')) r.sources.push('recheck');
      const last2 = r.rechecks.slice(-2);
      if (last2.length === 2 && Math.abs(last2[0] - last2[1]) <= 1) r.confidence = 'high';
    }
  }
  for (const { axisId, bestGrade: grade, targetLevel } of workshopEvidence) {
    const r = Object.hasOwn(rec, axisId) ? rec[axisId] : null;
    if (!r || r.level === null || grade < 60) continue;
    r.confidence = 'high';
    if (grade >= 80 && r.level < targetLevel) r.level += 1;
    if (!r.sources.includes('workshop')) r.sources.push('workshop');
  }
  for (const r of Object.values(rec)) delete r.rechecks;
  return rec;
}

export function workshopEvidenceFor(state, userId, fieldId) {
  const out = [];
  for (const w of state.workshops.filter((x) => x.fieldId === fieldId)) {
    const grades = state.submissions.filter((s) => s.userId === userId && s.workshopId === w.id).map(bestGrade).filter((g) => g !== null);
    if (!grades.length) continue;
    for (const axisId of w.axes ?? []) out.push({ axisId, bestGrade: Math.max(...grades), targetLevel: w.targetLevel ?? 2 });
  }
  return out;
}

export function isPreliminary(record) {
  const measured = Object.values(record).filter((r) => r.level !== null);
  if (!measured.length) return true;
  const high = measured.some((r) => r.confidence === 'high');
  const midPlus = measured.filter((r) => RANK[r.confidence] >= 1).length;
  return !(high && midPlus > measured.length / 2);
}

export function gaps(record, field) {
  return field.axes
    .filter((a) => record[a.id]?.level !== null && record[a.id]?.level !== undefined && a.aim > record[a.id].level)
    .map((a) => ({ axisId: a.id, current: record[a.id].level, aim: a.aim, gap: a.aim - record[a.id].level }))
    .sort((x, y) => y.gap - x.gap);
}

export function recommend(record, field, courses = COURSES, workshops = []) {
  return gaps(record, field).slice(0, 3).map(({ axisId, current, aim }) => {
    const axis = field.axes.find((a) => a.id === axisId);
    const why = `ปิดช่องว่าง ${axis.name}: ${LEVELS[current]} → ${LEVELS[aim]}`;
    const cs = courses
      .filter((c) => c.axes.some((a) => a.axisId === axisId && a.from <= current && current < a.to))
      .slice(0, 2)
      .map((c) => ({ kind: 'course', id: c.id, title: c.title, provider: c.provider, why }));
    const ws = workshops.filter((w) => (w.axes ?? []).includes(axisId)).map((w) => ({ kind: 'workshop', id: w.id, title: w.title, why }));
    return { axisId, items: [...cs, ...ws] };
  });
}

export const FULL_PER_MONTH = 3;
export const AXIS_PER_MONTH = 5;

export function quota(assessments, userId, now) {
  const month = localDate(now).slice(0, 7);
  const mine = assessments.filter((a) => a.userId === userId && localDate(a.at).slice(0, 7) === month);
  return {
    fullLeft: Math.max(0, FULL_PER_MONTH - mine.filter((a) => a.kind === 'full').length),
    axisLeft: Math.max(0, AXIS_PER_MONTH - mine.filter((a) => a.kind === 'axis').length),
  };
}

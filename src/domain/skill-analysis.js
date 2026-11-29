// Skill analysis (pure): turns the per-axis record (axisRecord) into plain-language results — where each skill is now,
// what that level means, how far it is from the field's aim, and what the next level asks for.

import { LEVELS, LEVEL_TH } from '../data/skills/fields.js';

export function analyzeSkills(rec, field) {
  const axes = field.axes.map((a) => {
    const r = rec[a.id] ?? { level: null, confidence: 'low' };
    if (r.level === null) {
      return { axisId: a.id, name: a.name, level: null, aim: a.aim, gap: null, status: 'unmeasured', confidence: r.confidence,
        label: 'ยังไม่ได้วัด', now: null, next: a.descriptors[0] ?? null, aimLabel: `${LEVELS[a.aim]} (${LEVEL_TH[a.aim]})` };
    }
    const gap = Math.max(0, a.aim - r.level);
    return {
      axisId: a.id, name: a.name, level: r.level, aim: a.aim, gap, confidence: r.confidence,
      status: r.level > a.aim ? 'above' : gap === 0 ? 'reached' : gap === 1 ? 'close' : 'far',
      label: `${LEVELS[r.level]} (${LEVEL_TH[r.level]})`,
      aimLabel: `${LEVELS[a.aim]} (${LEVEL_TH[a.aim]})`,
      now: a.descriptors[r.level] ?? null,
      next: r.level < LEVELS.length - 1 ? a.descriptors[r.level + 1] ?? null : null,
    };
  });
  const measured = axes.filter((x) => x.level !== null);
  const byLevel = [...measured].sort((x, y) => y.level - x.level || x.gap - y.gap);
  const strengths = byLevel.filter((x) => x.status === 'reached' || x.status === 'above' || x.level >= 2).slice(0, 2);
  const focus = [...measured].filter((x) => x.gap > 0).sort((x, y) => y.gap - x.gap).slice(0, 2);
  const avg = measured.length ? measured.reduce((s, x) => s + x.level, 0) / measured.length : null;
  return {
    axes,
    measured: measured.length,
    reached: measured.filter((x) => x.gap === 0).length,
    overall: avg === null ? null : { level: Math.round(avg), label: `${LEVELS[Math.round(avg)]} (${LEVEL_TH[Math.round(avg)]})` },
    strengths,
    focus,
    unmeasured: axes.filter((x) => x.level === null),
  };
}

export const STATUS_TH = {
  above: 'เกินเป้าหมาย',
  reached: 'ถึงเป้าหมายแล้ว',
  close: 'อีก 1 ระดับถึงเป้า',
  far: 'ยังห่างเป้าหมาย',
  unmeasured: 'ยังไม่ได้วัด',
};

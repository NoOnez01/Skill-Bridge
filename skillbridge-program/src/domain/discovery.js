// Career discovery (pure): indirect story answers + open text → RIASEC profile, career fit, avatar, and
// hybrid workshop recommendations. analyzeOpenText is the mock NLP; a real LLM can replace it with the same output.

import { SCENARIOS, OPEN_PROMPTS, LEXICON } from '../data/discovery.js';
import { fieldFit } from './assessment.js';
import { fieldById } from '../data/skills/fields.js';
import { avatarSpec } from './avatar.js';
import { isComplete } from './workshop.js';

export const LETTERS = ['R', 'I', 'A', 'S', 'E', 'C'];
export const LETTER_TH = { R: 'ลงมือทำ', I: 'คิดวิเคราะห์', A: 'สร้างสรรค์', S: 'ช่วยเหลือผู้คน', E: 'โน้มน้าวและนำ', C: 'จัดระบบ' };
const zero = () => Object.fromEntries(LETTERS.map((k) => [k, 0]));
const NEGATION = /(ไม่|ไม่ค่อย|เกลียด|never|not |don't|hate)[^.!?\n]{0,10}$/i;

// Each answer is { itemId, choice }. Returns raw sums per letter.
export function scoreScenarios(answers) {
  const total = zero();
  for (const { itemId, choice } of answers ?? []) {
    const opt = SCENARIOS.find((s) => s.id === itemId)?.options[Number(choice)];
    for (const [k, v] of Object.entries(opt?.riasec ?? {})) total[k] += v;
  }
  return total;
}

// Mock NLP: lexicon hits per letter, skipping negated mentions ("ไม่ชอบวาด"). Returns weights and the phrases found.
export function analyzeOpenText(text) {
  const t = String(text ?? '').toLowerCase().slice(0, 1000);
  const weights = zero();
  const hits = [];
  for (const k of LETTERS) {
    for (const word of LEXICON[k]) {
      const w = word.toLowerCase();
      for (let i = t.indexOf(w); i !== -1; i = t.indexOf(w, i + 1)) {
        if (NEGATION.test(t.slice(Math.max(0, i - 14), i))) continue;
        weights[k] += 1;
        hits.push({ letter: k, word });
        break;
      }
    }
  }
  return { weights, hits };
}

const normalise = (sums) => {
  const max = Math.max(...Object.values(sums));
  return Object.fromEntries(LETTERS.map((k) => [k, max ? Math.round((sums[k] / max) * 100) / 100 : 0]));
};

// Form fields (d1…d8 radio values, o1/o2 text) or an explicit { answers, texts } → { answers, texts }.
export function discoveryInput(payload = {}) {
  const answers = Array.isArray(payload.answers)
    ? payload.answers.map((a) => ({ itemId: String(a?.itemId ?? ''), choice: Number(a?.choice) }))
    : SCENARIOS.filter((s) => payload[s.id] !== undefined && payload[s.id] !== '').map((s) => ({ itemId: s.id, choice: Number(payload[s.id]) }));
  const texts = payload.texts ?? Object.fromEntries(OPEN_PROMPTS.map((p) => [p.id, String(payload[p.id] ?? '')]));
  return { answers, texts };
}

export const discoveryComplete = (answers) =>
  SCENARIOS.every((s) => (answers ?? []).some((a) => a.itemId === s.id && s.options[Number(a.choice)]));

// Story answers carry most of the signal; open text adds up to half a point per keyword (capped per letter).
export function discoveryProfile({ answers = [], texts = {} }) {
  const sums = scoreScenarios(answers);
  const keywords = [];
  for (const p of OPEN_PROMPTS) {
    const { weights, hits } = analyzeOpenText(texts[p.id]);
    for (const k of LETTERS) sums[k] += Math.min(1.5, weights[k] * 0.5);
    keywords.push(...hits);
  }
  const riasec = normalise(sums);
  const top = [...LETTERS].sort((a, b) => riasec[b] - riasec[a] || LETTERS.indexOf(a) - LETTERS.indexOf(b));
  return {
    riasec,
    top: top.slice(0, 2),
    fit: fieldFit(riasec).map(({ fieldId, score }) => ({ fieldId, score: Math.round(score * 100) / 100 })),
    keywords: [...new Map(keywords.map((h) => [`${h.letter}:${h.word}`, h])).values()].slice(0, 12),
    avatar: avatarSpec(riasec),
  };
}

export function cosine(a, b) {
  let dot = 0; let na = 0; let nb = 0;
  for (const k of LETTERS) { dot += (a[k] ?? 0) * (b[k] ?? 0); na += (a[k] ?? 0) ** 2; nb += (b[k] ?? 0) ** 2; }
  return na && nb ? dot / Math.sqrt(na * nb) : 0;
}

// Hybrid recommender: content (how well the workshop's career field fits this profile, 70%) +
// collaborative (how similar this person is to others who finished the workshop, 30%).
export function recommendWorkshops(state, userId, profile, n = 3) {
  const latest = new Map();
  for (const d of state.discoveries ?? []) latest.set(d.userId, d);
  return state.workshops
    .filter((w) => !(state.submissions ?? []).some((s) => s.userId === userId && s.workshopId === w.id))
    .map((w) => {
      const field = fieldById(w.fieldId);
      const content = field ? cosine(profile.riasec, field.riasec) : 0;
      const finishers = (state.submissions ?? [])
        .filter((s) => s.workshopId === w.id && s.userId !== userId)
        .filter((s) => { const c = w.cohorts.find((x) => x.id === s.cohortId); return c && isComplete(s, c); })
        .map((s) => latest.get(s.userId))
        .filter(Boolean);
      const similar = finishers.map((d) => cosine(profile.riasec, d.riasec));
      const collab = similar.length ? similar.reduce((a, b) => a + b, 0) / similar.length : 0;
      const score = similar.length ? 0.7 * content + 0.3 * collab : content;
      const reasons = [field ? `เข้ากับสาย${field.name} ${Math.round(content * 100)}%` : null,
        similar.length ? `คนที่บุคลิกคล้ายคุณทำจบแล้ว ${similar.length} คน` : null].filter(Boolean);
      return { workshopId: w.id, score: Math.round(score * 100) / 100, reasons };
    })
    .sort((a, b) => b.score - a.score)
    .slice(0, n);
}

// Shape check for rows coming back from the database (or a future LLM).
export const isDiscoveryRow = (d) => Boolean(d) && typeof d === 'object' && typeof d.userId === 'string'
  && d.riasec && LETTERS.every((k) => typeof d.riasec[k] === 'number' && d.riasec[k] >= 0 && d.riasec[k] <= 1);

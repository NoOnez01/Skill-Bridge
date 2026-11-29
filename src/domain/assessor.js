// One assessor contract, three modes. 'mock' runs the deterministic rules in assessment.js; 'real' calls the
// Supabase Edge Function `assess-skills` (Claude by default, or any OpenAI-compatible model) and expects the same
// AssessmentResult back; 'auto' tries the AI first and falls back to the mock when it isn't set up or fails.
// The AI judges only the axes: RIASEC and field fit are always computed here, so they stay deterministic.

import { mockAssess, riasecScores, fieldFit } from './assessment.js';
import { fieldById } from '../data/skills/fields.js';
import { problemById } from '../data/skills/problems.js';

const CONFIDENCE = new Set(['low', 'mid', 'high']);

export function isAssessmentResult(x) {
  if (!x || typeof x !== 'object' || typeof x.fieldId !== 'string' || !Array.isArray(x.axes)) return false;
  return x.axes.every((a) => a && typeof a.axisId === 'string'
    && (a.level === null || (Number.isInteger(a.level) && a.level >= 0 && a.level <= 4))
    && CONFIDENCE.has(a.confidence)
    && Array.isArray(a.evidence));
}

// What the AI judges against: the level descriptors and their reference, per axis.
export const rubricFor = (fieldId) => (fieldById(fieldId)?.axes ?? []).map((a) => ({ axisId: a.id, name: a.name, descriptors: a.descriptors, ref: a.ref }));

// Each answer with the problem text and the chosen option, so the model needs no copy of the question bank.
export function answersFor(part2 = []) {
  return part2.map((ans) => {
    const p = problemById(ans.problemId);
    if (!p) return null;
    if (ans.skipped || ans.choice === null || ans.choice === undefined) return { problemId: p.id, axes: p.axes, skipped: true };
    return { problemId: p.id, axes: p.axes, text: p.text, chosen: p.options[ans.choice]?.label ?? '', reason: String(ans.reason ?? '').slice(0, 200) };
  }).filter(Boolean);
}

export const ENGINE_MOCK = 'mock';

export function createAssessor({ mode = 'mock', fetchImpl = globalThis.fetch, baseUrl = '', anonKey = '', functionName = 'assess-skills', getToken = async () => '' } = {}) {
  const mock = async (input) => ({ ...mockAssess(input), engine: ENGINE_MOCK });
  if (mode !== 'real' && mode !== 'auto') return { mode: 'mock', assess: mock };

  async function callAi(input) {
    const token = (await getToken().catch(() => '')) || '';
    if (!token || !baseUrl) throw new Error('assessor_failed');
    let res;
    try {
      res = await fetchImpl(`${baseUrl}/functions/v1/${functionName}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', apikey: anonKey, Authorization: `Bearer ${token}` },
        body: JSON.stringify({ fieldId: input.fieldId, rubric: rubricFor(input.fieldId), answers: answersFor(input.part2) }),
      });
    } catch {
      throw new Error('assessor_failed');
    }
    if (!res?.ok) throw new Error(res?.status === 429 ? 'quota_full' : 'assessor_failed');
    const data = await res.json().catch(() => null);
    if (!isAssessmentResult(data) || data.fieldId !== input.fieldId) throw new Error('assessor_failed');
    // Attached past work stays evidence only (same rule as the mock): it adds a quote, never a level.
    const axes = data.axes.map((a) => ({ ...a }));
    for (const work of input.attachments ?? []) {
      for (const axisId of work.axes ?? []) {
        const a = axes.find((x) => x.axisId === axisId);
        if (a && a.level !== null) a.evidence.push({ problemId: null, quote: `แนบงาน: ${work.title}`, url: work.url });
      }
    }
    const riasec = riasecScores(input.part1 ?? []);
    return { fieldId: input.fieldId, axes, riasec, fieldFit: fieldFit(riasec), engine: String(data.engine || 'ai').slice(0, 60) };
  }

  if (mode === 'real') return { mode: 'real', assess: callAi };
  return {
    mode: 'auto',
    async assess(input) {
      try { return await callAi(input); } catch { return mock(input); }
    },
  };
}

// Label shown next to a result: which engine graded it.
export const engineLabel = (engine) => (!engine || engine === ENGINE_MOCK ? 'AI จำลอง' : /claude/i.test(engine) ? `Claude (${engine})` : `AI (${engine})`);

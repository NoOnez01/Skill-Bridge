// One assessor contract, two implementations. 'mock' runs the deterministic rules in assessment.js;
// 'real' calls a Supabase Edge Function (which would call an AI model) with the same input and expects the same
// AssessmentResult back. Switching is a config change; callers never know which one ran.

import { mockAssess } from './assessment.js';
import { fieldById } from '../data/skills/fields.js';

const CONFIDENCE = new Set(['low', 'mid', 'high']);

export function isAssessmentResult(x) {
  if (!x || typeof x !== 'object' || typeof x.fieldId !== 'string' || !Array.isArray(x.axes)) return false;
  return x.axes.every((a) => a && typeof a.axisId === 'string'
    && (a.level === null || (Number.isInteger(a.level) && a.level >= 0 && a.level <= 4))
    && CONFIDENCE.has(a.confidence)
    && Array.isArray(a.evidence));
}

// What the real assessor must judge against: the level descriptors and their reference, per axis.
const rubricFor = (fieldId) => (fieldById(fieldId)?.axes ?? []).map((a) => ({ axisId: a.id, name: a.name, descriptors: a.descriptors, ref: a.ref }));

export function createAssessor({ mode = 'mock', fetchImpl = globalThis.fetch, baseUrl = '', anonKey = '', functionName = 'assess-skills' } = {}) {
  if (mode !== 'real') return { mode: 'mock', assess: async (input) => mockAssess(input) };
  return {
    mode: 'real',
    async assess(input) {
      let res;
      try {
        res = await fetchImpl(`${baseUrl}/functions/v1/${functionName}`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', apikey: anonKey, Authorization: `Bearer ${anonKey}` },
          body: JSON.stringify({ fieldId: input.fieldId, part1: input.part1, part2: input.part2, attachments: input.attachments ?? [], rubric: rubricFor(input.fieldId) }),
        });
      } catch {
        throw new Error('assessor_failed');
      }
      if (!res?.ok) throw new Error('assessor_failed');
      const data = await res.json().catch(() => null);
      if (!isAssessmentResult(data)) throw new Error('assessor_failed');
      return data;
    },
  };
}

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createAssessor, isAssessmentResult } from '../src/domain/assessor.js';
import { mockAssess } from '../src/domain/assessment.js';

const input = {
  fieldId: 'software',
  part1: [{ itemId: 'p1', choice: 1 }],
  part2: [{ problemId: 'software.s1.base', choice: 2, reason: 'ดู commit แล้ว debug' }],
};

test('mock mode returns exactly what mockAssess returns', async () => {
  const a = createAssessor({ mode: 'mock' });
  assert.equal(a.mode, 'mock');
  assert.deepEqual(await a.assess(input), mockAssess(input));
});

test('real mode posts input + rubric to the Supabase function and validates the answer', async () => {
  let call;
  const fetchImpl = async (url, opts) => {
    call = { url, opts };
    return { ok: true, json: async () => mockAssess(input) };
  };
  const a = createAssessor({ mode: 'real', fetchImpl, baseUrl: 'https://x.supabase.co', anonKey: 'anon', functionName: 'assess-skills' });
  const result = await a.assess(input);
  assert.equal(call.url, 'https://x.supabase.co/functions/v1/assess-skills');
  assert.equal(call.opts.method, 'POST');
  assert.equal(call.opts.headers.apikey, 'anon');
  assert.equal(call.opts.headers.Authorization, 'Bearer anon');
  const body = JSON.parse(call.opts.body);
  assert.equal(body.fieldId, 'software');
  assert.deepEqual(body.part2, input.part2);
  assert.equal(body.rubric.length, 6);
  assert.equal(body.rubric[0].descriptors.length, 5);
  assert.ok(body.rubric[0].ref.url);
  assert.ok(isAssessmentResult(result));
});

test('real mode rejects HTTP errors and malformed answers', async () => {
  const bad = (res) => createAssessor({ mode: 'real', fetchImpl: async () => res, baseUrl: 'https://x', anonKey: 'k', functionName: 'f' });
  await assert.rejects(bad({ ok: false, json: async () => ({}) }).assess(input), /assessor_failed/);
  await assert.rejects(bad({ ok: true, json: async () => ({ axes: [{ axisId: 'x', level: 9 }] }) }).assess(input), /assessor_failed/);
});

test('isAssessmentResult checks shape and level range', () => {
  assert.equal(isAssessmentResult(mockAssess(input)), true);
  assert.equal(isAssessmentResult(null), false);
  assert.equal(isAssessmentResult({ fieldId: 'software', axes: [{ axisId: 'a', level: 5, confidence: 'low', evidence: [] }] }), false);
  assert.equal(isAssessmentResult({ fieldId: 'software', axes: [{ axisId: 'a', level: null, confidence: 'low', evidence: [] }] }), true);
  assert.equal(isAssessmentResult({ fieldId: 'software', axes: [{ axisId: 'a', level: 1, confidence: 'sure', evidence: [] }] }), false);
});

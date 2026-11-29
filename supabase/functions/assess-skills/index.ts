// Grades a skill assessment with an AI model and returns { fieldId, axes, engine } (the app adds RIASEC/field fit).
// Signed-in users only, at most 10 gradings per user per 30 days. Every request is logged to public.ai_runs (no answer
// text, only counts, levels, timings and short steps) so the team can watch it live in the admin tab "AI ทำงาน".
//
// Secrets (`supabase secrets set ...`, never in the repo):
//   AI_PROVIDER        "anthropic" (default) or "openai" (any OpenAI-compatible API)
//   ANTHROPIC_API_KEY  for Claude;  ANTHROPIC_MODEL optional (default claude-opus-5-5)
//   OPENAI_API_KEY, OPENAI_MODEL, OPENAI_BASE_URL (default https://api.openai.com/v1)  for the "openai" provider
// SUPABASE_URL, SUPABASE_ANON_KEY and SUPABASE_SERVICE_ROLE_KEY are provided by Supabase.
import Anthropic from 'npm:@anthropic-ai/sdk';
import { createClient } from 'npm:@supabase/supabase-js@2.49.4';
import { SYSTEM_PROMPT, outputSchema, buildPrompt, toResultAxes } from '../_shared/grading.js';

const env = (k: string) => Deno.env.get(k) ?? '';
const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const reply = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });

type Rubric = { axisId: string; name: string; descriptors: string[] }[];
type Usage = { input?: number; output?: number };

async function gradeWithClaude(prompt: string, axisIds: string[]) {
  const client = new Anthropic({ apiKey: env('ANTHROPIC_API_KEY') });
  const model = env('ANTHROPIC_MODEL') || 'claude-opus-5-5';
  // Server-side fallback: if a safety classifier declines, the API retries on the recommended model in the same call.
  const response = await client.beta.messages.create({
    model,
    max_tokens: 16000,
    betas: ['server-side-fallback-2026-07-01'],
    fallbacks: 'default',
    system: SYSTEM_PROMPT,
    output_config: { effort: 'medium', format: { type: 'json_schema', schema: outputSchema(axisIds) } },
    messages: [{ role: 'user', content: prompt }],
  });
  if (response.stop_reason === 'refusal') throw new Error('refused');
  if (response.stop_reason === 'max_tokens') throw new Error('truncated');
  const text = response.content.map((b) => (b.type === 'text' ? b.text : '')).join('');
  const usage: Usage = { input: response.usage?.input_tokens, output: response.usage?.output_tokens };
  return { raw: JSON.parse(text), engine: response.model, usage };
}

// Any OpenAI-compatible chat completions endpoint.
async function gradeWithOpenAICompatible(prompt: string, axisIds: string[]) {
  const base = (env('OPENAI_BASE_URL') || 'https://api.openai.com/v1').replace(/\/$/, '');
  const model = env('OPENAI_MODEL');
  if (!model) throw new Error('model_not_set');
  const res = await fetch(`${base}/chat/completions`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${env('OPENAI_API_KEY')}` },
    body: JSON.stringify({
      model,
      response_format: { type: 'json_schema', json_schema: { name: 'skill_grades', strict: true, schema: outputSchema(axisIds) } },
      messages: [{ role: 'system', content: SYSTEM_PROMPT }, { role: 'user', content: prompt }],
    }),
  });
  if (!res.ok) throw new Error(`provider_${res.status}`);
  const data = await res.json();
  const usage: Usage = { input: data?.usage?.prompt_tokens, output: data?.usage?.completion_tokens };
  return { raw: JSON.parse(data?.choices?.[0]?.message?.content ?? '{}'), engine: model, usage };
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method !== 'POST') return reply(405, { error: 'method' });
  const t0 = Date.now();
  const admin = createClient(env('SUPABASE_URL'), env('SUPABASE_SERVICE_ROLE_KEY'), { auth: { persistSession: false } });
  const provider = env('AI_PROVIDER') || 'anthropic';
  const model = provider === 'openai' ? env('OPENAI_MODEL') : (env('ANTHROPIC_MODEL') || 'claude-opus-5-5');

  // ---- activity log (never blocks grading) ----
  const steps: { at: string; msg: string }[] = [];
  let runId: string | null = null;
  const step = async (msg: string) => {
    steps.push({ at: new Date().toISOString(), msg: msg.slice(0, 200) });
    if (runId) await admin.from('ai_runs').update({ steps }).eq('id', runId).then(() => {}, () => {});
  };
  const finish = async (status: string, extra: Record<string, unknown> = {}) => {
    if (!runId) return;
    await admin.from('ai_runs').update({ status, steps, finished_at: new Date().toISOString(), duration_ms: Date.now() - t0, ...extra })
      .eq('id', runId).then(() => {}, () => {});
  };

  // Only signed-in users (the anon key alone is not enough: it would let anyone spend the AI budget).
  const auth = req.headers.get('Authorization') ?? '';
  const userClient = createClient(env('SUPABASE_URL'), env('SUPABASE_ANON_KEY'), { global: { headers: { Authorization: auth } } });
  const { data: who } = await userClient.auth.getUser();
  const uid = who?.user?.id;
  if (!uid) return reply(401, { error: 'signed_out' });

  let body: { fieldId?: string; rubric?: Rubric; answers?: { skipped?: boolean }[] } = {};
  try { body = await req.json(); } catch { return reply(400, { error: 'bad_body' }); }
  const rubric = (Array.isArray(body.rubric) ? body.rubric : []).slice(0, 12);
  const answers = (Array.isArray(body.answers) ? body.answers : []).slice(0, 6);

  const { data: run } = await admin.from('ai_runs').insert({
    user_id: uid, task: 'assess', provider, model, field_id: String(body.fieldId ?? '').slice(0, 80), answers: answers.length,
    steps: [{ at: new Date().toISOString(), msg: `รับคำขอ: ${answers.filter((a) => !a?.skipped).length} คำตอบ, ข้าม ${answers.filter((a) => a?.skipped).length}` }],
  }).select('id').single().then((r) => r, () => ({ data: null }));
  runId = run?.id ?? null;
  steps.push(...(run ? [{ at: new Date().toISOString(), msg: 'ตรวจสิทธิ์ผู้ใช้แล้ว' }] : []));

  const since = new Date(Date.now() - 30 * 864e5).toISOString();
  const { count } = await admin.from('skill_assessments').select('id', { count: 'exact', head: true }).eq('user_id', uid).gte('at', since);
  if ((count ?? 0) >= 10) { await finish('denied', { detail: 'เกินโควตา 10 ครั้ง/30 วัน' }); return reply(429, { error: 'quota_full' }); }
  if (!body.fieldId || !rubric.length) { await finish('error', { detail: 'คำขอไม่ครบ' }); return reply(400, { error: 'bad_body' }); }

  const prompt = buildPrompt({ fieldId: body.fieldId, rubric, answers });
  const axisIds = rubric.map((r) => String(r.axisId));
  try {
    await step(`ส่งให้ ${provider}/${model || '?'} · ${rubric.length} ทักษะ · prompt ${prompt.length} ตัวอักษร`);
    const out = provider === 'openai' ? await gradeWithOpenAICompatible(prompt, axisIds) : await gradeWithClaude(prompt, axisIds);
    const axes = toResultAxes(out.raw, rubric);
    const levels = Object.fromEntries(axes.map((a) => [a.axisId, a.level]));
    await step(`ได้ผล ${axes.filter((a) => a.level !== null).length}/${axes.length} ทักษะ จาก ${out.engine}`);
    await finish('ok', { model: String(out.engine).slice(0, 80), levels, input_tokens: out.usage.input ?? null, output_tokens: out.usage.output ?? null });
    return reply(200, { fieldId: body.fieldId, axes, engine: out.engine });
  } catch (e) {
    const msg = (e as Error).message ?? 'error';
    console.error('assess-skills failed', msg);
    await finish('error', { detail: `${msg.slice(0, 200)} → แอปใช้ AI จำลองแทน` });
    if (e instanceof Anthropic.RateLimitError) return reply(503, { error: 'busy' });
    if (e instanceof Anthropic.AuthenticationError) return reply(500, { error: 'ai_key' });
    return reply(502, { error: 'assessor_failed' });
  }
});

-- AI activity log: one row per grading request handled by the assess-skills Edge Function, so the team can watch
-- what the AI is doing (admin tab "AI ทำงาน", live via Realtime). No answer text is stored — only counts, the
-- resulting levels, timings, token usage and short step messages.

create table if not exists public.ai_runs (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid references public.profiles (id) on delete set null,
  task          text not null default 'assess' check (char_length(task) <= 40),
  provider      text not null default '' check (char_length(provider) <= 40),
  model         text not null default '' check (char_length(model) <= 80),
  field_id      text not null default '' check (char_length(field_id) <= 80),
  answers       int not null default 0,
  status        text not null default 'running' check (status in ('running', 'ok', 'error', 'denied')),
  detail        text not null default '' check (char_length(detail) <= 300),
  steps         jsonb not null default '[]'::jsonb,
  levels        jsonb not null default '{}'::jsonb,
  input_tokens  int,
  output_tokens int,
  started_at    timestamptz not null default now(),
  finished_at   timestamptz,
  duration_ms   int
);
create index if not exists ai_runs_started on public.ai_runs (started_at desc);
alter table public.ai_runs enable row level security;
-- Read: team only. Writes come from the Edge Function with the service role (bypasses RLS); nobody else can write.
create policy "admin read ai_runs" on public.ai_runs for select to authenticated using (private.is_admin());

do $$ begin
  alter publication supabase_realtime add table public.ai_runs;
exception when duplicate_object then null; end $$;

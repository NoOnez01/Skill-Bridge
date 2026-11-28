-- Chat for everyone who may talk to someone who can hire, PDPA consent + rights requests, and mock escrow payment.

-- ---------- Profiles: PDPA consent fields (set only through accept_pdpa or at sign-up) ----------
alter table public.profiles
  add column if not exists pdpa_version text,
  add column if not exists pdpa_at timestamptz;

create or replace function private.protect_profile_identity()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if current_user in ('anon', 'authenticated') then
    if tg_op = 'INSERT' then
      if new.kind <> 'user' then raise exception 'wrong_role'; end if;
      new.age_verified := false;
      new.pdpa_at := case when new.pdpa_version is not null then now() else null end;
    else
      new.birth_date := old.birth_date;
      new.age_verified := old.age_verified;
      new.pdpa_version := old.pdpa_version;
      new.pdpa_at := old.pdpa_at;
    end if;
  end if;
  return new;
end;
$$;

create or replace function public.accept_pdpa(p_version text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
begin
  if uid is null then raise exception 'signed_out'; end if;
  if char_length(btrim(coalesce(p_version, ''))) not between 1 and 40 then raise exception 'consent_required'; end if;
  update public.profiles set pdpa_version = btrim(p_version), pdpa_at = now() where id = uid;
  if not found then raise exception 'wrong_role'; end if;
  return true;
end;
$$;

-- PDPA rights requests: copy, correct, delete, withdraw consent. The team answers within 30 days.
create table if not exists public.data_requests (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references public.profiles (id) on delete cascade,
  kind       text not null check (kind in ('export', 'correct', 'delete', 'withdraw')),
  note       text not null default '' check (char_length(note) <= 300),
  status     text not null default 'open' check (status in ('open', 'done')),
  created_at timestamptz not null default now()
);
alter table public.data_requests enable row level security;
create policy "read own or admin data_requests" on public.data_requests
  for select to authenticated using (user_id = (select auth.uid()) or private.is_admin());

create or replace function public.request_data(p_kind text, p_note text default '')
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  rid uuid;
begin
  if uid is null then raise exception 'signed_out'; end if;
  if p_kind not in ('export', 'correct', 'delete', 'withdraw') then raise exception 'not_found'; end if;
  if exists (select 1 from public.data_requests where user_id = uid and kind = p_kind and status = 'open') then raise exception 'already_requested'; end if;
  insert into public.data_requests (user_id, kind, note) values (uid, p_kind, left(btrim(coalesce(p_note, '')), 300)) returning id into rid;
  return rid;
end;
$$;

create or replace function public.admin_close_data_request(p_id uuid)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not private.is_admin() then raise exception 'wrong_role'; end if;
  update public.data_requests set status = 'done' where id = p_id;
  if not found then raise exception 'not_found'; end if;
  return true;
end;
$$;

-- ---------- Chat: anyone allowed to chat may open one with someone who can hire ----------
-- The side that can hire is stored as employer_id (the caller if both can), so the hire flow keeps working.
create or replace function public.start_chat(p_user_id uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  me public.profiles;
  other public.profiles;
  emp_id uuid;
  worker public.profiles;
  cid uuid;
begin
  if uid is null then raise exception 'signed_out'; end if;
  if p_user_id = uid then raise exception 'wrong_role'; end if;
  select * into me from public.profiles where id = uid;
  select * into other from public.profiles where id = p_user_id;
  if other.id is null then raise exception 'not_found'; end if;
  if me.kind = 'employer' and me.verification = 'pending' then raise exception 'employer_unverified'; end if;

  if private.can_employ(me) and other.kind = 'user' then
    emp_id := uid; worker := other;
  elsif private.can_employ(other) and me.kind = 'user' then
    emp_id := p_user_id; worker := me;
  elsif me.kind = 'user' and private.age_tier(me.birth_date) = 'adult' and not me.age_verified then
    raise exception 'age_unverified';
  else
    raise exception 'not_adult';
  end if;

  if not private.can_chat(worker) then
    if worker.id = uid and private.age_tier(worker.birth_date) = 'adult' then raise exception 'age_unverified'; end if;
    raise exception 'not_eligible';
  end if;
  if private.is_blocked(emp_id, worker.id) then raise exception 'blocked'; end if;

  insert into public.chats (employer_id, user_id) values (emp_id, worker.id)
  on conflict (employer_id, user_id) do update set employer_id = excluded.employer_id
  returning id into cid;
  return cid;
end;
$$;

-- ---------- Mock escrow payment ----------
alter table public.jobs
  add column if not exists amount int not null default 0 check (amount between 0 and 1000000),
  add column if not exists payment jsonb not null default '{"status":"unpaid"}'::jsonb;

drop function if exists public.hire(uuid, text);

create or replace function public.hire(p_user_id uuid, p_title text, p_amount int default 0)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  emp public.profiles;
  usr public.profiles;
  title_clean text := btrim(coalesce(p_title, ''));
  jid uuid;
begin
  if uid is null then raise exception 'signed_out'; end if;
  perform private.auto_close_stale_jobs();
  select * into emp from public.profiles where id = uid;
  if emp.kind = 'employer' and emp.verification = 'pending' then raise exception 'employer_unverified'; end if;
  if not private.can_employ(emp) then
    if emp.kind = 'user' and private.age_tier(emp.birth_date) = 'adult' then raise exception 'age_unverified'; end if;
    raise exception 'not_adult';
  end if;
  if p_user_id = uid then raise exception 'wrong_role'; end if;
  select * into usr from public.profiles where id = p_user_id;
  if usr.id is null or usr.kind <> 'user' then raise exception 'not_found'; end if;
  if not private.can_chat(usr) then raise exception 'not_eligible'; end if;
  if private.is_blocked(uid, p_user_id) then raise exception 'blocked'; end if;
  if title_clean = '' then raise exception 'empty'; end if;
  if p_amount is null or p_amount < 0 or p_amount > 1000000 then raise exception 'bad_amount'; end if;

  insert into public.jobs (employer_id, user_id, title, status, history, amount)
  values (uid, p_user_id, left(title_clean, 200), 'offered',
    jsonb_build_array(jsonb_build_object('action', 'create', 'actorId', uid, 'at', now())), p_amount)
  returning id into jid;

  insert into public.notifications (recipient, body)
  values (p_user_id::text, emp.name || ' ยืนยันจ้างงาน "' || left(title_clean, 200) || '"'
    || case when p_amount > 0 then ' ค่าจ้าง ' || p_amount::text || ' บาท' else '' end || ' รอคุณกดรับงาน');
  return jid;
end;
$$;

-- No money moves: this only records that the employer "paid" into escrow. Release/refund is derived from the job
-- status in the app (completed or auto-closed → released, disputed → frozen).
create or replace function public.pay_job(p_job_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  j public.jobs;
  pay jsonb;
begin
  if uid is null then raise exception 'signed_out'; end if;
  select * into j from public.jobs where id = p_job_id for update;
  if j.id is null then raise exception 'not_found'; end if;
  if j.employer_id <> uid then raise exception 'wrong_role'; end if;
  if j.amount <= 0 or coalesce(j.payment->>'status', 'unpaid') <> 'unpaid' or j.status not in ('accepted', 'submitted', 'closed') then
    raise exception 'cannot_pay';
  end if;
  pay := jsonb_build_object('status', 'held', 'paidAt', now(),
    'ref', 'MOCK-' || upper(left(replace(j.id::text, '-', ''), 6)) || '-' || upper(to_hex(extract(epoch from now())::bigint)));
  update public.jobs set payment = pay where id = j.id;
  insert into public.notifications (recipient, body)
  values (j.user_id::text, 'ผู้จ้างชำระค่าจ้าง "' || j.title || '" เข้าระบบแล้ว (จำลอง) เงินจะโอนให้เมื่อปิดงาน');
  return pay;
end;
$$;

-- ---------- growth_snapshot: + my consent, job payments, data requests ----------
create or replace function public.growth_snapshot()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  caller_admin boolean := private.is_admin();
begin
  if uid is null then raise exception 'signed_out'; end if;
  return jsonb_build_object(
    'discoveries', coalesce((
      select jsonb_agg(jsonb_build_object('userId', d.user_id, 'at', d.at, 'riasec', d.riasec, 'fit', d.fit, 'keywords', d.keywords, 'avatar', d.avatar) order by d.at)
      from public.discovery_profiles d
    ), '[]'::jsonb),
    'starts', coalesce((
      select jsonb_agg(jsonb_build_object('userId', s.user_id, 'workshopId', s.workshop_id, 'cohortId', s.cohort_id, 'at', s.started_at) order by s.started_at)
      from public.workshop_starts s where s.user_id = uid or caller_admin
    ), '[]'::jsonb),
    'certificates', coalesce((
      select jsonb_agg(jsonb_build_object(
        'code', c.code, 'userId', c.user_id, 'submissionId', c.submission_id, 'workshopId', c.workshop_id,
        'holderName', c.holder_name, 'workshopTitle', c.workshop_title, 'track', c.track, 'score', c.score,
        'issuedOn', to_char(c.issued_on, 'YYYY-MM-DD'), 'issuedAt', c.issued_at, 'evidenceHash', c.evidence_hash,
        'hash', c.hash, 'revoked', c.revoked
      ) order by c.issued_at)
      from public.certificates c
    ), '[]'::jsonb),
    'ageVerified', coalesce((select jsonb_agg(p.id) from public.profiles p where p.age_verified), '[]'::jsonb),
    'myConsent', (select jsonb_build_object('version', p.pdpa_version, 'at', p.pdpa_at) from public.profiles p where p.id = uid),
    'jobPayments', coalesce((
      select jsonb_agg(jsonb_build_object('jobId', j.id, 'amount', j.amount, 'payment', j.payment))
      from public.jobs j where caller_admin or uid in (j.employer_id, j.user_id)
    ), '[]'::jsonb),
    'dataRequests', coalesce((
      select jsonb_agg(jsonb_build_object('id', r.id, 'userId', r.user_id, 'kind', r.kind, 'note', r.note, 'status', r.status, 'at', r.created_at) order by r.created_at)
      from public.data_requests r where caller_admin or r.user_id = uid
    ), '[]'::jsonb)
  );
end;
$$;

-- Realtime: jobs are already published (payments update the hire panel live); add data requests for the team.
do $$ begin
  alter publication supabase_realtime add table public.data_requests;
exception when duplicate_object then null; end $$;

revoke all on function public.accept_pdpa(text) from public, anon;
grant execute on function public.accept_pdpa(text) to authenticated;
revoke all on function public.request_data(text, text) from public, anon;
grant execute on function public.request_data(text, text) to authenticated;
revoke all on function public.admin_close_data_request(uuid) from public, anon;
grant execute on function public.admin_close_data_request(uuid) to authenticated;
revoke all on function public.hire(uuid, text, int) from public, anon;
grant execute on function public.hire(uuid, text, int) to authenticated;
revoke all on function public.pay_job(uuid) from public, anon;
grant execute on function public.pay_job(uuid) to authenticated;

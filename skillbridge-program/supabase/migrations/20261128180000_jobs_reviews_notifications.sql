-- Part 4: Shared jobs (hire state machine + lazy 14-day auto-close), reviews, and notifications.
-- Visibility (spec §3):
--   jobs: the two parties and admin.
--   reviews: every signed-in user (credit is public).
--   notifications: recipient (plus guardian:<uid> copy visible to the user).

create table if not exists public.jobs (
  id           uuid primary key default gen_random_uuid(),
  employer_id  uuid not null references public.profiles (id) on delete cascade,
  user_id      uuid not null references public.profiles (id) on delete cascade,
  title        text not null check (char_length(btrim(title)) between 1 and 200),
  status       text not null check (status in ('offered', 'accepted', 'declined', 'submitted', 'closed', 'completed', 'auto_closed', 'disputed')),
  submitted_at timestamptz,
  history      jsonb not null default '[]'::jsonb,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  check (employer_id <> user_id)
);
create index if not exists jobs_status_submitted on public.jobs (status, submitted_at);

create table if not exists public.reviews (
  id      uuid primary key default gen_random_uuid(),
  job_id  uuid not null references public.jobs (id) on delete cascade,
  from_id uuid not null references public.profiles (id) on delete cascade,
  to_id   uuid not null references public.profiles (id) on delete cascade,
  answers jsonb not null,
  status  text not null default 'active' check (status in ('active', 'disputed', 'removed')),
  at      timestamptz not null default now(),
  unique (job_id, from_id)
);

create table if not exists public.notifications (
  id        uuid primary key default gen_random_uuid(),
  recipient text not null,
  body      text not null,
  href      text not null default '',
  read      boolean not null default false,
  at        timestamptz not null default now()
);
create index if not exists notifications_recipient_at on public.notifications (recipient, at);

-- ---------- RLS ----------
alter table public.jobs enable row level security;
alter table public.reviews enable row level security;
alter table public.notifications enable row level security;

create policy "read own or admin jobs" on public.jobs
  for select to authenticated using ((select auth.uid()) in (employer_id, user_id) or private.is_admin());

create policy "read reviews" on public.reviews
  for select to authenticated using (true);

create policy "read own notifications" on public.notifications
  for select to authenticated using (
    recipient = (select auth.uid())::text
    or recipient = ('guardian:' || (select auth.uid())::text)
  );

-- ---------- Lazy 14-day auto-close ----------
create or replace function private.auto_close_stale_jobs()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  rec record;
begin
  for rec in
    update public.jobs j
       set status = 'auto_closed',
           history = j.history || jsonb_build_array(jsonb_build_object('action', 'autoClose', 'actorId', 'system', 'at', now())),
           updated_at = now()
     where j.status = 'submitted'
       and j.submitted_at is not null
       and j.submitted_at <= now() - interval '14 days'
     returning j.id, j.employer_id, j.user_id, j.title
  loop
    insert into public.notifications (recipient, body)
    values
      (rec.employer_id::text, 'งาน "' || rec.title || '" ปิดอัตโนมัติหลังครบ 14 วันโดยไม่มีการยืนยัน'),
      (rec.user_id::text, 'งาน "' || rec.title || '" ปิดอัตโนมัติหลังครบ 14 วัน');
  end loop;
end;
$$;

-- ---------- RPCs: Jobs, Reviews, Notifications ----------
create or replace function public.hire(p_user_id uuid, p_title text)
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
  if emp.id is null or emp.kind <> 'employer' then raise exception 'wrong_role'; end if;
  if emp.verification = 'pending' then raise exception 'employer_unverified'; end if;

  select * into usr from public.profiles where id = p_user_id;
  if usr.id is null or usr.kind <> 'user' then raise exception 'not_found'; end if;
  if not private.can_chat(usr) then raise exception 'not_eligible'; end if;
  if private.is_blocked(uid, p_user_id) then raise exception 'blocked'; end if;
  if title_clean = '' then raise exception 'empty'; end if;

  insert into public.jobs (employer_id, user_id, title, status, history)
  values (
    uid, p_user_id, left(title_clean, 200), 'offered',
    jsonb_build_array(jsonb_build_object('action', 'create', 'actorId', uid, 'at', now()))
  )
  returning id into jid;

  insert into public.notifications (recipient, body)
  values (p_user_id::text, emp.name || ' ยืนยันจ้างงาน "' || left(title_clean, 200) || '" รอคุณกดรับงาน');

  return jid;
end;
$$;

create or replace function public.job_action(p_job_id uuid, p_action text, p_from text default null)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  j public.jobs;
  actor public.profiles;
  role text;
  req_role text;
  from_status text;
  to_status text;
  other_id uuid;
  msg text;
begin
  if uid is null then raise exception 'signed_out'; end if;
  perform private.auto_close_stale_jobs();

  select * into j from public.jobs where id = p_job_id for update;
  if j.id is null then raise exception 'not_found'; end if;

  role := case
    when uid = j.employer_id then 'employer'
    when uid = j.user_id then 'user'
    else null
  end;
  if role is null then raise exception 'wrong_role'; end if;

  if p_from is not null and p_from <> j.status then
    raise exception 'stale';
  end if;

  case p_action
    when 'accept' then req_role := 'user'; from_status := 'offered'; to_status := 'accepted';
    when 'decline' then req_role := 'user'; from_status := 'offered'; to_status := 'declined';
    when 'submit' then req_role := 'user'; from_status := 'accepted'; to_status := 'submitted';
    when 'close' then req_role := 'employer'; from_status := 'submitted'; to_status := 'closed';
    when 'confirmClose' then req_role := 'user'; from_status := 'closed'; to_status := 'completed';
    when 'dispute' then req_role := 'either'; from_status := 'auto_closed'; to_status := 'disputed';
    else raise exception 'invalid_transition';
  end case;

  if req_role <> 'either' and req_role <> role then
    raise exception 'wrong_role';
  end if;
  if j.status <> from_status then
    raise exception 'invalid_transition';
  end if;

  update public.jobs
     set status = to_status,
         submitted_at = case when p_action = 'submit' then now() else submitted_at end,
         history = history || jsonb_build_array(jsonb_build_object('action', p_action, 'actorId', uid, 'at', now())),
         updated_at = now()
   where id = j.id;

  select * into actor from public.profiles where id = uid;
  other_id := case when uid = j.employer_id then j.user_id else j.employer_id end;
  msg := case p_action
    when 'accept' then actor.name || ' รับงาน "' || j.title || '" แล้ว'
    when 'decline' then actor.name || ' ปฏิเสธงาน "' || j.title || '"'
    when 'submit' then actor.name || ' ส่งงาน "' || j.title || '" แล้ว กรุณาตรวจและปิดงานภายใน 14 วัน'
    when 'close' then actor.name || ' ปิดงาน "' || j.title || '" แล้ว กรุณายืนยันปิดงาน'
    when 'confirmClose' then 'ปิดงาน "' || j.title || '" เรียบร้อย รีวิวอีกฝ่ายได้แล้ว'
    when 'dispute' then actor.name || ' โต้แย้งงาน "' || j.title || '" ทีมงานจะตรวจสอบ'
  end;

  insert into public.notifications (recipient, body) values (other_id::text, msg);

  if p_action = 'accept' and actor.kind = 'user' and private.age_tier(actor.birth_date) <> 'adult' then
    insert into public.notifications (recipient, body)
    values ('guardian:' || uid::text, 'ผู้ใช้ตกลงรับงาน: ' || j.title);
  end if;

  return to_status;
end;
$$;

create or replace function public.add_review(
  p_job_id uuid,
  p_rehire boolean,
  p_on_time boolean,
  p_as_agreed boolean
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  j public.jobs;
  actor public.profiles;
  to_id uuid;
  rid uuid;
begin
  if uid is null then raise exception 'signed_out'; end if;
  perform private.auto_close_stale_jobs();

  select * into j from public.jobs where id = p_job_id;
  if j.id is null then raise exception 'not_found'; end if;
  if uid <> j.employer_id and uid <> j.user_id then raise exception 'wrong_role'; end if;
  if exists (select 1 from public.reviews where job_id = p_job_id and from_id = uid) then
    raise exception 'already_reviewed';
  end if;
  if j.status <> 'completed' then raise exception 'not_completed'; end if;

  to_id := case when uid = j.employer_id then j.user_id else j.employer_id end;

  insert into public.reviews (job_id, from_id, to_id, answers)
  values (
    p_job_id, uid, to_id,
    jsonb_build_object(
      'rehire', coalesce(p_rehire, false),
      'onTime', coalesce(p_on_time, false),
      'asAgreed', coalesce(p_as_agreed, false)
    )
  )
  returning id into rid;

  select * into actor from public.profiles where id = uid;
  insert into public.notifications (recipient, body)
  values (to_id::text, actor.name || ' รีวิวงาน "' || j.title || '" แล้ว');

  return rid;
end;
$$;

create or replace function public.dispute_review(p_review_id uuid)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  r public.reviews;
begin
  if uid is null then raise exception 'signed_out'; end if;
  select * into r from public.reviews where id = p_review_id for update;
  if r.id is null then raise exception 'not_found'; end if;
  if uid <> r.from_id and uid <> r.to_id then raise exception 'wrong_role'; end if;

  update public.reviews set status = 'disputed' where id = p_review_id;
  return true;
end;
$$;

create or replace function public.read_notifications()
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
begin
  if uid is null then raise exception 'signed_out'; end if;
  update public.notifications
     set read = true
   where recipient = uid::text and not read;
  return true;
end;
$$;

-- ---------- Realtime ----------
do $$
begin
  alter publication supabase_realtime add table public.jobs;
exception
  when duplicate_object then null;
end;
$$;

do $$
begin
  alter publication supabase_realtime add table public.notifications;
exception
  when duplicate_object then null;
end;
$$;

-- ---------- Snapshot (now volatile because of lazy auto-close) ----------
drop function if exists public.my_snapshot();
create or replace function public.my_snapshot()
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  caller_admin boolean;
  me_row jsonb;
  people_rows jsonb;
  sub_rows jsonb;
  assess_rows jsonb;
  pref_rows jsonb;
  chat_rows jsonb;
  block_rows jsonb;
  report_rows jsonb;
  job_rows jsonb;
  review_rows jsonb;
  note_rows jsonb;
begin
  if uid is null then raise exception 'signed_out'; end if;

  perform private.auto_close_stale_jobs();

  select jsonb_build_object(
    'id', p.id,
    'kind', p.kind,
    'name', p.name,
    'birth_date', p.birth_date,
    'age_group', case when p.kind = 'user' then private.age_tier(p.birth_date) else null end,
    'guardian_verified', p.guardian_verified,
    'employer_type', p.employer_type,
    'verification', p.verification,
    'bio', p.bio,
    'email', u.email::text,
    'is_admin', p.is_admin
  ), p.is_admin
  into me_row, caller_admin
  from public.profiles p
  left join auth.users u on u.id = p.id
  where p.id = uid;

  if me_row is null then
    return jsonb_build_object('now', now(), 'me', null, 'people', '[]'::jsonb);
  end if;

  select coalesce(jsonb_agg(
    jsonb_build_object(
      'id', p.id,
      'kind', p.kind,
      'name', p.name,
      'age_group', case when p.kind = 'user' then private.age_tier(p.birth_date) else null end,
      'guardian_verified', p.guardian_verified,
      'employer_type', p.employer_type,
      'verification', p.verification,
      'bio', p.bio,
      'birth_date', case when p.id = uid or caller_admin then p.birth_date else null end,
      'email', case when p.id = uid or caller_admin then u.email::text else null end,
      'is_admin', case when p.id = uid then p.is_admin else false end
    )
    order by p.created_at asc
  ), '[]'::jsonb)
  into people_rows
  from public.profiles p
  left join auth.users u on u.id = p.id;

  select coalesce(jsonb_agg(
    jsonb_build_object(
      'id', s.id,
      'workshopId', s.workshop_id,
      'cohortId', s.cohort_id,
      'userId', s.user_id,
      'versions', s.versions,
      'grades', s.grades
    )
    order by s.created_at asc
  ), '[]'::jsonb)
  into sub_rows
  from public.submissions s;

  select coalesce(jsonb_agg(
    jsonb_build_object(
      'id', sa.id,
      'userId', sa.user_id,
      'fieldId', sa.field_id,
      'kind', sa.kind,
      'at', sa.at,
      'result', sa.result,
      'attachments', sa.attachments
    )
    order by sa.at asc
  ), '[]'::jsonb)
  into assess_rows
  from public.skill_assessments sa
  where sa.user_id = uid
     or caller_admin
     or not coalesce((select sp.hide_graph from public.skill_prefs sp where sp.user_id = sa.user_id), false);

  select coalesce(jsonb_agg(
    jsonb_build_object(
      'userId', sp.user_id,
      'targetFieldId', sp.target_field_id,
      'hideGraph', sp.hide_graph
    )
  ), '[]'::jsonb)
  into pref_rows
  from public.skill_prefs sp;

  select coalesce(jsonb_agg(
    jsonb_build_object(
      'id', c.id,
      'employerId', c.employer_id,
      'userId', c.user_id,
      'messages', coalesce((
        select jsonb_agg(
          jsonb_build_object(
            'id', m.id,
            'fromId', m.from_id,
            'text', m.body,
            'at', m.created_at
          )
          order by m.created_at asc
        )
        from public.messages m
        where m.chat_id = c.id
      ), '[]'::jsonb)
    )
    order by c.created_at asc
  ), '[]'::jsonb)
  into chat_rows
  from public.chats c
  where uid in (c.employer_id, c.user_id);

  select coalesce(jsonb_agg(
    jsonb_build_array(b.blocker_id, b.blocked_id)
    order by b.created_at asc
  ), '[]'::jsonb)
  into block_rows
  from public.blocks b
  where caller_admin or uid in (b.blocker_id, b.blocked_id);

  select coalesce(jsonb_agg(
    jsonb_build_object(
      'id', r.id,
      'byId', r.by_id,
      'targetId', r.target_id,
      'chatId', r.chat_id,
      'messages', r.messages,
      'at', r.created_at
    )
    order by r.created_at asc
  ), '[]'::jsonb)
  into report_rows
  from public.reports r
  where caller_admin or r.by_id = uid;

  select coalesce(jsonb_agg(
    jsonb_build_object(
      'id', j.id,
      'employerId', j.employer_id,
      'userId', j.user_id,
      'title', j.title,
      'status', j.status,
      'submittedAt', j.submitted_at,
      'history', j.history
    )
    order by j.created_at asc
  ), '[]'::jsonb)
  into job_rows
  from public.jobs j
  where caller_admin or uid in (j.employer_id, j.user_id);

  select coalesce(jsonb_agg(
    jsonb_build_object(
      'id', rv.id,
      'jobId', rv.job_id,
      'fromId', rv.from_id,
      'toId', rv.to_id,
      'answers', rv.answers,
      'status', rv.status,
      'at', rv.at
    )
    order by rv.at asc
  ), '[]'::jsonb)
  into review_rows
  from public.reviews rv;

  select coalesce(jsonb_agg(
    jsonb_build_object(
      'id', n.id,
      'to', n.recipient,
      'text', n.body,
      'href', n.href,
      'read', n.read,
      'at', n.at
    )
    order by n.at asc
  ), '[]'::jsonb)
  into note_rows
  from public.notifications n
  where n.recipient = uid::text or n.recipient = ('guardian:' || uid::text);

  return jsonb_build_object(
    'now', now(),
    'me', me_row,
    'people', people_rows,
    'workshops', private.workshops_json(),
    'submissions', sub_rows,
    'assessments', assess_rows,
    'skillPrefs', pref_rows,
    'chats', chat_rows,
    'blocks', block_rows,
    'reports', report_rows,
    'jobs', job_rows,
    'reviews', review_rows,
    'notifications', note_rows
  );
end;
$$;

revoke all on function public.my_snapshot() from public, anon;
grant execute on function public.my_snapshot() to authenticated;
revoke all on function public.hire(uuid, text) from public, anon;
grant execute on function public.hire(uuid, text) to authenticated;
revoke all on function public.job_action(uuid, text, text) from public, anon;
grant execute on function public.job_action(uuid, text, text) to authenticated;
revoke all on function public.add_review(uuid, boolean, boolean, boolean) from public, anon;
grant execute on function public.add_review(uuid, boolean, boolean, boolean) to authenticated;
revoke all on function public.dispute_review(uuid) from public, anon;
grant execute on function public.dispute_review(uuid) to authenticated;
revoke all on function public.read_notifications() from public, anon;
grant execute on function public.read_notifications() to authenticated;

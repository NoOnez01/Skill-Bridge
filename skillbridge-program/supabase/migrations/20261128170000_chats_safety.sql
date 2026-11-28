-- Part 3: Shared chats, messages (Realtime), blocks, and reports.
-- Visibility (spec §3):
--   chats & messages: only the two participants (admins only see reported message snapshots in reports).
--   blocks: blocker via RLS; my_snapshot exposes blocks involving the caller (and all blocks to admin).
--   reports: reporter and admin.

create table if not exists public.chats (
  id          uuid primary key default gen_random_uuid(),
  employer_id uuid not null references public.profiles (id) on delete cascade,
  user_id     uuid not null references public.profiles (id) on delete cascade,
  created_at  timestamptz not null default now(),
  unique (employer_id, user_id),
  check (employer_id <> user_id)
);

create table if not exists public.messages (
  id         uuid primary key default gen_random_uuid(),
  chat_id    uuid not null references public.chats (id) on delete cascade,
  from_id    uuid not null references public.profiles (id) on delete cascade,
  body       text not null check (char_length(btrim(body)) >= 1),
  created_at timestamptz not null default now()
);
create index if not exists messages_chat_created on public.messages (chat_id, created_at);

create table if not exists public.blocks (
  blocker_id uuid not null references public.profiles (id) on delete cascade,
  blocked_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (blocker_id, blocked_id),
  check (blocker_id <> blocked_id)
);

create table if not exists public.reports (
  id         uuid primary key default gen_random_uuid(),
  by_id      uuid not null references public.profiles (id) on delete cascade,
  target_id  uuid not null references public.profiles (id) on delete cascade,
  chat_id    uuid references public.chats (id) on delete set null,
  messages   jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now()
);

-- ---------- RLS ----------
alter table public.chats enable row level security;
alter table public.messages enable row level security;
alter table public.blocks enable row level security;
alter table public.reports enable row level security;

create policy "read own chats" on public.chats
  for select to authenticated using ((select auth.uid()) in (employer_id, user_id));

create policy "read own chat messages" on public.messages
  for select to authenticated using (
    exists (
      select 1 from public.chats c
      where c.id = messages.chat_id and (select auth.uid()) in (c.employer_id, c.user_id)
    )
  );

create policy "read own blocks" on public.blocks
  for select to authenticated using ((select auth.uid()) = blocker_id or private.is_admin());

create policy "read own or admin reports" on public.reports
  for select to authenticated using ((select auth.uid()) = by_id or private.is_admin());

-- ---------- Helpers ----------
create or replace function private.is_blocked(p_a uuid, p_b uuid)
returns boolean
language sql
stable
set search_path = ''
as $$
  select exists (
    select 1 from public.blocks
    where (blocker_id = p_a and blocked_id = p_b)
       or (blocker_id = p_b and blocked_id = p_a)
  )
$$;

create or replace function private.can_chat(p public.profiles)
returns boolean
language plpgsql
stable
set search_path = ''
as $$
declare
  tier text;
begin
  if p.id is null or p.kind <> 'user' then return false; end if;
  tier := private.age_tier(p.birth_date);
  if tier not in ('young', 'adult') then return false; end if;
  if tier <> 'adult' and not p.guardian_verified then return false; end if;
  return true;
end;
$$;

-- ---------- RPCs ----------
create or replace function public.start_chat(p_user_id uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  emp public.profiles;
  usr public.profiles;
  cid uuid;
begin
  if uid is null then raise exception 'signed_out'; end if;
  select * into emp from public.profiles where id = uid;
  if emp.id is null or emp.kind <> 'employer' then raise exception 'wrong_role'; end if;
  if emp.verification = 'pending' then raise exception 'employer_unverified'; end if;

  select * into usr from public.profiles where id = p_user_id;
  if usr.id is null or usr.kind <> 'user' then raise exception 'not_found'; end if;
  if not private.can_chat(usr) then raise exception 'not_eligible'; end if;
  if private.is_blocked(uid, p_user_id) then raise exception 'blocked'; end if;

  insert into public.chats (employer_id, user_id)
  values (uid, p_user_id)
  on conflict (employer_id, user_id) do update
    set employer_id = excluded.employer_id
  returning id into cid;

  return cid;
end;
$$;

create or replace function public.send_message(p_chat_id uuid, p_text text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  c public.chats;
  body text := btrim(coalesce(p_text, ''));
  mid uuid;
begin
  if uid is null then raise exception 'signed_out'; end if;
  select * into c from public.chats where id = p_chat_id;
  if c.id is null then raise exception 'not_found'; end if;
  if uid <> c.employer_id and uid <> c.user_id then raise exception 'wrong_role'; end if;
  if private.is_blocked(c.employer_id, c.user_id) then raise exception 'blocked'; end if;
  if body = '' then raise exception 'empty'; end if;

  insert into public.messages (chat_id, from_id, body)
  values (p_chat_id, uid, p_text)
  returning id into mid;

  return mid;
end;
$$;

create or replace function public.block_user(p_other_id uuid)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
begin
  if uid is null then raise exception 'signed_out'; end if;
  if p_other_id is null or p_other_id = uid or not exists (select 1 from public.profiles where id = p_other_id) then
    raise exception 'not_found';
  end if;
  insert into public.blocks (blocker_id, blocked_id)
  values (uid, p_other_id)
  on conflict do nothing;
  return true;
end;
$$;

create or replace function public.report_user(
  p_target_id uuid,
  p_chat_id uuid default null,
  p_message_ids uuid[] default '{}'::uuid[]
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  c public.chats;
  snapped jsonb := '[]'::jsonb;
  rid uuid;
begin
  if uid is null then raise exception 'signed_out'; end if;
  if p_target_id is null or not exists (select 1 from public.profiles where id = p_target_id) then
    raise exception 'not_found';
  end if;

  if p_chat_id is not null then
    select * into c from public.chats where id = p_chat_id;
    if c.id is null then raise exception 'not_found'; end if;
    if uid <> c.employer_id and uid <> c.user_id then raise exception 'wrong_role'; end if;

    select coalesce(jsonb_agg(
      jsonb_build_object('fromId', m.from_id, 'text', m.body, 'at', m.created_at)
      order by m.created_at asc
    ), '[]'::jsonb)
    into snapped
    from public.messages m
    where m.chat_id = p_chat_id
      and m.id = any(coalesce(p_message_ids, '{}'::uuid[]));
  end if;

  insert into public.reports (by_id, target_id, chat_id, messages)
  values (uid, p_target_id, p_chat_id, snapped)
  returning id into rid;

  return rid;
end;
$$;

-- ---------- Realtime ----------
do $$
begin
  alter publication supabase_realtime add table public.messages;
exception
  when duplicate_object then null;
end;
$$;

-- ---------- Snapshot ----------
create or replace function public.my_snapshot()
returns jsonb
language plpgsql
stable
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
begin
  if uid is null then raise exception 'signed_out'; end if;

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
    'reports', report_rows
  );
end;
$$;

revoke all on function public.start_chat(uuid) from public, anon;
grant execute on function public.start_chat(uuid) to authenticated;
revoke all on function public.send_message(uuid, text) from public, anon;
grant execute on function public.send_message(uuid, text) to authenticated;
revoke all on function public.block_user(uuid) from public, anon;
grant execute on function public.block_user(uuid) to authenticated;
revoke all on function public.report_user(uuid, uuid, uuid[]) from public, anon;
grant execute on function public.report_user(uuid, uuid, uuid[]) to authenticated;

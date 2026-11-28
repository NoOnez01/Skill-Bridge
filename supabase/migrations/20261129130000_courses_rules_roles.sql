-- Courses host workshops (online / onsite), workshop owners set submission rules, and one account type:
-- every new account is a "user"; users aged 20+ can hire (search, chat, hire). Legacy employer rows keep working.

-- ---------- Profiles: user-only sign-up, birth date fixed after sign-up ----------
-- Without this an owner could edit birth_date (RLS "update own profile") and become 20+ to unlock hiring.
create or replace function private.protect_profile_identity()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  -- current_user, not the JWT role: SECURITY DEFINER functions run as their owner and may change these fields.
  if current_user in ('anon', 'authenticated') then
    if tg_op = 'INSERT' then
      if new.kind <> 'user' then raise exception 'wrong_role'; end if;
    else
      new.birth_date := old.birth_date;
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists profiles_zz_protect_identity on public.profiles;
create trigger profiles_zz_protect_identity
  before insert or update on public.profiles
  for each row execute function private.protect_profile_identity();

-- Who may hire: users aged 20+, or legacy employer accounts whose documents passed.
create or replace function private.can_employ(p public.profiles)
returns boolean
language sql
stable
set search_path = ''
as $$
  select p.id is not null and (
    (p.kind = 'employer' and p.verification <> 'pending')
    or (p.kind = 'user' and private.age_tier(p.birth_date) = 'adult')
  )
$$;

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
  if emp.kind = 'employer' and emp.verification = 'pending' then raise exception 'employer_unverified'; end if;
  if not private.can_employ(emp) then raise exception 'not_adult'; end if;
  if p_user_id = uid then raise exception 'wrong_role'; end if;

  select * into usr from public.profiles where id = p_user_id;
  if usr.id is null or usr.kind <> 'user' then raise exception 'not_found'; end if;
  if not private.can_chat(usr) then raise exception 'not_eligible'; end if;
  if private.is_blocked(uid, p_user_id) then raise exception 'blocked'; end if;

  insert into public.chats (employer_id, user_id)
  values (uid, p_user_id)
  on conflict (employer_id, user_id) do update set employer_id = excluded.employer_id
  returning id into cid;
  return cid;
end;
$$;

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
  if emp.kind = 'employer' and emp.verification = 'pending' then raise exception 'employer_unverified'; end if;
  if not private.can_employ(emp) then raise exception 'not_adult'; end if;
  if p_user_id = uid then raise exception 'wrong_role'; end if;

  select * into usr from public.profiles where id = p_user_id;
  if usr.id is null or usr.kind <> 'user' then raise exception 'not_found'; end if;
  if not private.can_chat(usr) then raise exception 'not_eligible'; end if;
  if private.is_blocked(uid, p_user_id) then raise exception 'blocked'; end if;
  if title_clean = '' then raise exception 'empty'; end if;

  insert into public.jobs (employer_id, user_id, title, status, history)
  values (uid, p_user_id, left(title_clean, 200), 'offered',
    jsonb_build_array(jsonb_build_object('action', 'create', 'actorId', uid, 'at', now())))
  returning id into jid;

  insert into public.notifications (recipient, body)
  values (p_user_id::text, emp.name || ' ยืนยันจ้างงาน "' || left(title_clean, 200) || '" รอคุณกดรับงาน');
  return jid;
end;
$$;

create or replace function public.track_view(p_user_id uuid)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  emp public.profiles;
  usr public.profiles;
begin
  if uid is null then raise exception 'signed_out'; end if;
  select * into emp from public.profiles where id = uid;
  select * into usr from public.profiles where id = p_user_id;
  if not private.can_employ(emp) or usr.id is null or usr.kind <> 'user' or p_user_id = uid then
    raise exception 'wrong_role';
  end if;
  insert into public.profile_views (employer_id, user_id) values (uid, p_user_id);
  return true;
end;
$$;

-- ---------- Courses: online / onsite ----------
alter table public.courses
  add column if not exists mode text not null default 'online' check (mode in ('online', 'onsite')),
  add column if not exists location text not null default '',
  add column if not exists schedule text not null default '';

-- Same as src/data/skills/courses.js: practice courses (…-2) meet in Chiang Mai, the rest are online.
update public.courses set
  mode = case when id like '%-2' then 'onsite' else 'online' end,
  location = case when id like '%-2' then (array[
      'ห้องเรียน SkillBridge นิมมานฯ เชียงใหม่ (สมมติ)', 'co-working ใกล้ มช. เชียงใหม่ (สมมติ)', 'ศูนย์เรียนรู้ชุมชนสันกำแพง (สมมติ)'
    ])[(array_position(array['software', 'data', 'design', 'marketing', 'content', 'business', 'sales', 'tourism', 'education', 'health', 'engineering', 'agrifood'], field_id) - 1) % 3 + 1]
    else '' end,
  schedule = case when id like '%-2' then 'เสาร์–อาทิตย์ 09:00–16:00 (2 สัปดาห์)' else 'เรียนได้ทุกเวลา' end
where id ~ '^c-[a-z]+-[1-4]$';

create or replace function private.courses_json()
returns jsonb
language sql
stable
set search_path = ''
as $$
  select coalesce(jsonb_agg(
    jsonb_build_object(
      'id', c.id, 'fieldId', c.field_id, 'title', c.title, 'provider', c.provider, 'url', c.url,
      'axes', c.axes, 'hours', c.hours, 'free', c.free, 'mode', c.mode, 'location', c.location, 'schedule', c.schedule
    )
    order by c.created_at asc, c.id asc
  ), '[]'::jsonb)
  from public.courses c
$$;

-- ---------- Workshops: belong to a course; owner rules for submissions ----------
alter table public.workshops
  add column if not exists course_id text references public.courses (id) on delete set null,
  add column if not exists owner_id uuid references public.profiles (id) on delete set null,
  add column if not exists submit_rules jsonb not null
    default '{"text":"required","link":"optional","files":"optional","fileKinds":["image","video","pdf","code","zip"],"prompt":""}'::jsonb;

update public.workshops set course_id = 'c-design-1', time_limit_days = 7,
  submit_rules = '{"text":"required","link":"off","files":"optional","fileKinds":["image","pdf"],"prompt":"แนบไฟล์โปสเตอร์ (รูปหรือ PDF) และอธิบายแนวคิด"}'::jsonb
where id = 'w1' and course_id is null;
update public.workshops set course_id = 'c-marketing-1', time_limit_days = 7,
  submit_rules = '{"text":"required","link":"optional","files":"off","fileKinds":[],"prompt":"เขียนแผนโพสต์ และแนบลิงก์ตัวอย่างโพสต์ถ้ามี"}'::jsonb
where id = 'w2' and course_id is null;
update public.workshops set course_id = 'c-software-3', time_limit_days = 10,
  submit_rules = '{"text":"required","link":"optional","files":"optional","fileKinds":["code","zip","image"],"prompt":"แนบลิงก์หน้าเว็บที่ออนไลน์แล้ว หรือไฟล์โค้ด"}'::jsonb
where id = 'w3' and course_id is null;

create or replace function private.workshops_json()
returns jsonb
language sql
stable
set search_path = ''
as $$
  select coalesce(jsonb_agg(
    jsonb_build_object(
      'id', w.id, 'title', w.title, 'track', w.track, 'cover', w.cover, 'fieldId', w.field_id, 'axes', w.axes,
      'targetLevel', w.target_level, 'timeLimitDays', w.time_limit_days, 'courseId', w.course_id,
      'submitRules', w.submit_rules, 'courseRef', w.course_ref, 'learningOutcomes', w.learning_outcomes, 'rubric', w.rubric,
      'cohorts', coalesce((
        select jsonb_agg(jsonb_build_object('id', c.id, 'startsAt', c.starts_at, 'deadline', c.deadline, 'sponsorEmployerId', c.sponsor_employer_id) order by c.starts_at asc)
        from public.workshop_cohorts c where c.workshop_id = w.id
      ), '[]'::jsonb)
    )
    order by w.created_at asc, w.id asc
  ), '[]'::jsonb)
  from public.workshops w
$$;

-- Normalised rules (same as normalizeRules() in src/domain/course.js).
create or replace function private.normalize_rules(r jsonb)
returns jsonb
language plpgsql
immutable
set search_path = ''
as $$
declare
  t text := coalesce(r->>'text', 'required');
  l text := coalesce(r->>'link', 'optional');
  f text := coalesce(r->>'files', 'optional');
  kinds jsonb;
begin
  if t not in ('required', 'optional', 'off') then t := 'required'; end if;
  if l not in ('required', 'optional', 'off') then l := 'optional'; end if;
  if f not in ('required', 'optional', 'off') then f := 'optional'; end if;
  if t = 'off' and l = 'off' and f = 'off' then t := 'required'; end if;
  select coalesce(jsonb_agg(k), '[]'::jsonb) into kinds
  from jsonb_array_elements_text(case when jsonb_typeof(r->'fileKinds') = 'array' then r->'fileKinds' else '[]'::jsonb end) k
  where k in ('image', 'video', 'pdf', 'code', 'zip');
  if jsonb_array_length(kinds) = 0 then kinds := '["image","video","pdf","code","zip"]'::jsonb; end if;
  return jsonb_build_object('text', t, 'link', l, 'files', f, 'fileKinds', kinds, 'prompt', left(btrim(coalesce(r->>'prompt', '')), 200));
end;
$$;

create or replace function private.file_kind(p_type text, p_name text)
returns text
language sql
immutable
set search_path = ''
as $$
  select case
    when p_type like 'image/%' then 'image'
    when p_type like 'video/%' then 'video'
    when p_type = 'application/pdf' then 'pdf'
    when p_type like '%zip%' or p_name ~* '\.zip$' then 'zip'
    when p_type like 'text/%' or p_type = 'application/json' or p_name ~* '\.(txt|md|css|js|py|json)$' then 'code'
    else 'file' end
$$;

-- submit_version: + link, + the workshop owner's rules. Replaces the 4-argument version from the growth migration.
drop function if exists public.submit_version(text, text, text, jsonb);

create or replace function public.submit_version(p_workshop_id text, p_cohort_id text, p_text text, p_files jsonb default '[]'::jsonb, p_link text default '')
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  p public.profiles;
  c public.workshop_cohorts;
  w public.workshops;
  rules jsonb;
  st public.workshop_starts;
  body text := btrim(coalesce(p_text, ''));
  link text := btrim(coalesce(p_link, ''));
  files jsonb := coalesce(p_files, '[]'::jsonb);
  f jsonb;
  version_obj jsonb;
  sub_id uuid;
begin
  if uid is null then raise exception 'signed_out'; end if;
  select * into p from public.profiles where id = uid;
  if p.id is null or p.kind <> 'user' then raise exception 'wrong_role'; end if;
  if not private.can_workshop(p) then raise exception 'not_eligible'; end if;

  select * into c from public.workshop_cohorts where id = p_cohort_id and workshop_id = p_workshop_id;
  if c.id is null then raise exception 'not_found'; end if;
  if now() > c.deadline then raise exception 'deadline_passed'; end if;
  select * into w from public.workshops where id = p_workshop_id;
  select * into st from public.workshop_starts where user_id = uid and cohort_id = p_cohort_id;
  if st.user_id is not null and now() > private.personal_deadline(st.started_at, w.time_limit_days, c.deadline) then
    raise exception 'time_up';
  end if;

  if jsonb_typeof(files) <> 'array' or jsonb_array_length(files) > 5 then raise exception 'too_many_files'; end if;
  for f in select value from jsonb_array_elements(files) loop
    if coalesce(f->>'path', '') not like uid::text || '/%' or position('..' in f->>'path') > 0 or char_length(f->>'path') > 300
       or char_length(coalesce(f->>'name', '')) not between 1 and 120 then
      raise exception 'file_type';
    end if;
    if jsonb_typeof(f->'size') <> 'number' or (f->>'size')::bigint < 0 or (f->>'size')::bigint > 52428800 then
      raise exception 'file_too_big';
    end if;
  end loop;

  -- Owner rules (checkSubmission() in src/domain/course.js).
  rules := private.normalize_rules(w.submit_rules);
  if rules->>'text' = 'off' and body <> '' then raise exception 'text_off'; end if;
  if rules->>'link' = 'off' and link <> '' then raise exception 'link_off'; end if;
  if rules->>'files' = 'off' and jsonb_array_length(files) > 0 then raise exception 'files_off'; end if;
  if rules->>'text' = 'required' and body = '' then raise exception 'need_text'; end if;
  if rules->>'link' = 'required' and link = '' then raise exception 'need_link'; end if;
  if rules->>'files' = 'required' and jsonb_array_length(files) = 0 then raise exception 'need_files'; end if;
  if link <> '' and (link !~* '^https?://\S+$' or char_length(link) > 300) then raise exception 'bad_url'; end if;
  if exists (select 1 from jsonb_array_elements(files) x
             where not (rules->'fileKinds') ? private.file_kind(coalesce(x->>'type', ''), coalesce(x->>'name', ''))) then
    raise exception 'file_kind';
  end if;
  if body = '' and link = '' and jsonb_array_length(files) = 0 then raise exception 'empty'; end if;

  if st.user_id is null then
    insert into public.workshop_starts (user_id, workshop_id, cohort_id) values (uid, p_workshop_id, p_cohort_id)
    on conflict (user_id, cohort_id) do nothing;
  end if;

  version_obj := jsonb_build_object('text', coalesce(p_text, ''), 'at', now());
  if link <> '' then version_obj := version_obj || jsonb_build_object('link', link); end if;
  if jsonb_array_length(files) > 0 then
    version_obj := version_obj || jsonb_build_object('files', (
      select jsonb_agg(jsonb_build_object('path', x->>'path', 'name', x->>'name', 'type', coalesce(x->>'type', ''), 'size', (x->>'size')::bigint))
      from jsonb_array_elements(files) x
    ));
  end if;

  insert into public.submissions (workshop_id, cohort_id, user_id, versions)
  values (p_workshop_id, p_cohort_id, uid, jsonb_build_array(version_obj))
  on conflict (user_id, workshop_id, cohort_id) do update
    set versions = public.submissions.versions || jsonb_build_array(version_obj), updated_at = now()
  returning id into sub_id;
  return sub_id;
end;
$$;

-- ---------- Admin: course mode/location, workshop course + rules + time limit ----------
drop function if exists public.admin_course_save(text, text, text, text, text, int, boolean, text, int, int);

create or replace function public.admin_course_save(
  p_id text, p_field_id text, p_title text, p_provider text, p_url text, p_hours int, p_free boolean,
  p_axis_id text, p_from int, p_to int, p_mode text default 'online', p_location text default '', p_schedule text default ''
)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  t text := btrim(coalesce(p_title, ''));
  pr text := btrim(coalesce(p_provider, ''));
  u text := btrim(coalesce(p_url, ''));
  loc text := btrim(coalesce(p_location, ''));
  cid text;
begin
  if not private.is_admin() then raise exception 'wrong_role'; end if;
  if t = '' or pr = '' then raise exception 'empty'; end if;
  if u !~* '^https?://\S+$' then raise exception 'bad_url'; end if;
  if p_mode not in ('online', 'onsite') then raise exception 'bad_mode'; end if;
  if p_mode = 'onsite' and loc = '' then raise exception 'need_location'; end if;
  if p_from is null or p_to is null or p_from < 0 or p_to > 4 or p_from >= p_to or p_hours is null or p_hours <= 0 then
    raise exception 'bad_range';
  end if;
  cid := coalesce(nullif(btrim(coalesce(p_id, '')), ''), 'c-' || replace(gen_random_uuid()::text, '-', ''));
  insert into public.courses (id, field_id, title, provider, url, axes, hours, free, mode, location, schedule)
  values (cid, p_field_id, left(t, 120), left(pr, 80), left(u, 300),
    jsonb_build_array(jsonb_build_object('axisId', p_axis_id, 'from', p_from, 'to', p_to)), p_hours, coalesce(p_free, false),
    p_mode, case when p_mode = 'onsite' then left(loc, 120) else '' end, left(btrim(coalesce(p_schedule, '')), 120))
  on conflict (id) do update
    set field_id = excluded.field_id, title = excluded.title, provider = excluded.provider, url = excluded.url, axes = excluded.axes,
        hours = excluded.hours, free = excluded.free, mode = excluded.mode, location = excluded.location, schedule = excluded.schedule;
  return cid;
end;
$$;

drop function if exists public.admin_workshop_save(text, text, text, jsonb, text, jsonb, jsonb, date);

create or replace function public.admin_workshop_save(
  p_title text, p_track text, p_field_id text, p_axes jsonb, p_course_ref text, p_outcomes jsonb, p_rubric jsonb, p_deadline date,
  p_course_id text default null, p_time_limit_days int default 7, p_submit_rules jsonb default '{}'::jsonb
)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  t text := btrim(coalesce(p_title, ''));
  tr text := btrim(coalesce(p_track, ''));
  w_sum int := 0;
  r_item jsonb;
  wid text;
  cid text;
  cov int;
begin
  if not private.is_admin() then raise exception 'wrong_role'; end if;
  if t = '' or tr = '' then raise exception 'empty'; end if;
  if p_deadline is null then raise exception 'bad_birthdate'; end if;
  if p_course_id is null or not exists (select 1 from public.courses where id = p_course_id) then raise exception 'need_course'; end if;
  if p_time_limit_days is null or p_time_limit_days < 1 or p_time_limit_days > 60 then raise exception 'bad_range'; end if;
  if jsonb_typeof(p_rubric) <> 'array' or jsonb_array_length(p_rubric) = 0 then raise exception 'bad_rubric'; end if;
  for r_item in select value from jsonb_array_elements(p_rubric) loop
    if coalesce((r_item->>'weight')::int, 0) <= 0 or jsonb_typeof(r_item->'keywords') <> 'array' or jsonb_array_length(r_item->'keywords') = 0 then
      raise exception 'bad_rubric';
    end if;
    w_sum := w_sum + (r_item->>'weight')::int;
  end loop;
  if w_sum <> 100 then raise exception 'bad_rubric'; end if;

  wid := 'w-' || replace(gen_random_uuid()::text, '-', '');
  cid := 'c-' || replace(gen_random_uuid()::text, '-', '');
  select 1 + (count(*)::int % 3) into cov from public.workshops;

  insert into public.workshops (id, title, track, cover, field_id, axes, target_level, course_ref, learning_outcomes, rubric,
                                course_id, owner_id, time_limit_days, submit_rules)
  values (
    wid, left(t, 120), left(tr, 40), cov, p_field_id, coalesce(p_axes, '[]'::jsonb), 2, btrim(coalesce(p_course_ref, '')),
    coalesce(p_outcomes, '[]'::jsonb),
    (select jsonb_agg(jsonb_build_object('id', wid || 'r' || ord, 'label', val->>'label', 'weight', (val->>'weight')::int, 'keywords', val->'keywords') order by ord)
     from jsonb_array_elements(p_rubric) with ordinality as x(val, ord)),
    p_course_id, auth.uid(), p_time_limit_days, private.normalize_rules(p_submit_rules)
  );
  insert into public.workshop_cohorts (id, workshop_id, starts_at, deadline, sponsor_employer_id)
  values (cid, wid, now(), (p_deadline::text || ' 23:59:59+07')::timestamptz, null);
  return wid;
end;
$$;

-- ---------- Grants ----------
revoke all on function private.can_employ(public.profiles) from public, anon, authenticated;
revoke all on function private.normalize_rules(jsonb) from public, anon, authenticated;
revoke all on function private.file_kind(text, text) from public, anon, authenticated;
revoke all on function public.submit_version(text, text, text, jsonb, text) from public, anon;
grant execute on function public.submit_version(text, text, text, jsonb, text) to authenticated;
revoke all on function public.admin_course_save(text, text, text, text, text, int, boolean, text, int, int, text, text, text) from public, anon;
grant execute on function public.admin_course_save(text, text, text, text, text, int, boolean, text, int, int, text, text, text) to authenticated;
revoke all on function public.admin_workshop_save(text, text, text, jsonb, text, jsonb, jsonb, date, text, int, jsonb) from public, anon;
grant execute on function public.admin_workshop_save(text, text, text, jsonb, text, jsonb, jsonb, date, text, int, jsonb) to authenticated;

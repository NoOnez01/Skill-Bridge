-- Part 2: Shared workshops, cohorts, submissions, grades, skill assessments, and skill preferences.
-- Visibility (spec §3):
--   workshops & cohorts: readable by anon + authenticated; writable by admin (Part 5 adds admin RPCs).
--   submissions: readable by authenticated; writable by owner via submit_version / record_grade RPCs.
--   skill_prefs: readable by authenticated; writable by owner via set_target_field / set_hide_graph RPCs.
--   skill_assessments: readable by owner, admin, or authenticated when owner's hide_graph is false.

create table if not exists public.workshops (
  id                text primary key,
  title             text not null check (char_length(btrim(title)) between 1 and 120),
  track             text not null check (char_length(btrim(track)) between 1 and 40),
  cover             int not null default 1,
  field_id          text not null,
  axes              jsonb not null default '[]'::jsonb,
  target_level      int not null default 2 check (target_level between 1 and 4),
  course_ref        text not null default '',
  learning_outcomes jsonb not null default '[]'::jsonb,
  rubric            jsonb not null,
  created_at        timestamptz not null default now()
);

create table if not exists public.workshop_cohorts (
  id                  text primary key,
  workshop_id         text not null references public.workshops (id) on delete cascade,
  starts_at           timestamptz not null default now(),
  deadline            timestamptz not null,
  sponsor_employer_id uuid references public.profiles (id) on delete set null,
  created_at          timestamptz not null default now()
);

create table if not exists public.submissions (
  id          uuid primary key default gen_random_uuid(),
  workshop_id text not null references public.workshops (id) on delete cascade,
  cohort_id   text not null references public.workshop_cohorts (id) on delete cascade,
  user_id     uuid not null references public.profiles (id) on delete cascade,
  versions    jsonb not null default '[]'::jsonb,
  grades      jsonb not null default '[]'::jsonb,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  unique (user_id, workshop_id, cohort_id)
);

create table if not exists public.skill_prefs (
  user_id         uuid primary key references public.profiles (id) on delete cascade,
  target_field_id text,
  hide_graph      boolean not null default false,
  updated_at      timestamptz not null default now()
);

create table if not exists public.skill_assessments (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references public.profiles (id) on delete cascade,
  field_id    text not null,
  kind        text not null check (kind in ('full', 'axis')),
  axis_id     text,
  result      jsonb not null,
  attachments jsonb not null default '[]'::jsonb,
  at          timestamptz not null default now()
);
create index if not exists skill_assessments_user_at on public.skill_assessments (user_id, at);

-- ---------- RLS ----------
alter table public.workshops enable row level security;
alter table public.workshop_cohorts enable row level security;
alter table public.submissions enable row level security;
alter table public.skill_prefs enable row level security;
alter table public.skill_assessments enable row level security;

create policy "read workshops" on public.workshops
  for select to anon, authenticated using (true);

create policy "read workshop_cohorts" on public.workshop_cohorts
  for select to anon, authenticated using (true);

create policy "read submissions" on public.submissions
  for select to authenticated using (true);

create policy "read skill_prefs" on public.skill_prefs
  for select to authenticated using (true);

create policy "read skill_assessments" on public.skill_assessments
  for select to authenticated using (
    user_id = (select auth.uid())
    or private.is_admin()
    or not coalesce((select sp.hide_graph from public.skill_prefs sp where sp.user_id = skill_assessments.user_id), false)
  );

-- ---------- Seed initial workshops & cohorts (same content as seed.js, no demo sponsor) ----------
insert into public.workshops (id, title, track, cover, field_id, axes, target_level, course_ref, learning_outcomes, rubric)
values
  (
    'w1',
    'ออกแบบโปสเตอร์ประชาสัมพันธ์ร้านชุมชน',
    'กราฟิก',
    1,
    'design',
    '["design.principles", "design.type-colour"]'::jsonb,
    2,
    'คอร์สพื้นฐานการออกแบบกราฟิก บทที่ 3–5',
    '["เลือกชุดสีและฟอนต์ให้เข้ากับแบรนด์", "จัดวางองค์ประกอบด้วยกริด", "อธิบายแนวคิดให้ลูกค้าเข้าใจ"]'::jsonb,
    '[
      {"id": "w1a", "label": "องค์ประกอบภาพ (สี ฟอนต์ กริด)", "weight": 50, "keywords": ["สี", "ฟอนต์", "กริด"]},
      {"id": "w1b", "label": "ตอบโจทย์กลุ่มลูกค้า", "weight": 30, "keywords": ["ลูกค้า", "กลุ่มเป้าหมาย"]},
      {"id": "w1c", "label": "อธิบายแนวคิด", "weight": 20, "keywords": ["แนวคิด", "เหตุผล"]}
    ]'::jsonb
  ),
  (
    'w2',
    'วางแผนโพสต์โซเชียลมีเดีย 2 สัปดาห์',
    'การตลาดดิจิทัล',
    2,
    'marketing',
    '["marketing.social", "marketing.analytics"]'::jsonb,
    2,
    'คอร์สการตลาดออนไลน์สำหรับธุรกิจเล็ก บทที่ 2',
    '["กำหนดกลุ่มเป้าหมาย", "วางปฏิทินคอนเทนต์", "ตั้งตัวชี้วัดที่วัดได้"]'::jsonb,
    '[
      {"id": "w2a", "label": "กลุ่มเป้าหมายชัดเจน", "weight": 40, "keywords": ["กลุ่มเป้าหมาย", "อายุ", "พฤติกรรม"]},
      {"id": "w2b", "label": "ปฏิทินคอนเทนต์", "weight": 30, "keywords": ["ปฏิทิน", "สัปดาห์"]},
      {"id": "w2c", "label": "ตัวชี้วัด", "weight": 30, "keywords": ["ยอดเข้าถึง", "ยอดขาย", "kpi"]}
    ]'::jsonb
  ),
  (
    'w3',
    'ทำหน้าเว็บแนะนำร้านแบบรองรับมือถือ',
    'พัฒนาเว็บ',
    3,
    'software',
    '["software.web", "software.projects"]'::jsonb,
    2,
    'คอร์ส HTML/CSS เบื้องต้น บทที่ 4–6',
    '["เขียน HTML ที่มีโครงสร้างชัด", "ใช้ CSS ให้แสดงผลดีบนมือถือ", "ทดสอบบนหลายขนาดจอ"]'::jsonb,
    '[
      {"id": "w3a", "label": "โครงสร้าง HTML", "weight": 40, "keywords": ["header", "section", "footer"]},
      {"id": "w3b", "label": "รองรับมือถือ", "weight": 40, "keywords": ["responsive", "มือถือ", "media"]},
      {"id": "w3c", "label": "การทดสอบ", "weight": 20, "keywords": ["ทดสอบ"]}
    ]'::jsonb
  )
on conflict (id) do nothing;

insert into public.workshop_cohorts (id, workshop_id, starts_at, deadline, sponsor_employer_id)
values
  ('c1', 'w1', now() - interval '20 days', ((private.bangkok_today() + 22)::text || ' 23:59:59+07')::timestamptz, null),
  ('c2', 'w2', now() - interval '20 days', ((private.bangkok_today() + 17)::text || ' 23:59:59+07')::timestamptz, null),
  ('c3', 'w3', now() - interval '20 days', ((private.bangkok_today() + 33)::text || ' 23:59:59+07')::timestamptz, null)
on conflict (id) do nothing;

-- ---------- Helpers ----------
create or replace function private.can_workshop(p public.profiles)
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
  if tier = 'blocked' or tier is null then return false; end if;
  if tier <> 'adult' and not p.guardian_verified then return false; end if;
  return true;
end;
$$;

create or replace function private.workshops_json()
returns jsonb
language sql
stable
set search_path = ''
as $$
  select coalesce(jsonb_agg(
    jsonb_build_object(
      'id', w.id,
      'title', w.title,
      'track', w.track,
      'cover', w.cover,
      'fieldId', w.field_id,
      'axes', w.axes,
      'targetLevel', w.target_level,
      'courseRef', w.course_ref,
      'learningOutcomes', w.learning_outcomes,
      'rubric', w.rubric,
      'cohorts', coalesce((
        select jsonb_agg(
          jsonb_build_object(
            'id', c.id,
            'startsAt', c.starts_at,
            'deadline', c.deadline,
            'sponsorEmployerId', c.sponsor_employer_id
          )
          order by c.starts_at asc
        )
        from public.workshop_cohorts c
        where c.workshop_id = w.id
      ), '[]'::jsonb)
    )
    order by w.created_at asc, w.id asc
  ), '[]'::jsonb)
  from public.workshops w
$$;

-- ---------- RPCs: Workshops & Submissions ----------
create or replace function public.submit_version(p_workshop_id text, p_cohort_id text, p_text text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  p public.profiles;
  c public.workshop_cohorts;
  body text := btrim(coalesce(p_text, ''));
  sub_id uuid;
begin
  if uid is null then raise exception 'signed_out'; end if;
  select * into p from public.profiles where id = uid;
  if p.id is null or p.kind <> 'user' then raise exception 'wrong_role'; end if;
  if not private.can_workshop(p) then raise exception 'not_eligible'; end if;

  select * into c from public.workshop_cohorts where id = p_cohort_id and workshop_id = p_workshop_id;
  if c.id is null then raise exception 'not_found'; end if;
  if now() > c.deadline then raise exception 'deadline_passed'; end if;
  if body = '' then raise exception 'empty'; end if;

  insert into public.submissions (workshop_id, cohort_id, user_id, versions)
  values (p_workshop_id, p_cohort_id, uid, jsonb_build_array(jsonb_build_object('text', p_text, 'at', now())))
  on conflict (user_id, workshop_id, cohort_id) do update
    set versions = public.submissions.versions || jsonb_build_array(jsonb_build_object('text', p_text, 'at', now())),
        updated_at = now()
  returning id into sub_id;

  return sub_id;
end;
$$;

create or replace function public.record_grade(p_submission_id uuid, p_total int, p_criteria jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  sub public.submissions;
  v_count int;
  v_idx int;
  grade_obj jsonb;
begin
  if uid is null then raise exception 'signed_out'; end if;
  select * into sub from public.submissions where id = p_submission_id for update;
  if sub.id is null then raise exception 'not_found'; end if;
  if sub.user_id <> uid then raise exception 'wrong_role'; end if;

  v_count := jsonb_array_length(sub.versions);
  if v_count = 0 then raise exception 'no_version'; end if;
  v_idx := v_count - 1;

  if exists (
    select 1 from jsonb_array_elements(sub.grades) g
    where (g->>'versionIndex')::int = v_idx
  ) then
    raise exception 'already_graded';
  end if;

  if jsonb_array_length(sub.grades) >= 3 then
    raise exception 'limit_reached';
  end if;

  if p_total is null or p_total < 0 or p_total > 100 or jsonb_typeof(p_criteria) <> 'array' then
    raise exception 'invalid_result';
  end if;

  grade_obj := jsonb_build_object(
    'versionIndex', v_idx,
    'total', p_total,
    'criteria', p_criteria,
    'at', now()
  );

  update public.submissions
     set grades = grades || jsonb_build_array(grade_obj),
         updated_at = now()
   where id = sub.id;

  return grade_obj;
end;
$$;

-- ---------- RPCs: Skill Assessments & Preferences ----------
create or replace function public.save_assessment(
  p_field_id text,
  p_kind text,
  p_axis_id text,
  p_result jsonb,
  p_attachments jsonb default '[]'::jsonb
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  cur_month text := to_char(now() at time zone 'Asia/Bangkok', 'YYYY-MM');
  used_count int;
  att jsonb := coalesce(p_attachments, '[]'::jsonb);
  ax jsonb;
  ev jsonb;
  new_id uuid;
begin
  if uid is null then raise exception 'signed_out'; end if;
  perform 1 from public.profiles where id = uid for update;
  if not found then raise exception 'wrong_role'; end if;

  if p_kind not in ('full', 'axis') then raise exception 'invalid_result'; end if;
  if jsonb_typeof(p_result) <> 'object' or p_result->>'fieldId' <> p_field_id or jsonb_typeof(p_result->'axes') <> 'array' then
    raise exception 'invalid_result';
  end if;
  if jsonb_typeof(att) <> 'array' or jsonb_array_length(att) > 3 then
    raise exception 'too_many';
  end if;

  for ax in select value from jsonb_array_elements(p_result->'axes') loop
    if ax->'level' is not null and jsonb_typeof(ax->'level') <> 'null' then
      if (ax->>'level')::int < 0 or (ax->>'level')::int > 4 then
        raise exception 'invalid_result';
      end if;
      if jsonb_typeof(ax->'evidence') <> 'array' or jsonb_array_length(ax->'evidence') = 0 then
        raise exception 'invalid_result';
      end if;
      for ev in select value from jsonb_array_elements(ax->'evidence') loop
        if btrim(coalesce(ev->>'quote', '')) = '' then
          raise exception 'invalid_result';
        end if;
      end loop;
    end if;
  end loop;

  select count(*) into used_count
  from public.skill_assessments
  where user_id = uid
    and kind = p_kind
    and to_char(at at time zone 'Asia/Bangkok', 'YYYY-MM') = cur_month;

  if (p_kind = 'full' and used_count >= 3) or (p_kind = 'axis' and used_count >= 5) then
    raise exception 'quota_full';
  end if;

  insert into public.skill_assessments (user_id, field_id, kind, axis_id, result, attachments)
  values (uid, p_field_id, p_kind, p_axis_id, p_result, att)
  returning id into new_id;

  insert into public.skill_prefs (user_id, target_field_id, hide_graph)
  values (uid, case when p_kind = 'full' then p_field_id else null end, false)
  on conflict (user_id) do update
    set target_field_id = coalesce(public.skill_prefs.target_field_id, excluded.target_field_id),
        updated_at = now();

  return new_id;
end;
$$;

create or replace function public.set_target_field(p_field_id text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
begin
  if uid is null then raise exception 'signed_out'; end if;
  if btrim(coalesce(p_field_id, '')) = '' then raise exception 'not_found'; end if;
  insert into public.skill_prefs (user_id, target_field_id, hide_graph)
  values (uid, p_field_id, false)
  on conflict (user_id) do update
    set target_field_id = excluded.target_field_id,
        updated_at = now();
  return true;
end;
$$;

create or replace function public.set_hide_graph(p_hide boolean)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
begin
  if uid is null then raise exception 'signed_out'; end if;
  insert into public.skill_prefs (user_id, hide_graph)
  values (uid, coalesce(p_hide, false))
  on conflict (user_id) do update
    set hide_graph = excluded.hide_graph,
        updated_at = now();
  return true;
end;
$$;

-- ---------- Landing & Snapshot ----------
create or replace function public.public_landing()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'now', now(),
    'workshops', private.workshops_json()
  )
$$;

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

  return jsonb_build_object(
    'now', now(),
    'me', me_row,
    'people', people_rows,
    'workshops', private.workshops_json(),
    'submissions', sub_rows,
    'assessments', assess_rows,
    'skillPrefs', pref_rows
  );
end;
$$;

revoke all on function public.submit_version(text, text, text) from public, anon;
grant execute on function public.submit_version(text, text, text) to authenticated;
revoke all on function public.record_grade(uuid, int, jsonb) from public, anon;
grant execute on function public.record_grade(uuid, int, jsonb) to authenticated;
revoke all on function public.save_assessment(text, text, text, jsonb, jsonb) from public, anon;
grant execute on function public.save_assessment(text, text, text, jsonb, jsonb) to authenticated;
revoke all on function public.set_target_field(text) from public, anon;
grant execute on function public.set_target_field(text) to authenticated;
revoke all on function public.set_hide_graph(boolean) from public, anon;
grant execute on function public.set_hide_graph(boolean) to authenticated;
revoke all on function public.public_landing() from public;
grant execute on function public.public_landing() to anon, authenticated;

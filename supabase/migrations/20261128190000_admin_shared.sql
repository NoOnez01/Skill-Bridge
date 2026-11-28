-- Part 5: Admin shared data (courses, problem_reviews, audits, profile_views, KPIs, admin RPCs).
-- Visibility (spec §3):
--   courses: everyone (including anon); writable by admin.
--   problem_reviews: authenticated; writable by admin.
--   audits & profile_views: readable by admin; profile_views writable by employer via track_view; audits writable by admin.

create table if not exists public.courses (
  id         text primary key,
  field_id   text not null,
  title      text not null check (char_length(btrim(title)) between 1 and 120),
  provider   text not null check (char_length(btrim(provider)) between 1 and 80),
  url        text not null check (url ~* '^https?://\S+$' or url = '#'),
  axes       jsonb not null default '[]'::jsonb,
  hours      int not null check (hours > 0),
  free       boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.problem_reviews (
  problem_id  text primary key,
  reviewed    boolean not null default true,
  reviewed_by uuid references public.profiles (id) on delete set null,
  updated_at  timestamptz not null default now()
);

create table if not exists public.audits (
  id     uuid primary key default gen_random_uuid(),
  kind   text not null check (kind in ('grade', 'assessment')),
  ref_id text not null,
  verdict text not null check (verdict in ('ok', 'wrong')),
  note   text not null default '',
  by_id  uuid not null references public.profiles (id) on delete cascade,
  at     timestamptz not null default now()
);

create table if not exists public.profile_views (
  id          uuid primary key default gen_random_uuid(),
  employer_id uuid not null references public.profiles (id) on delete cascade,
  user_id     uuid not null references public.profiles (id) on delete cascade,
  at          timestamptz not null default now()
);

-- ---------- RLS ----------
alter table public.courses enable row level security;
alter table public.problem_reviews enable row level security;
alter table public.audits enable row level security;
alter table public.profile_views enable row level security;

create policy "read courses" on public.courses
  for select to anon, authenticated using (true);

create policy "read problem_reviews" on public.problem_reviews
  for select to authenticated using (true);

create policy "read audits admin" on public.audits
  for select to authenticated using (private.is_admin());

create policy "read profile_views admin" on public.profile_views
  for select to authenticated using (private.is_admin());

-- ---------- Seed initial mock courses (same as src/data/skills/courses.js) ----------
insert into public.courses (id, field_id, title, provider, url, axes, hours, free) values
('c-software-1', 'software', 'พื้นฐาน: Programming และ Statistics', 'LearnHub (สมมติ)', '#', '[{"axisId":"software.programming","from":0,"to":2},{"axisId":"software.statistics","from":0,"to":2}]'::jsonb, 6, true),
('c-software-2', 'software', 'ลงมือทำจริง: Databases และ Projects', 'ThaiSkill Online (สมมติ)', '#', '[{"axisId":"software.databases","from":1,"to":3},{"axisId":"software.projects","from":1,"to":3}]'::jsonb, 12, true),
('c-software-3', 'software', 'ขั้นสูง: Web และ Versioning', 'OpenClass (สมมติ)', '#', '[{"axisId":"software.web","from":2,"to":4},{"axisId":"software.versioning","from":2,"to":4}]'::jsonb, 20, false),
('c-software-4', 'software', 'รวมทักษะ: Programming และ Projects และ Versioning', 'LearnHub (สมมติ)', '#', '[{"axisId":"software.programming","from":1,"to":3},{"axisId":"software.projects","from":1,"to":3},{"axisId":"software.versioning","from":1,"to":3}]'::jsonb, 10, false),
('c-data-1', 'data', 'พื้นฐาน: วิเคราะห์ข้อมูล และ สถิติ', 'ThaiSkill Online (สมมติ)', '#', '[{"axisId":"data.analysis","from":0,"to":2},{"axisId":"data.statistics","from":0,"to":2}]'::jsonb, 6, true),
('c-data-2', 'data', 'ลงมือทำจริง: SQL และ แสดงผลข้อมูล', 'OpenClass (สมมติ)', '#', '[{"axisId":"data.sql","from":1,"to":3},{"axisId":"data.visualisation","from":1,"to":3}]'::jsonb, 12, true),
('c-data-3', 'data', 'ขั้นสูง: เครื่องมือ และ สื่อสารผล', 'LearnHub (สมมติ)', '#', '[{"axisId":"data.tools","from":2,"to":4},{"axisId":"data.storytelling","from":2,"to":4}]'::jsonb, 20, false),
('c-data-4', 'data', 'รวมทักษะ: วิเคราะห์ข้อมูล และ แสดงผลข้อมูล และ สื่อสารผล', 'ThaiSkill Online (สมมติ)', '#', '[{"axisId":"data.analysis","from":1,"to":3},{"axisId":"data.visualisation","from":1,"to":3},{"axisId":"data.storytelling","from":1,"to":3}]'::jsonb, 10, false),
('c-design-1', 'design', 'พื้นฐาน: หลักการออกแบบ และ ตัวอักษรและสี', 'OpenClass (สมมติ)', '#', '[{"axisId":"design.principles","from":0,"to":2},{"axisId":"design.type-colour","from":0,"to":2}]'::jsonb, 6, true),
('c-design-2', 'design', 'ลงมือทำจริง: เครื่องมือออกแบบ และ ออกแบบเพื่อผู้ใช้', 'LearnHub (สมมติ)', '#', '[{"axisId":"design.tools","from":1,"to":3},{"axisId":"design.ux","from":1,"to":3}]'::jsonb, 12, true),
('c-design-3', 'design', 'ขั้นสูง: อัตลักษณ์แบรนด์ และ นำเสนองาน', 'ThaiSkill Online (สมมติ)', '#', '[{"axisId":"design.brand","from":2,"to":4},{"axisId":"design.presenting","from":2,"to":4}]'::jsonb, 20, false),
('c-design-4', 'design', 'รวมทักษะ: หลักการออกแบบ และ ออกแบบเพื่อผู้ใช้ และ นำเสนองาน', 'OpenClass (สมมติ)', '#', '[{"axisId":"design.principles","from":1,"to":3},{"axisId":"design.ux","from":1,"to":3},{"axisId":"design.presenting","from":1,"to":3}]'::jsonb, 10, false),
('c-marketing-1', 'marketing', 'พื้นฐาน: วางกลยุทธ์ และ คอนเทนต์โซเชียล', 'LearnHub (สมมติ)', '#', '[{"axisId":"marketing.strategy","from":0,"to":2},{"axisId":"marketing.social","from":0,"to":2}]'::jsonb, 6, true),
('c-marketing-2', 'marketing', 'ลงมือทำจริง: โฆษณาออนไลน์ และ วิเคราะห์ผล', 'ThaiSkill Online (สมมติ)', '#', '[{"axisId":"marketing.ads","from":1,"to":3},{"axisId":"marketing.analytics","from":1,"to":3}]'::jsonb, 12, true),
('c-marketing-3', 'marketing', 'ขั้นสูง: SEO และ เข้าใจลูกค้า', 'OpenClass (สมมติ)', '#', '[{"axisId":"marketing.seo","from":2,"to":4},{"axisId":"marketing.customer","from":2,"to":4}]'::jsonb, 20, false),
('c-marketing-4', 'marketing', 'รวมทักษะ: วางกลยุทธ์ และ วิเคราะห์ผล และ เข้าใจลูกค้า', 'LearnHub (สมมติ)', '#', '[{"axisId":"marketing.strategy","from":1,"to":3},{"axisId":"marketing.analytics","from":1,"to":3},{"axisId":"marketing.customer","from":1,"to":3}]'::jsonb, 10, false),
('c-content-1', 'content', 'พื้นฐาน: การเขียน และ ภาษาอังกฤษ', 'ThaiSkill Online (สมมติ)', '#', '[{"axisId":"content.writing","from":0,"to":2},{"axisId":"content.english","from":0,"to":2}]'::jsonb, 6, true),
('c-content-2', 'content', 'ลงมือทำจริง: การแปล และ ตัดต่อวิดีโอ', 'OpenClass (สมมติ)', '#', '[{"axisId":"content.translation","from":1,"to":3},{"axisId":"content.video","from":1,"to":3}]'::jsonb, 12, true),
('c-content-3', 'content', 'ขั้นสูง: เล่าเรื่อง และ ตรวจทาน', 'LearnHub (สมมติ)', '#', '[{"axisId":"content.story","from":2,"to":4},{"axisId":"content.editing","from":2,"to":4}]'::jsonb, 20, false),
('c-content-4', 'content', 'รวมทักษะ: การเขียน และ ตัดต่อวิดีโอ และ ตรวจทาน', 'ThaiSkill Online (สมมติ)', '#', '[{"axisId":"content.writing","from":1,"to":3},{"axisId":"content.video","from":1,"to":3},{"axisId":"content.editing","from":1,"to":3}]'::jsonb, 10, false),
('c-business-1', 'business', 'พื้นฐาน: บัญชีพื้นฐาน และ การเงินและงบประมาณ', 'OpenClass (สมมติ)', '#', '[{"axisId":"business.accounting","from":0,"to":2},{"axisId":"business.finance","from":0,"to":2}]'::jsonb, 6, true),
('c-business-2', 'business', 'ลงมือทำจริง: สเปรดชีต และ วิเคราะห์ธุรกิจ', 'LearnHub (สมมติ)', '#', '[{"axisId":"business.spreadsheet","from":1,"to":3},{"axisId":"business.analysis","from":1,"to":3}]'::jsonb, 12, true),
('c-business-3', 'business', 'ขั้นสูง: เอกสารและภาษี และ สื่อสารในองค์กร', 'ThaiSkill Online (สมมติ)', '#', '[{"axisId":"business.tax-docs","from":2,"to":4},{"axisId":"business.communication","from":2,"to":4}]'::jsonb, 20, false),
('c-business-4', 'business', 'รวมทักษะ: บัญชีพื้นฐาน และ วิเคราะห์ธุรกิจ และ สื่อสารในองค์กร', 'OpenClass (สมมติ)', '#', '[{"axisId":"business.accounting","from":1,"to":3},{"axisId":"business.analysis","from":1,"to":3},{"axisId":"business.communication","from":1,"to":3}]'::jsonb, 10, false),
('c-sales-1', 'sales', 'พื้นฐาน: การขาย และ บริการลูกค้า', 'LearnHub (สมมติ)', '#', '[{"axisId":"sales.selling","from":0,"to":2},{"axisId":"sales.service","from":0,"to":2}]'::jsonb, 6, true),
('c-sales-2', 'sales', 'ลงมือทำจริง: การเจรจา และ ความรู้สินค้า', 'ThaiSkill Online (สมมติ)', '#', '[{"axisId":"sales.negotiation","from":1,"to":3},{"axisId":"sales.product","from":1,"to":3}]'::jsonb, 12, true),
('c-sales-3', 'sales', 'ขั้นสูง: ระบบลูกค้า (CRM) และ จัดการข้อร้องเรียน', 'OpenClass (สมมติ)', '#', '[{"axisId":"sales.crm","from":2,"to":4},{"axisId":"sales.complaints","from":2,"to":4}]'::jsonb, 20, false),
('c-sales-4', 'sales', 'รวมทักษะ: การขาย และ ความรู้สินค้า และ จัดการข้อร้องเรียน', 'LearnHub (สมมติ)', '#', '[{"axisId":"sales.selling","from":1,"to":3},{"axisId":"sales.product","from":1,"to":3},{"axisId":"sales.complaints","from":1,"to":3}]'::jsonb, 10, false),
('c-tourism-1', 'tourism', 'พื้นฐาน: บริการแขก และ ภาษาต่างประเทศ', 'ThaiSkill Online (สมมติ)', '#', '[{"axisId":"tourism.hospitality","from":0,"to":2},{"axisId":"tourism.languages","from":0,"to":2}]'::jsonb, 6, true),
('c-tourism-2', 'tourism', 'ลงมือทำจริง: ความรู้ท้องถิ่น และ จัดการการจอง', 'OpenClass (สมมติ)', '#', '[{"axisId":"tourism.local","from":1,"to":3},{"axisId":"tourism.booking","from":1,"to":3}]'::jsonb, 12, true),
('c-tourism-3', 'tourism', 'ขั้นสูง: แก้ปัญหาเฉพาะหน้า และ ความปลอดภัย', 'LearnHub (สมมติ)', '#', '[{"axisId":"tourism.problem","from":2,"to":4},{"axisId":"tourism.safety","from":2,"to":4}]'::jsonb, 20, false),
('c-tourism-4', 'tourism', 'รวมทักษะ: บริการแขก และ จัดการการจอง และ ความปลอดภัย', 'ThaiSkill Online (สมมติ)', '#', '[{"axisId":"tourism.hospitality","from":1,"to":3},{"axisId":"tourism.booking","from":1,"to":3},{"axisId":"tourism.safety","from":1,"to":3}]'::jsonb, 10, false),
('c-education-1', 'education', 'พื้นฐาน: ความรู้ในวิชา และ ออกแบบการสอน', 'OpenClass (สมมติ)', '#', '[{"axisId":"education.subject","from":0,"to":2},{"axisId":"education.design","from":0,"to":2}]'::jsonb, 6, true),
('c-education-2', 'education', 'ลงมือทำจริง: อธิบายให้เข้าใจ และ วัดผล', 'LearnHub (สมมติ)', '#', '[{"axisId":"education.explaining","from":1,"to":3},{"axisId":"education.assessment","from":1,"to":3}]'::jsonb, 12, true),
('c-education-3', 'education', 'ขั้นสูง: ดูแลผู้เรียน และ สื่อการสอน', 'ThaiSkill Online (สมมติ)', '#', '[{"axisId":"education.care","from":2,"to":4},{"axisId":"education.media","from":2,"to":4}]'::jsonb, 20, false),
('c-education-4', 'education', 'รวมทักษะ: ความรู้ในวิชา และ วัดผล และ สื่อการสอน', 'OpenClass (สมมติ)', '#', '[{"axisId":"education.subject","from":1,"to":3},{"axisId":"education.assessment","from":1,"to":3},{"axisId":"education.media","from":1,"to":3}]'::jsonb, 10, false),
('c-health-1', 'health', 'พื้นฐาน: ดูแลพื้นฐาน และ ปฐมพยาบาล', 'LearnHub (สมมติ)', '#', '[{"axisId":"health.basic-care","from":0,"to":2},{"axisId":"health.first-aid","from":0,"to":2}]'::jsonb, 6, true),
('c-health-2', 'health', 'ลงมือทำจริง: สื่อสารกับผู้ป่วย และ สุขอนามัย', 'ThaiSkill Online (สมมติ)', '#', '[{"axisId":"health.communication","from":1,"to":3},{"axisId":"health.hygiene","from":1,"to":3}]'::jsonb, 12, true),
('c-health-3', 'health', 'ขั้นสูง: บันทึกข้อมูล และ จรรยาบรรณ', 'OpenClass (สมมติ)', '#', '[{"axisId":"health.records","from":2,"to":4},{"axisId":"health.ethics","from":2,"to":4}]'::jsonb, 20, false),
('c-health-4', 'health', 'รวมทักษะ: ดูแลพื้นฐาน และ สุขอนามัย และ จรรยาบรรณ', 'LearnHub (สมมติ)', '#', '[{"axisId":"health.basic-care","from":1,"to":3},{"axisId":"health.hygiene","from":1,"to":3},{"axisId":"health.ethics","from":1,"to":3}]'::jsonb, 10, false),
('c-engineering-1', 'engineering', 'พื้นฐาน: อ่านแบบ และ เครื่องมือช่าง', 'ThaiSkill Online (สมมติ)', '#', '[{"axisId":"engineering.drawings","from":0,"to":2},{"axisId":"engineering.tools","from":0,"to":2}]'::jsonb, 6, true),
('c-engineering-2', 'engineering', 'ลงมือทำจริง: ไฟฟ้าพื้นฐาน และ ความปลอดภัยในงาน', 'OpenClass (สมมติ)', '#', '[{"axisId":"engineering.electrical","from":1,"to":3},{"axisId":"engineering.safety","from":1,"to":3}]'::jsonb, 12, true),
('c-engineering-3', 'engineering', 'ขั้นสูง: แก้ปัญหาเครื่อง และ การคำนวณ', 'LearnHub (สมมติ)', '#', '[{"axisId":"engineering.troubleshooting","from":2,"to":4},{"axisId":"engineering.calculation","from":2,"to":4}]'::jsonb, 20, false),
('c-engineering-4', 'engineering', 'รวมทักษะ: อ่านแบบ และ ความปลอดภัยในงาน และ การคำนวณ', 'ThaiSkill Online (สมมติ)', '#', '[{"axisId":"engineering.drawings","from":1,"to":3},{"axisId":"engineering.safety","from":1,"to":3},{"axisId":"engineering.calculation","from":1,"to":3}]'::jsonb, 10, false),
('c-agrifood-1', 'agrifood', 'พื้นฐาน: การเพาะปลูก และ ความปลอดภัยอาหาร', 'OpenClass (สมมติ)', '#', '[{"axisId":"agrifood.growing","from":0,"to":2},{"axisId":"agrifood.food-safety","from":0,"to":2}]'::jsonb, 6, true),
('c-agrifood-2', 'agrifood', 'ลงมือทำจริง: แปรรูป และ ขายสินค้าเกษตร', 'LearnHub (สมมติ)', '#', '[{"axisId":"agrifood.processing","from":1,"to":3},{"axisId":"agrifood.selling","from":1,"to":3}]'::jsonb, 12, true),
('c-agrifood-3', 'agrifood', 'ขั้นสูง: จัดการต้นทุน และ เทคโนโลยีเกษตร', 'ThaiSkill Online (สมมติ)', '#', '[{"axisId":"agrifood.costs","from":2,"to":4},{"axisId":"agrifood.agritech","from":2,"to":4}]'::jsonb, 20, false),
('c-agrifood-4', 'agrifood', 'รวมทักษะ: การเพาะปลูก และ ขายสินค้าเกษตร และ เทคโนโลยีเกษตร', 'OpenClass (สมมติ)', '#', '[{"axisId":"agrifood.growing","from":1,"to":3},{"axisId":"agrifood.selling","from":1,"to":3},{"axisId":"agrifood.agritech","from":1,"to":3}]'::jsonb, 10, false)
on conflict (id) do nothing;

-- ---------- RPC: KPI profile view tracking ----------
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
  if emp.id is null or emp.kind <> 'employer' or usr.id is null or usr.kind <> 'user' then
    raise exception 'wrong_role';
  end if;
  insert into public.profile_views (employer_id, user_id) values (uid, p_user_id);
  return true;
end;
$$;

-- ---------- Admin RPCs ----------
create or replace function public.admin_course_save(
  p_id text,
  p_field_id text,
  p_title text,
  p_provider text,
  p_url text,
  p_hours int,
  p_free boolean,
  p_axis_id text,
  p_from int,
  p_to int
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
  cid text;
begin
  if not private.is_admin() then raise exception 'wrong_role'; end if;
  if t = '' or pr = '' then raise exception 'empty'; end if;
  if u !~* '^https?://\S+$' then raise exception 'bad_url'; end if;
  if p_from is null or p_to is null or p_from < 0 or p_to > 4 or p_from >= p_to or p_hours is null or p_hours <= 0 then
    raise exception 'bad_range';
  end if;

  cid := coalesce(nullif(btrim(coalesce(p_id, '')), ''), 'c-' || replace(gen_random_uuid()::text, '-', ''));

  insert into public.courses (id, field_id, title, provider, url, axes, hours, free)
  values (
    cid, p_field_id, left(t, 120), left(pr, 80), left(u, 300),
    jsonb_build_array(jsonb_build_object('axisId', p_axis_id, 'from', p_from, 'to', p_to)),
    p_hours, coalesce(p_free, false)
  )
  on conflict (id) do update
    set field_id = excluded.field_id,
        title = excluded.title,
        provider = excluded.provider,
        url = excluded.url,
        axes = excluded.axes,
        hours = excluded.hours,
        free = excluded.free;

  return cid;
end;
$$;

create or replace function public.admin_course_delete(p_id text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not private.is_admin() then raise exception 'wrong_role'; end if;
  delete from public.courses where id = p_id;
  if not found then raise exception 'not_found'; end if;
  return true;
end;
$$;

create or replace function public.admin_workshop_save(
  p_title text,
  p_track text,
  p_field_id text,
  p_axes jsonb,
  p_course_ref text,
  p_outcomes jsonb,
  p_rubric jsonb,
  p_deadline date
)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  t text := btrim(coalesce(p_title, ''));
  tr text := btrim(coalesce(p_track, ''));
  w_sum int;
  r_item jsonb;
  wid text;
  cid text;
  cov int;
begin
  if not private.is_admin() then raise exception 'wrong_role'; end if;
  if t = '' or tr = '' then raise exception 'empty'; end if;
  if p_deadline is null then raise exception 'bad_birthdate'; end if;
  if jsonb_typeof(p_rubric) <> 'array' or jsonb_array_length(p_rubric) = 0 then
    raise exception 'bad_rubric';
  end if;

  w_sum := 0;
  for r_item in select value from jsonb_array_elements(p_rubric) loop
    if coalesce((r_item->>'weight')::int, 0) <= 0
       or jsonb_typeof(r_item->'keywords') <> 'array'
       or jsonb_array_length(r_item->'keywords') = 0 then
      raise exception 'bad_rubric';
    end if;
    w_sum := w_sum + (r_item->>'weight')::int;
  end loop;
  if w_sum <> 100 then raise exception 'bad_rubric'; end if;

  wid := 'w-' || replace(gen_random_uuid()::text, '-', '');
  cid := 'c-' || replace(gen_random_uuid()::text, '-', '');
  select 1 + (count(*)::int % 3) into cov from public.workshops;

  insert into public.workshops (id, title, track, cover, field_id, axes, target_level, course_ref, learning_outcomes, rubric)
  values (
    wid, left(t, 120), left(tr, 40), cov, p_field_id,
    coalesce(p_axes, '[]'::jsonb), 2, btrim(coalesce(p_course_ref, '')),
    coalesce(p_outcomes, '[]'::jsonb),
    (
      select jsonb_agg(
        jsonb_build_object(
          'id', wid || 'r' || ord,
          'label', val->>'label',
          'weight', (val->>'weight')::int,
          'keywords', val->'keywords'
        )
        order by ord
      )
      from jsonb_array_elements(p_rubric) with ordinality as x(val, ord)
    )
  );

  insert into public.workshop_cohorts (id, workshop_id, starts_at, deadline, sponsor_employer_id)
  values (cid, wid, now(), (p_deadline::text || ' 23:59:59+07')::timestamptz, null);

  return wid;
end;
$$;

create or replace function public.admin_workshop_close(p_id text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not private.is_admin() then raise exception 'wrong_role'; end if;
  if not exists (select 1 from public.workshops where id = p_id) then raise exception 'not_found'; end if;
  update public.workshop_cohorts set deadline = now() where workshop_id = p_id and deadline > now();
  return true;
end;
$$;

create or replace function public.admin_problem_review(p_problem_id text, p_reviewed boolean)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not private.is_admin() then raise exception 'wrong_role'; end if;
  if btrim(coalesce(p_problem_id, '')) = '' then raise exception 'not_found'; end if;
  if coalesce(p_reviewed, false) then
    insert into public.problem_reviews (problem_id, reviewed, reviewed_by, updated_at)
    values (p_problem_id, true, auth.uid(), now())
    on conflict (problem_id) do update
      set reviewed = true, reviewed_by = excluded.reviewed_by, updated_at = now();
  else
    delete from public.problem_reviews where problem_id = p_problem_id;
  end if;
  return true;
end;
$$;

create or replace function public.admin_resolve_job(p_job_id uuid, p_outcome text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  j public.jobs;
begin
  if not private.is_admin() then raise exception 'wrong_role'; end if;
  perform private.auto_close_stale_jobs();
  select * into j from public.jobs where id = p_job_id for update;
  if j.id is null then raise exception 'not_found'; end if;
  if j.status <> 'disputed' or p_outcome not in ('completed', 'auto_closed') then
    raise exception 'invalid_transition';
  end if;
  update public.jobs
     set status = p_outcome,
         history = history || jsonb_build_array(jsonb_build_object('action', 'team:' || p_outcome, 'actorId', uid, 'at', now())),
         updated_at = now()
   where id = p_job_id;
  return true;
end;
$$;

create or replace function public.admin_resolve_review(p_review_id uuid, p_outcome text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not private.is_admin() then raise exception 'wrong_role'; end if;
  if p_outcome not in ('active', 'removed') then raise exception 'invalid_transition'; end if;
  update public.reviews set status = p_outcome where id = p_review_id;
  if not found then raise exception 'not_found'; end if;
  return true;
end;
$$;

create or replace function public.admin_audit(p_kind text, p_ref_id text, p_verdict text, p_note text default '')
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  aid uuid;
begin
  if not private.is_admin() then raise exception 'wrong_role'; end if;
  if p_kind not in ('grade', 'assessment') or p_verdict not in ('ok', 'wrong') or btrim(coalesce(p_ref_id, '')) = '' then
    raise exception 'empty';
  end if;
  insert into public.audits (kind, ref_id, verdict, note, by_id)
  values (p_kind, p_ref_id, p_verdict, left(btrim(coalesce(p_note, '')), 300), uid)
  returning id into aid;
  return aid;
end;
$$;

-- ---------- Updated Landing & Snapshot with courses, problemReviews, audits, views & kpiChatsCount ----------
create or replace function private.courses_json()
returns jsonb
language sql
stable
set search_path = ''
as $$
  select coalesce(jsonb_agg(
    jsonb_build_object(
      'id', c.id,
      'fieldId', c.field_id,
      'title', c.title,
      'provider', c.provider,
      'url', c.url,
      'axes', c.axes,
      'hours', c.hours,
      'free', c.free
    )
    order by c.created_at asc, c.id asc
  ), '[]'::jsonb)
  from public.courses c
$$;

create or replace function public.public_landing()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'now', now(),
    'workshops', private.workshops_json(),
    'courses', private.courses_json()
  )
$$;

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
  prob_reviews jsonb;
  audit_rows jsonb := '[]'::jsonb;
  view_rows jsonb := '[]'::jsonb;
  chats_count int := null;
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

  select coalesce(jsonb_object_agg(pr.problem_id, pr.reviewed), '{}'::jsonb)
  into prob_reviews
  from public.problem_reviews pr
  where pr.reviewed;

  if caller_admin then
    select coalesce(jsonb_agg(
      jsonb_build_object(
        'id', a.id,
        'kind', a.kind,
        'refId', a.ref_id,
        'verdict', a.verdict,
        'note', a.note,
        'by', a.by_id,
        'at', a.at
      )
      order by a.at asc
    ), '[]'::jsonb)
    into audit_rows
    from public.audits a;

    select coalesce(jsonb_agg(
      jsonb_build_object(
        'employerId', pv.employer_id,
        'userId', pv.user_id,
        'at', pv.at
      )
      order by pv.at asc
    ), '[]'::jsonb)
    into view_rows
    from public.profile_views pv;

    select count(*)::int into chats_count from public.chats;
  end if;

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
    'notifications', note_rows,
    'courses', private.courses_json(),
    'problemReviews', prob_reviews,
    'audits', audit_rows,
    'views', view_rows,
    'kpiChatsCount', chats_count
  );
end;
$$;

revoke all on function public.track_view(uuid) from public, anon;
grant execute on function public.track_view(uuid) to authenticated;
revoke all on function public.admin_course_save(text, text, text, text, text, int, boolean, text, int, int) from public, anon;
grant execute on function public.admin_course_save(text, text, text, text, text, int, boolean, text, int, int) to authenticated;
revoke all on function public.admin_course_delete(text) from public, anon;
grant execute on function public.admin_course_delete(text) to authenticated;
revoke all on function public.admin_workshop_save(text, text, text, jsonb, text, jsonb, jsonb, date) from public, anon;
grant execute on function public.admin_workshop_save(text, text, text, jsonb, text, jsonb, jsonb, date) to authenticated;
revoke all on function public.admin_workshop_close(text) from public, anon;
grant execute on function public.admin_workshop_close(text) to authenticated;
revoke all on function public.admin_problem_review(text, boolean) from public, anon;
grant execute on function public.admin_problem_review(text, boolean) to authenticated;
revoke all on function public.admin_resolve_job(uuid, text) from public, anon;
grant execute on function public.admin_resolve_job(uuid, text) to authenticated;
revoke all on function public.admin_resolve_review(uuid, text) from public, anon;
grant execute on function public.admin_resolve_review(uuid, text) to authenticated;
revoke all on function public.admin_audit(text, text, text, text) from public, anon;
grant execute on function public.admin_audit(text, text, text, text) to authenticated;

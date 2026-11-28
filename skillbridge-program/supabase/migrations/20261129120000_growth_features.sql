-- Growth features (docs/superpowers/specs/2026-11-29-growth-features-design.md):
--   career discovery profiles + avatar, personal workshop clocks, portfolio media (Storage), verifiable certificates.
-- Reads for the app come from growth_snapshot(); my_snapshot() is unchanged. All writes go through RPCs below.

-- ---------- Tables ----------
alter table public.workshops
  add column if not exists time_limit_days int not null default 7 check (time_limit_days between 1 and 60);

create table if not exists public.discovery_profiles (
  user_id  uuid primary key references public.profiles (id) on delete cascade,
  riasec   jsonb not null,
  fit      jsonb not null default '[]'::jsonb,
  keywords jsonb not null default '[]'::jsonb, -- matched keywords only; the open answers are never stored
  avatar   jsonb not null,
  at       timestamptz not null default now()
);

create table if not exists public.workshop_starts (
  user_id     uuid not null references public.profiles (id) on delete cascade,
  workshop_id text not null references public.workshops (id) on delete cascade,
  cohort_id   text not null references public.workshop_cohorts (id) on delete cascade,
  started_at  timestamptz not null default now(),
  primary key (user_id, cohort_id)
);

create table if not exists public.certificates (
  code           text primary key check (code ~ '^[A-HJ-NP-Z2-9]{10}$'),
  user_id        uuid not null references public.profiles (id) on delete cascade,
  submission_id  uuid not null unique references public.submissions (id) on delete cascade,
  workshop_id    text not null,
  holder_name    text not null,
  workshop_title text not null,
  track          text not null,
  score          int not null check (score between 0 and 100),
  issued_on      date not null,
  issued_at      timestamptz not null default now(),
  evidence_hash  text not null,
  hash           text not null,
  revoked        boolean not null default false
);

alter table public.discovery_profiles enable row level security;
alter table public.workshop_starts enable row level security;
alter table public.certificates enable row level security;

create policy "read discovery_profiles" on public.discovery_profiles
  for select to authenticated using (true);
create policy "read own or admin workshop_starts" on public.workshop_starts
  for select to authenticated using (user_id = (select auth.uid()) or private.is_admin());
create policy "read certificates" on public.certificates
  for select to authenticated using (true);

-- ---------- Workshops JSON now carries the personal time limit ----------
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
      'timeLimitDays', w.time_limit_days,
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

create or replace function private.sha256_hex(p text)
returns text
language sql
immutable
set search_path = ''
as $$ select encode(extensions.digest(convert_to(coalesce(p, ''), 'UTF8'), 'sha256'), 'hex') $$;

-- ---------- Career discovery ----------
create or replace function public.save_discovery(p_riasec jsonb, p_fit jsonb, p_keywords jsonb, p_avatar jsonb)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  k text;
  kw jsonb;
begin
  if uid is null then raise exception 'signed_out'; end if;
  if not exists (select 1 from public.profiles where id = uid and kind = 'user') then raise exception 'wrong_role'; end if;

  if jsonb_typeof(p_riasec) <> 'object' then raise exception 'invalid_result'; end if;
  foreach k in array array['R', 'I', 'A', 'S', 'E', 'C'] loop
    if jsonb_typeof(p_riasec->k) <> 'number' or (p_riasec->>k)::numeric < 0 or (p_riasec->>k)::numeric > 1 then
      raise exception 'invalid_result';
    end if;
  end loop;
  if jsonb_typeof(p_fit) <> 'array' or jsonb_array_length(p_fit) > 12 then raise exception 'invalid_result'; end if;
  if jsonb_typeof(p_keywords) <> 'array' or jsonb_array_length(p_keywords) > 12 then raise exception 'invalid_result'; end if;
  for kw in select value from jsonb_array_elements(p_keywords) loop
    if coalesce(kw->>'letter', '') not in ('R', 'I', 'A', 'S', 'E', 'C') or char_length(coalesce(kw->>'word', '')) not between 1 and 40 then
      raise exception 'invalid_result';
    end if;
  end loop;
  if jsonb_typeof(p_avatar) <> 'object'
     or coalesce(p_avatar->>'body', '') not in ('R', 'I', 'A', 'S', 'E', 'C')
     or coalesce(p_avatar->>'accessory', '') not in ('wrench', 'glasses', 'beret', 'heart', 'crown', 'clipboard')
     or coalesce(p_avatar->>'eyes', '') not in ('round', 'happy', 'sparkle')
     or coalesce(p_avatar->>'mouth', '') not in ('smile', 'grin', 'open')
     or coalesce(p_avatar->>'bg', '') !~ '^#[0-9a-f]{6}$' then
    raise exception 'invalid_result';
  end if;

  insert into public.discovery_profiles (user_id, riasec, fit, keywords, avatar, at)
  values (uid, p_riasec, p_fit, p_keywords, p_avatar, now())
  on conflict (user_id) do update
    set riasec = excluded.riasec, fit = excluded.fit, keywords = excluded.keywords, avatar = excluded.avatar, at = now();
  return true;
end;
$$;

-- ---------- Personal workshop clock ----------
create or replace function private.personal_deadline(p_started timestamptz, p_days int, p_cohort_deadline timestamptz)
returns timestamptz
language sql
immutable
set search_path = ''
as $$ select least(p_started + make_interval(days => coalesce(p_days, 7)), p_cohort_deadline) $$;

create or replace function public.start_workshop(p_workshop_id text, p_cohort_id text)
returns timestamptz
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  p public.profiles;
  c public.workshop_cohorts;
  started timestamptz;
begin
  if uid is null then raise exception 'signed_out'; end if;
  select * into p from public.profiles where id = uid;
  if p.id is null or p.kind <> 'user' then raise exception 'wrong_role'; end if;
  if not private.can_workshop(p) then raise exception 'not_eligible'; end if;
  select * into c from public.workshop_cohorts where id = p_cohort_id and workshop_id = p_workshop_id;
  if c.id is null then raise exception 'not_found'; end if;
  if now() > c.deadline then raise exception 'deadline_passed'; end if;

  insert into public.workshop_starts (user_id, workshop_id, cohort_id) values (uid, p_workshop_id, p_cohort_id)
  on conflict (user_id, cohort_id) do nothing;
  select started_at into started from public.workshop_starts where user_id = uid and cohort_id = p_cohort_id;
  return started;
end;
$$;

-- submit_version gains attached files and the personal time limit. The old 3-argument version is replaced.
drop function if exists public.submit_version(text, text, text);

create or replace function public.submit_version(p_workshop_id text, p_cohort_id text, p_text text, p_files jsonb default '[]'::jsonb)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  p public.profiles;
  c public.workshop_cohorts;
  limit_days int;
  st public.workshop_starts;
  body text := btrim(coalesce(p_text, ''));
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
  select time_limit_days into limit_days from public.workshops where id = p_workshop_id;
  select * into st from public.workshop_starts where user_id = uid and cohort_id = p_cohort_id;
  if st.user_id is not null and now() > private.personal_deadline(st.started_at, limit_days, c.deadline) then
    raise exception 'time_up';
  end if;
  if body = '' then raise exception 'empty'; end if;

  -- Files: metadata of objects the user uploaded to their own folder in the `portfolio` bucket.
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

  if st.user_id is null then
    insert into public.workshop_starts (user_id, workshop_id, cohort_id) values (uid, p_workshop_id, p_cohort_id)
    on conflict (user_id, cohort_id) do nothing;
  end if;

  version_obj := jsonb_build_object('text', p_text, 'at', now());
  if jsonb_array_length(files) > 0 then
    version_obj := version_obj || jsonb_build_object('files', (
      select jsonb_agg(jsonb_build_object('path', x->>'path', 'name', x->>'name', 'type', coalesce(x->>'type', ''), 'size', (x->>'size')::bigint))
      from jsonb_array_elements(files) x
    ));
  end if;

  insert into public.submissions (workshop_id, cohort_id, user_id, versions)
  values (p_workshop_id, p_cohort_id, uid, jsonb_build_array(version_obj))
  on conflict (user_id, workshop_id, cohort_id) do update
    set versions = public.submissions.versions || jsonb_build_array(version_obj),
        updated_at = now()
  returning id into sub_id;

  return sub_id;
end;
$$;

-- ---------- Certificates ----------
-- Hash recipe (keep in sync with src/domain/certificate.js):
--   sha256(code|holder_name|workshop_title|score|issued_on YYYY-MM-DD|sha256(text of the certified version))
create or replace function public.issue_certificate(p_submission_id uuid)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  sub public.submissions;
  w public.workshops;
  c public.workshop_cohorts;
  existing public.certificates;
  best jsonb;
  best_idx int;
  best_total int;
  holder text;
  ev text;
  new_code text;
  alphabet text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  rnd bytea;
  today date := private.bangkok_today();
begin
  if uid is null then raise exception 'signed_out'; end if;
  select * into sub from public.submissions where id = p_submission_id for update;
  if sub.id is null then raise exception 'not_found'; end if;
  if sub.user_id <> uid then raise exception 'wrong_role'; end if;

  select * into existing from public.certificates where submission_id = sub.id;
  if existing.code is not null then
    if existing.revoked then raise exception 'cert_revoked'; end if;
    return existing.code;
  end if;

  select * into w from public.workshops where id = sub.workshop_id;
  select * into c from public.workshop_cohorts where id = sub.cohort_id;
  -- Complete = at least one graded version sent before the cohort deadline (same rule as isComplete()).
  if not exists (
    select 1 from jsonb_array_elements(sub.grades) g
    where (sub.versions->((g->>'versionIndex')::int)->>'at')::timestamptz <= c.deadline
  ) then
    raise exception 'not_completed_ws';
  end if;

  select g into best from jsonb_array_elements(sub.grades) g
  order by (g->>'total')::int desc, (g->>'versionIndex')::int asc limit 1;
  best_idx := (best->>'versionIndex')::int;
  best_total := (best->>'total')::int;
  if best_total < 60 then raise exception 'below_pass'; end if;

  select name into holder from public.profiles where id = uid;
  ev := private.sha256_hex(sub.versions->best_idx->>'text');

  loop
    rnd := extensions.gen_random_bytes(10);
    new_code := '';
    for i in 0..9 loop
      new_code := new_code || substr(alphabet, (get_byte(rnd, i) % 32) + 1, 1);
    end loop;
    exit when not exists (select 1 from public.certificates where code = new_code);
  end loop;

  insert into public.certificates (code, user_id, submission_id, workshop_id, holder_name, workshop_title, track, score, issued_on, evidence_hash, hash)
  values (
    new_code, uid, sub.id, w.id, holder, w.title, w.track, best_total, today, ev,
    private.sha256_hex(new_code || '|' || holder || '|' || w.title || '|' || best_total::text || '|' || to_char(today, 'YYYY-MM-DD') || '|' || ev)
  );

  insert into public.notifications (recipient, body, href)
  values (uid::text, 'ได้รับเกียรติบัตร "' || w.title || '" แล้ว รหัส ' || new_code, '#/verify/' || new_code);

  return new_code;
end;
$$;

-- Public check: anyone with the code (or the QR) sees the certificate and the original work it points to.
create or replace function public.verify_certificate(p_code text)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  cert public.certificates;
  sub public.submissions;
  best jsonb;
begin
  select * into cert from public.certificates where code = upper(btrim(coalesce(p_code, '')));
  if cert.code is null then return null; end if;
  select * into sub from public.submissions where id = cert.submission_id;
  select g into best from jsonb_array_elements(sub.grades) g
  order by (g->>'total')::int desc, (g->>'versionIndex')::int asc limit 1;
  return jsonb_build_object(
    'code', cert.code,
    'holderName', cert.holder_name,
    'workshopId', cert.workshop_id,
    'workshopTitle', cert.workshop_title,
    'track', cert.track,
    'score', cert.score,
    'issuedOn', to_char(cert.issued_on, 'YYYY-MM-DD'),
    'issuedAt', cert.issued_at,
    'evidenceHash', cert.evidence_hash,
    'hash', cert.hash,
    'revoked', cert.revoked,
    'userId', cert.user_id,
    'work', sub.versions->((best->>'versionIndex')::int)
  );
end;
$$;

create or replace function public.admin_revoke_certificate(p_code text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not private.is_admin() then raise exception 'wrong_role'; end if;
  update public.certificates set revoked = true where code = p_code;
  if not found then raise exception 'not_found'; end if;
  return true;
end;
$$;

-- ---------- Snapshot for the new features ----------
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
      from public.workshop_starts s
      where s.user_id = uid or caller_admin
    ), '[]'::jsonb),
    'certificates', coalesce((
      select jsonb_agg(jsonb_build_object(
        'code', c.code, 'userId', c.user_id, 'submissionId', c.submission_id, 'workshopId', c.workshop_id,
        'holderName', c.holder_name, 'workshopTitle', c.workshop_title, 'track', c.track, 'score', c.score,
        'issuedOn', to_char(c.issued_on, 'YYYY-MM-DD'), 'issuedAt', c.issued_at, 'evidenceHash', c.evidence_hash,
        'hash', c.hash, 'revoked', c.revoked
      ) order by c.issued_at)
      from public.certificates c
    ), '[]'::jsonb)
  );
end;
$$;

-- ---------- Storage: portfolio media ----------
-- Public read (portfolios are shown to employers and on certificates). Upload only into your own folder.
-- No update/delete policy: like versions, uploaded evidence can't be swapped later. No HTML or SVG (script risk).
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('portfolio', 'portfolio', true, 52428800, array[
  'image/png', 'image/jpeg', 'image/gif', 'image/webp', 'video/mp4', 'video/webm', 'video/quicktime',
  'application/pdf', 'application/zip', 'application/x-zip-compressed', 'application/json',
  'text/plain', 'text/markdown', 'text/css', 'text/javascript', 'text/x-python'
])
on conflict (id) do update
  set public = excluded.public, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "portfolio upload own folder" on storage.objects;
create policy "portfolio upload own folder" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'portfolio' and (storage.foldername(name))[1] = (select auth.uid())::text);

-- ---------- Grants ----------
revoke all on function private.sha256_hex(text) from public, anon, authenticated;
revoke all on function private.personal_deadline(timestamptz, int, timestamptz) from public, anon, authenticated;
revoke all on function public.save_discovery(jsonb, jsonb, jsonb, jsonb) from public, anon;
grant execute on function public.save_discovery(jsonb, jsonb, jsonb, jsonb) to authenticated;
revoke all on function public.start_workshop(text, text) from public, anon;
grant execute on function public.start_workshop(text, text) to authenticated;
revoke all on function public.submit_version(text, text, text, jsonb) from public, anon;
grant execute on function public.submit_version(text, text, text, jsonb) to authenticated;
revoke all on function public.issue_certificate(uuid) from public, anon;
grant execute on function public.issue_certificate(uuid) to authenticated;
revoke all on function public.verify_certificate(text) from public;
grant execute on function public.verify_certificate(text) to anon, authenticated;
revoke all on function public.admin_revoke_certificate(text) from public, anon;
grant execute on function public.admin_revoke_certificate(text) to authenticated;
revoke all on function public.growth_snapshot() from public, anon;
grant execute on function public.growth_snapshot() to authenticated;

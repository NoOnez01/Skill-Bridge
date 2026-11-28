-- 20+ age check: users aged 20+ confirm their age with a 13-digit Thai ID before they can take work, chat, or use
-- the employer menu. Pilot level "basic" (checksum + the birth date fixed at sign-up), like the guardian check.
-- Stored: a peppered SHA-256 of the ID (unique, so one ID verifies one account) and the last 4 digits. Never the number.

alter table public.profiles add column if not exists age_verified boolean not null default false;

create table if not exists private.identity_checks (
  user_id    uuid primary key references public.profiles (id) on delete cascade,
  id_hash    text not null unique,
  id_last4   text not null check (id_last4 ~ '^\d{4}$'),
  checked_at timestamptz not null default now()
);

-- Owners can't set age_verified or kind, and birth_date is fixed after sign-up (replaces the earlier version).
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
    else
      new.birth_date := old.birth_date;
      new.age_verified := old.age_verified;
    end if;
  end if;
  return new;
end;
$$;

create or replace function public.verify_my_age(p_id_number text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  p public.profiles;
  id_clean text := regexp_replace(coalesce(p_id_number, ''), '\D', '', 'g');
  pep text;
  h text;
begin
  if uid is null then raise exception 'signed_out'; end if;
  select * into p from public.profiles where id = uid for update;
  if p.id is null or p.kind <> 'user' then raise exception 'wrong_role'; end if;
  if private.age_tier(p.birth_date) <> 'adult' then raise exception 'not_needed_age'; end if;
  if p.age_verified then raise exception 'already_verified'; end if;
  if not private.thai_id_valid(id_clean) then raise exception 'bad_id_number'; end if;
  select pepper into pep from private.settings;
  h := encode(extensions.digest(pep || id_clean, 'sha256'), 'hex');
  if exists (select 1 from private.identity_checks where id_hash = h and user_id <> uid) then raise exception 'id_used'; end if;
  insert into private.identity_checks (user_id, id_hash, id_last4) values (uid, h, right(id_clean, 4))
  on conflict (user_id) do update set id_hash = excluded.id_hash, id_last4 = excluded.id_last4, checked_at = now();
  update public.profiles set age_verified = true where id = uid;
  return true;
end;
$$;

-- Taking work / chatting: adults need the age check, 18–19 need the guardian (unchanged).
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
  if tier = 'adult' and not p.age_verified then return false; end if;
  if tier <> 'adult' and not p.guardian_verified then return false; end if;
  return true;
end;
$$;

-- Hiring: users aged 20+ who passed the age check (or legacy verified employer accounts).
create or replace function private.can_employ(p public.profiles)
returns boolean
language sql
stable
set search_path = ''
as $$
  select p.id is not null and (
    (p.kind = 'employer' and p.verification <> 'pending')
    or (p.kind = 'user' and private.age_tier(p.birth_date) = 'adult' and p.age_verified)
  )
$$;

-- growth_snapshot gains the list of age-checked users (a public "verified" badge; no ID data).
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
    'ageVerified', coalesce((select jsonb_agg(p.id) from public.profiles p where p.age_verified), '[]'::jsonb)
  );
end;
$$;

revoke all on function public.verify_my_age(text) from public, anon;
grant execute on function public.verify_my_age(text) to authenticated;

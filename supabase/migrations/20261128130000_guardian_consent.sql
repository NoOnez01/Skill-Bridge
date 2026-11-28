-- Guardian consent for users aged 15–19 (spec §2).
-- Pilot check level "basic": Thai ID checksum + guardian aged 20+. This does NOT prove the card belongs to the
-- signer; a real e-KYC provider is phase 2. Only a peppered hash and the last 4 digits of the ID number are stored.

create extension if not exists pgcrypto with schema extensions;

-- ---------- private schema (not exposed through the Data API) ----------
create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

create table private.settings (
  id     boolean primary key default true check (id),
  pepper text not null
);
insert into private.settings (pepper) values (encode(extensions.gen_random_bytes(32), 'hex'));

-- ---------- owner-only fields: trust the database role, not the JWT ----------
-- Inside a SECURITY DEFINER function current_user is the function owner, so team functions may set these fields;
-- direct API calls run as anon/authenticated and cannot.
create or replace function public.protect_profile_verification()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if current_user in ('anon', 'authenticated') then
    if tg_op = 'INSERT' then
      new.verification := 'pending';
      new.guardian_verified := false;
    else
      new.verification := old.verification;
      new.guardian_verified := old.guardian_verified;
      new.kind := old.kind;
    end if;
  end if;
  new.updated_at := now();
  return new;
end;
$$;

-- ---------- tables ----------
create table public.guardian_invites (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references public.profiles (id) on delete cascade,
  token      text not null unique,
  expires_at timestamptz not null default now() + interval '7 days',
  used_at    timestamptz,
  created_at timestamptz not null default now()
);
alter table public.guardian_invites enable row level security;
create policy "read own invites" on public.guardian_invites
  for select to authenticated using ((select auth.uid()) = user_id);

create table public.guardian_consents (
  id                  uuid primary key default gen_random_uuid(),
  user_id             uuid not null references public.profiles (id) on delete cascade,
  guardian_name       text not null check (char_length(guardian_name) between 2 and 120),
  relationship        text not null check (relationship in ('father', 'mother', 'legal_guardian')),
  guardian_birth_date date not null,
  id_hash             text not null,
  id_last4            text not null check (id_last4 ~ '^\d{4}$'),
  signed_name         text not null,
  consent_version     text not null,
  check_level         text not null default 'basic',
  signed_at           timestamptz not null default now()
);
alter table public.guardian_consents enable row level security;
create policy "read own consents" on public.guardian_consents
  for select to authenticated using ((select auth.uid()) = user_id);
create index guardian_consents_id_hash on public.guardian_consents (id_hash);

-- ---------- helpers ----------
create or replace function private.thai_id_valid(p text)
returns boolean
language plpgsql
immutable
set search_path = ''
as $$
declare
  s int := 0;
begin
  if p !~ '^\d{13}$' then return false; end if;
  for i in 1..12 loop
    s := s + substr(p, i, 1)::int * (14 - i);
  end loop;
  return ((11 - s % 11) % 10) = substr(p, 13, 1)::int;
end;
$$;

create or replace function private.bangkok_today()
returns date
language sql
stable
set search_path = ''
as $$ select (now() at time zone 'Asia/Bangkok')::date $$;

-- ---------- RPC: the signed-in child creates an invite link ----------
create or replace function public.create_guardian_invite()
returns table (token text, expires_at timestamptz)
language plpgsql
security definer
set search_path = ''
as $$
#variable_conflict use_column
declare
  uid uuid := auth.uid();
  p public.profiles;
  t text;
begin
  if uid is null then raise exception 'signed_out'; end if;
  select * into p from public.profiles where id = uid;
  if p.id is null or p.kind <> 'user' then raise exception 'wrong_role'; end if;
  if p.guardian_verified then raise exception 'already_verified'; end if;
  if p.birth_date > (private.bangkok_today() - interval '15 years')::date then raise exception 'too_young'; end if;
  if p.birth_date <= (private.bangkok_today() - interval '20 years')::date then raise exception 'not_needed'; end if;
  update public.guardian_invites gi set used_at = now() where gi.user_id = uid and gi.used_at is null;
  t := encode(extensions.gen_random_bytes(24), 'hex');
  return query insert into public.guardian_invites (user_id, token) values (uid, t)
    returning guardian_invites.token, guardian_invites.expires_at;
end;
$$;

-- ---------- RPC: the guardian opens the link (no account needed) ----------
create or replace function public.guardian_invite_info(p_token text)
returns table (child_name text, expires_at timestamptz)
language sql
stable
security definer
set search_path = ''
as $$
  select p.name, gi.expires_at
  from public.guardian_invites gi join public.profiles p on p.id = gi.user_id
  where gi.token = p_token and gi.used_at is null and gi.expires_at > now()
$$;

-- ---------- RPC: the guardian signs ----------
create or replace function public.accept_guardian_invite(
  p_token text, p_guardian_name text, p_relationship text, p_id_number text,
  p_birth_date date, p_signed_name text, p_consent_version text
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  gi public.guardian_invites;
  id_clean text := regexp_replace(coalesce(p_id_number, ''), '\D', '', 'g');
  pep text;
begin
  select * into gi from public.guardian_invites
    where token = p_token and used_at is null and expires_at > now() for update;
  if gi.id is null then raise exception 'invite_invalid'; end if;
  if char_length(btrim(coalesce(p_guardian_name, ''))) < 2 then raise exception 'empty'; end if;
  if char_length(btrim(coalesce(p_signed_name, ''))) < 2 then raise exception 'empty'; end if;
  if p_relationship not in ('father', 'mother', 'legal_guardian') then raise exception 'bad_relationship'; end if;
  if not private.thai_id_valid(id_clean) then raise exception 'bad_id_number'; end if;
  if p_birth_date is null or p_birth_date > (private.bangkok_today() - interval '20 years')::date then
    raise exception 'guardian_too_young';
  end if;
  select pepper into pep from private.settings;
  insert into public.guardian_consents
    (user_id, guardian_name, relationship, guardian_birth_date, id_hash, id_last4, signed_name, consent_version)
  values
    (gi.user_id, btrim(p_guardian_name), p_relationship, p_birth_date,
     encode(extensions.digest(pep || id_clean, 'sha256'), 'hex'), right(id_clean, 4),
     btrim(p_signed_name), p_consent_version);
  update public.guardian_invites set used_at = now() where id = gi.id;
  update public.profiles set guardian_verified = true where id = gi.user_id;
  return true;
end;
$$;

revoke all on function public.create_guardian_invite() from public, anon;
grant execute on function public.create_guardian_invite() to authenticated;
revoke all on function public.guardian_invite_info(text) from public;
grant execute on function public.guardian_invite_info(text) to anon, authenticated;
revoke all on function public.accept_guardian_invite(text, text, text, text, date, text, text) from public;
grant execute on function public.accept_guardian_invite(text, text, text, text, date, text, text) to anon, authenticated;

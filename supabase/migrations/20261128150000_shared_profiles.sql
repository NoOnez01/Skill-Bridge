-- Shared public profiles and snapshot RPC (Part 1 of shared-data design).
-- Privacy (spec §3): birth_date, email and is_admin are only returned to the owner (and admin for birth_date/email).
-- Other signed-in users only receive public profile fields + computed age_group.

alter table public.profiles
  add column if not exists bio text not null default '' check (char_length(bio) <= 300);

create or replace function private.age_tier(p_birth_date date)
returns text
language plpgsql
stable
set search_path = ''
as $$
declare
  today date := private.bangkok_today();
begin
  if p_birth_date is null then return null; end if;
  if p_birth_date > (today - interval '15 years')::date then return 'blocked'; end if;
  if p_birth_date > (today - interval '18 years')::date then return 'minor'; end if;
  if p_birth_date > (today - interval '20 years')::date then return 'young'; end if;
  return 'adult';
end;
$$;

create or replace function public.update_bio(p_bio text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
begin
  if uid is null then raise exception 'signed_out'; end if;
  update public.profiles
     set bio = left(btrim(coalesce(p_bio, '')), 300)
   where id = uid;
  if not found then raise exception 'not_found'; end if;
  return true;
end;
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

  return jsonb_build_object(
    'now', now(),
    'me', me_row,
    'people', people_rows
  );
end;
$$;

revoke all on function public.update_bio(text) from public, anon;
grant execute on function public.update_bio(text) to authenticated;
revoke all on function public.my_snapshot() from public, anon;
grant execute on function public.my_snapshot() to authenticated;

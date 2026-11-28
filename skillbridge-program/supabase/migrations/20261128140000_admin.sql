-- Team (admin) access for real accounts. Admins are flagged by the team in the dashboard (profiles.is_admin);
-- nobody can make themselves admin through the API.

alter table public.profiles add column if not exists is_admin boolean not null default false;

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
      new.is_admin := false;
    else
      new.verification := old.verification;
      new.guardian_verified := old.guardian_verified;
      new.kind := old.kind;
      new.is_admin := old.is_admin;
    end if;
  end if;
  new.updated_at := now();
  return new;
end;
$$;

create or replace function private.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$ select coalesce((select is_admin from public.profiles where id = auth.uid()), false) $$;

create or replace function public.admin_list_profiles()
returns table (
  id uuid, kind text, name text, birth_date date, guardian_verified boolean, employer_type text,
  verification text, is_admin boolean, email text, created_at timestamptz
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not private.is_admin() then raise exception 'wrong_role'; end if;
  return query
    select p.id, p.kind, p.name, p.birth_date, p.guardian_verified, p.employer_type, p.verification, p.is_admin,
           u.email::text, p.created_at
    from public.profiles p left join auth.users u on u.id = p.id
    order by p.created_at desc;
end;
$$;

create or replace function public.admin_set_profile(p_id uuid, p_field text, p_value text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not private.is_admin() then raise exception 'wrong_role'; end if;
  if p_field = 'verification' and p_value in ('pending', 'juristic', 'individual') then
    update public.profiles set verification = p_value where id = p_id and kind = 'employer';
  elsif p_field = 'guardian_verified' and p_value in ('true', 'false') then
    update public.profiles set guardian_verified = (p_value = 'true') where id = p_id and kind = 'user';
  else
    raise exception 'bad_field';
  end if;
  if not found then raise exception 'not_found'; end if;
  return true;
end;
$$;

revoke all on function public.admin_list_profiles() from public, anon;
grant execute on function public.admin_list_profiles() to authenticated;
revoke all on function public.admin_set_profile(uuid, text, text) from public, anon;
grant execute on function public.admin_set_profile(uuid, text, text) to authenticated;

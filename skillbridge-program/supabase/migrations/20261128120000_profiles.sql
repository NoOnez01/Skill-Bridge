-- Profiles for real (Supabase Auth) accounts.
-- Privacy (spec §2): birth date + verification results only. No ID number, card image or password here.

create table public.profiles (
  id                uuid primary key references auth.users (id) on delete cascade,
  kind              text not null check (kind in ('user', 'employer')),
  name              text not null check (char_length(name) between 1 and 120),
  birth_date        date,
  guardian_verified boolean not null default false,
  employer_type     text check (employer_type in ('juristic', 'individual')),
  verification      text not null default 'pending' check (verification in ('pending', 'juristic', 'individual')),
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  constraint user_has_birth_date check (kind <> 'user' or birth_date is not null),
  constraint employer_has_type check (kind <> 'employer' or employer_type is not null)
);

alter table public.profiles enable row level security;

create policy "read own profile" on public.profiles
  for select to authenticated using ((select auth.uid()) = id);

create policy "create own profile" on public.profiles
  for insert to authenticated with check ((select auth.uid()) = id);

create policy "update own profile" on public.profiles
  for update to authenticated using ((select auth.uid()) = id) with check ((select auth.uid()) = id);

-- Verification results are set by the team (dashboard / service role), never by the account owner.
create or replace function public.protect_profile_verification()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if (select auth.role()) = 'authenticated' then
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

create trigger profiles_protect_verification
  before insert or update on public.profiles
  for each row execute function public.protect_profile_verification();

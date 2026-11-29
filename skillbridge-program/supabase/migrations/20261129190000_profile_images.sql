-- Profile cover (banner) and back cover (page background). Images live in the public bucket `profile-images` under
-- the owner's folder; profiles keep only the object path, set through set_profile_image() (direct updates are blocked).

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('profile-images', 'profile-images', true, 3145728, array['image/jpeg'])
on conflict (id) do update
  set public = excluded.public, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "profile images upload own folder" on storage.objects;
create policy "profile images upload own folder" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'profile-images' and (storage.foldername(name))[1] = (select auth.uid())::text);

alter table public.profiles
  add column if not exists cover_path text,
  add column if not exists background_path text;

create or replace function private.protect_image_fields()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if current_user in ('anon', 'authenticated') and tg_op = 'UPDATE' then
    new.cover_path := old.cover_path;
    new.background_path := old.background_path;
  end if;
  return new;
end;
$$;
drop trigger if exists profiles_zz_protect_images on public.profiles;
create trigger profiles_zz_protect_images before update on public.profiles
  for each row execute function private.protect_image_fields();

-- p_path null or '' removes the image. Otherwise it must be the caller's own, already uploaded object of that kind.
create or replace function public.set_profile_image(p_kind text, p_path text default null)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  path text := nullif(btrim(coalesce(p_path, '')), '');
begin
  if uid is null then raise exception 'signed_out'; end if;
  if p_kind not in ('cover', 'background') then raise exception 'bad_image'; end if;
  if path is not null then
    if path !~ ('^' || uid::text || '/' || p_kind || '-[a-z0-9]+\.jpg$') then raise exception 'bad_image'; end if;
    if not exists (select 1 from storage.objects o where o.bucket_id = 'profile-images' and o.name = path) then
      raise exception 'bad_image';
    end if;
  end if;
  if p_kind = 'cover' then
    update public.profiles set cover_path = path where id = uid;
  else
    update public.profiles set background_path = path where id = uid;
  end if;
  if not found then raise exception 'wrong_role'; end if;
  return true;
end;
$$;
revoke all on function public.set_profile_image(text, text) from public, anon;
grant execute on function public.set_profile_image(text, text) to authenticated;

-- growth_snapshot: + images (everyone's cover / back cover paths; the images are public anyway).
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
    'ageVerified', coalesce((select jsonb_agg(p.id) from public.profiles p where p.age_verified), '[]'::jsonb),
    'images', coalesce((
      select jsonb_agg(jsonb_build_object('userId', p.id, 'cover', p.cover_path, 'background', p.background_path))
      from public.profiles p where p.cover_path is not null or p.background_path is not null
    ), '[]'::jsonb),
    'myNotify', (select jsonb_build_object('on', p.email_notify, 'email', p.notify_email) from public.profiles p where p.id = uid),
    'myConsent', (select jsonb_build_object('version', p.pdpa_version, 'at', p.pdpa_at) from public.profiles p where p.id = uid),
    'jobPayments', coalesce((
      select jsonb_agg(jsonb_build_object('jobId', j.id, 'amount', j.amount, 'payment', j.payment))
      from public.jobs j where caller_admin or uid in (j.employer_id, j.user_id)
    ), '[]'::jsonb),
    'dataRequests', coalesce((
      select jsonb_agg(jsonb_build_object('id', r.id, 'userId', r.user_id, 'kind', r.kind, 'note', r.note, 'status', r.status, 'at', r.created_at) order by r.created_at)
      from public.data_requests r where caller_admin or r.user_id = uid
    ), '[]'::jsonb)
  );
end;
$$;

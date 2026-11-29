-- Portfolio showcase: work a user chooses to show on their portfolio (title, description, optional link and picture).
-- Pictures go to the existing public `portfolio` bucket under <uid>/showcase-<stamp>.jpg (resized in the browser).

create table if not exists public.showcase_items (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references public.profiles (id) on delete cascade,
  title       text not null check (char_length(title) between 1 and 120),
  description text not null default '' check (char_length(description) <= 1000),
  url         text check (url is null or (char_length(url) <= 300 and url ~* '^https?://[^\s"''<>]+$')),
  image_path  text,
  created_at  timestamptz not null default now()
);
alter table public.showcase_items enable row level security;
create policy "signed-in read showcase" on public.showcase_items for select to authenticated using (true);
create index if not exists showcase_items_user on public.showcase_items (user_id, created_at desc);

create or replace function public.add_showcase(p_title text, p_description text default '', p_url text default '', p_image_path text default null)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  t text := regexp_replace(btrim(coalesce(p_title, '')), '\s+', ' ', 'g');
  d text := btrim(coalesce(p_description, ''));
  u text := nullif(btrim(coalesce(p_url, '')), '');
  img text := nullif(btrim(coalesce(p_image_path, '')), '');
  rid uuid;
begin
  if uid is null then raise exception 'signed_out'; end if;
  if not exists (select 1 from public.profiles where id = uid) then raise exception 'wrong_role'; end if;
  if t = '' then raise exception 'empty'; end if;
  if char_length(t) > 120 or char_length(d) > 1000 then raise exception 'too_long'; end if;
  if u is not null and (char_length(u) > 300 or u !~* '^https?://[^\s"''<>]+$') then raise exception 'bad_url'; end if;
  if (select count(*) from public.showcase_items where user_id = uid) >= 12 then raise exception 'showcase_full'; end if;
  if img is not null then
    if img !~ ('^' || uid::text || '/showcase-[a-z0-9]+\.jpg$') then raise exception 'bad_image'; end if;
    if not exists (select 1 from storage.objects o where o.bucket_id = 'portfolio' and o.name = img) then raise exception 'bad_image'; end if;
  end if;
  insert into public.showcase_items (user_id, title, description, url, image_path) values (uid, t, d, u, img) returning id into rid;
  return rid;
end;
$$;

create or replace function public.remove_showcase(p_id uuid)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then raise exception 'signed_out'; end if;
  delete from public.showcase_items where id = p_id and user_id = auth.uid();
  if not found then raise exception 'not_found'; end if;
  return true;
end;
$$;

revoke all on function public.add_showcase(text, text, text, text) from public, anon;
grant execute on function public.add_showcase(text, text, text, text) to authenticated;
revoke all on function public.remove_showcase(uuid) from public, anon;
grant execute on function public.remove_showcase(uuid) to authenticated;

-- growth_snapshot: + showcase.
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
      select jsonb_agg(jsonb_build_object('userId', p.id, 'avatar', p.avatar_path, 'cover', p.cover_path))
      from public.profiles p where p.avatar_path is not null or p.cover_path is not null
    ), '[]'::jsonb),
    'showcase', coalesce((
      select jsonb_agg(jsonb_build_object('id', x.id, 'userId', x.user_id, 'title', x.title, 'description', x.description,
        'url', x.url, 'image', x.image_path, 'at', x.created_at) order by x.created_at desc)
      from public.showcase_items x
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

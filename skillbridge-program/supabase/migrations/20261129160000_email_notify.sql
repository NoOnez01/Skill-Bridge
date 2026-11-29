-- Notifications by Gmail: every new notification for an account is also emailed (opt-out per person).
-- The trigger calls the notify-email Edge Function through pg_net. Its URL and shared secret live in Supabase Vault
-- (names notify_email_url / notify_email_secret, created by hand); until they exist the trigger does nothing.

create extension if not exists pg_net with schema extensions;

alter table public.profiles
  add column if not exists email_notify boolean not null default true,
  add column if not exists notify_email text check (notify_email is null or char_length(notify_email) <= 254);

-- Owners change these only through set_email_notify (keeps the address checked).
create or replace function private.protect_notify_fields()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if current_user in ('anon', 'authenticated') and tg_op = 'UPDATE' then
    new.email_notify := old.email_notify;
    new.notify_email := old.notify_email;
  end if;
  return new;
end;
$$;
drop trigger if exists profiles_zz_protect_notify on public.profiles;
create trigger profiles_zz_protect_notify before update on public.profiles
  for each row execute function private.protect_notify_fields();

create or replace function public.set_email_notify(p_on boolean, p_email text default '')
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  addr text := btrim(coalesce(p_email, ''));
begin
  if uid is null then raise exception 'signed_out'; end if;
  if addr <> '' and (char_length(addr) > 254 or addr !~* '^[^[:space:]@<>"'']{1,64}@[^[:space:]@<>"'']+\.[a-z]{2,}$') then
    raise exception 'bad_email';
  end if;
  update public.profiles set email_notify = coalesce(p_on, false), notify_email = nullif(addr, '') where id = uid;
  if not found then raise exception 'wrong_role'; end if;
  return true;
end;
$$;
revoke all on function public.set_email_notify(boolean, text) from public, anon;
grant execute on function public.set_email_notify(boolean, text) to authenticated;

-- Fire-and-forget: a mail problem must never block the action that created the notification.
create or replace function private.email_notification()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  url text;
  secret text;
begin
  select decrypted_secret into url from vault.decrypted_secrets where name = 'notify_email_url';
  select decrypted_secret into secret from vault.decrypted_secrets where name = 'notify_email_secret';
  if url is null or secret is null then return new; end if;
  perform net.http_post(
    url := url,
    body := jsonb_build_object('id', new.id),
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-notify-secret', secret)
  );
  return new;
exception when others then
  return new;
end;
$$;
drop trigger if exists notifications_email on public.notifications;
create trigger notifications_email after insert on public.notifications
  for each row when (new.recipient !~ '^guardian:') execute function private.email_notification();

-- growth_snapshot: + the caller's email settings (myNotify).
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

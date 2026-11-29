-- Two review forms + a written comment. The employer reviews the worker (role 'worker'), the worker reviews the
-- employer (role 'employer'). Stored in reviews.answers as { role, <keys>: boolean, comment? } so my_snapshot()
-- returns it unchanged. The old add_review(uuid, boolean, boolean, boolean) stays for clients during rollout.

create or replace function public.add_review(p_job_id uuid, p_answers jsonb)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  j public.jobs;
  actor public.profiles;
  to_id uuid;
  rid uuid;
  form_role text;
  keys text[];
  k text;
  clean jsonb;
  note text := left(btrim(regexp_replace(coalesce(p_answers->>'comment', ''), '\s+', ' ', 'g')), 500);
begin
  if uid is null then raise exception 'signed_out'; end if;
  perform private.auto_close_stale_jobs();

  select * into j from public.jobs where id = p_job_id;
  if j.id is null then raise exception 'not_found'; end if;
  if uid <> j.employer_id and uid <> j.user_id then raise exception 'wrong_role'; end if;
  if exists (select 1 from public.reviews where job_id = p_job_id and from_id = uid) then
    raise exception 'already_reviewed';
  end if;
  if j.status <> 'completed' then raise exception 'not_completed'; end if;

  if uid = j.employer_id then
    to_id := j.user_id; form_role := 'worker';
    keys := array['quality', 'onTime', 'communication', 'rehire'];
  else
    to_id := j.employer_id; form_role := 'employer';
    keys := array['clearBrief', 'paidOnTime', 'respectful', 'workAgain'];
  end if;

  clean := jsonb_build_object('role', form_role);
  foreach k in array keys loop
    clean := clean || jsonb_build_object(k, coalesce(p_answers -> k = 'true'::jsonb, false));
  end loop;
  if note <> '' then clean := clean || jsonb_build_object('comment', note); end if;

  insert into public.reviews (job_id, from_id, to_id, answers)
  values (p_job_id, uid, to_id, clean)
  returning id into rid;

  select * into actor from public.profiles where id = uid;
  insert into public.notifications (recipient, body)
  values (to_id::text, actor.name || ' รีวิวงาน "' || j.title || '" แล้ว');

  return rid;
end;
$$;

revoke all on function public.add_review(uuid, jsonb) from public, anon;
grant execute on function public.add_review(uuid, jsonb) to authenticated;

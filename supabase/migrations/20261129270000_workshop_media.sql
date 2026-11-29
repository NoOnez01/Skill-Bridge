-- Workshop cover picture (shown on workshop cards and as a banner on the workshop page).
-- Pictures go to the public `portfolio` bucket under the admin's folder: <admin uid>/workshop-<stamp>.jpg.

alter table public.workshops
  add column if not exists image_path text;

-- p_image_path: null keeps the current picture, '' removes it, otherwise the admin's own uploaded object.
create or replace function public.admin_workshop_media(p_id text, p_image_path text default null)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  img text := btrim(coalesce(p_image_path, ''));
begin
  if not private.is_admin() then raise exception 'wrong_role'; end if;
  if p_image_path is null then return true; end if;
  if img <> '' then
    if img !~ ('^' || uid::text || '/workshop-[a-z0-9]+\.jpg$') then raise exception 'bad_image'; end if;
    if not exists (select 1 from storage.objects o where o.bucket_id = 'portfolio' and o.name = img) then raise exception 'bad_image'; end if;
  end if;
  update public.workshops set image_path = nullif(img, '') where id = p_id;
  if not found then raise exception 'not_found'; end if;
  return true;
end;
$$;
revoke all on function public.admin_workshop_media(text, text) from public, anon;
grant execute on function public.admin_workshop_media(text, text) to authenticated;

create or replace function private.workshops_json()
returns jsonb
language sql
stable
set search_path = ''
as $$
  select coalesce(jsonb_agg(
    jsonb_build_object(
      'id', w.id, 'title', w.title, 'track', w.track, 'cover', w.cover, 'fieldId', w.field_id, 'axes', w.axes,
      'targetLevel', w.target_level, 'timeLimitDays', w.time_limit_days, 'courseId', w.course_id,
      'submitRules', w.submit_rules, 'courseRef', w.course_ref, 'learningOutcomes', w.learning_outcomes, 'rubric', w.rubric,
      'image', w.image_path,
      'cohorts', coalesce((
        select jsonb_agg(jsonb_build_object('id', c.id, 'startsAt', c.starts_at, 'deadline', c.deadline, 'sponsorEmployerId', c.sponsor_employer_id) order by c.starts_at asc)
        from public.workshop_cohorts c where c.workshop_id = w.id
      ), '[]'::jsonb)
    )
    order by w.created_at asc, w.id asc
  ), '[]'::jsonb)
  from public.workshops w
$$;

-- Editing an existing workshop: title, track, field + skills, course, lesson reference, outcomes, rubric, submission
-- rules, personal time limit and the current round's deadline. Rubric item ids stay positional (<id>r1, r2, ...) like on
-- create, so existing grades still line up when the labels or weights change.

create or replace function public.admin_workshop_update(
  p_id text, p_title text, p_track text, p_field_id text, p_axes jsonb, p_course_ref text, p_outcomes jsonb, p_rubric jsonb,
  p_deadline date, p_course_id text, p_time_limit_days int default 7, p_submit_rules jsonb default '{}'::jsonb
)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  t text := btrim(coalesce(p_title, ''));
  tr text := btrim(coalesce(p_track, ''));
  w_sum int := 0;
  r_item jsonb;
  last_cohort text;
begin
  if not private.is_admin() then raise exception 'wrong_role'; end if;
  if not exists (select 1 from public.workshops where id = p_id) then raise exception 'not_found'; end if;
  if t = '' or tr = '' then raise exception 'empty'; end if;
  if p_deadline is null then raise exception 'bad_birthdate'; end if;
  if p_course_id is null or not exists (select 1 from public.courses where id = p_course_id) then raise exception 'need_course'; end if;
  if p_time_limit_days is null or p_time_limit_days < 1 or p_time_limit_days > 60 then raise exception 'bad_range'; end if;
  if jsonb_typeof(p_rubric) <> 'array' or jsonb_array_length(p_rubric) = 0 then raise exception 'bad_rubric'; end if;
  for r_item in select value from jsonb_array_elements(p_rubric) loop
    if coalesce((r_item->>'weight')::int, 0) <= 0 or jsonb_typeof(r_item->'keywords') <> 'array' or jsonb_array_length(r_item->'keywords') = 0 then
      raise exception 'bad_rubric';
    end if;
    w_sum := w_sum + (r_item->>'weight')::int;
  end loop;
  if w_sum <> 100 then raise exception 'bad_rubric'; end if;

  update public.workshops set
    title = left(t, 120), track = left(tr, 40), field_id = p_field_id, axes = coalesce(p_axes, '[]'::jsonb),
    course_ref = btrim(coalesce(p_course_ref, '')), learning_outcomes = coalesce(p_outcomes, '[]'::jsonb),
    rubric = (select jsonb_agg(jsonb_build_object('id', p_id || 'r' || ord, 'label', val->>'label', 'weight', (val->>'weight')::int, 'keywords', val->'keywords') order by ord)
              from jsonb_array_elements(p_rubric) with ordinality as x(val, ord)),
    course_id = p_course_id, time_limit_days = p_time_limit_days, submit_rules = private.normalize_rules(p_submit_rules)
  where id = p_id;

  -- The latest round gets the new deadline (extend or reopen it).
  select id into last_cohort from public.workshop_cohorts where workshop_id = p_id order by starts_at desc, deadline desc limit 1;
  if last_cohort is not null then
    update public.workshop_cohorts set deadline = (p_deadline::text || ' 23:59:59+07')::timestamptz where id = last_cohort;
  end if;
  return p_id;
end;
$$;
revoke all on function public.admin_workshop_update(text, text, text, text, jsonb, text, jsonb, jsonb, date, text, int, jsonb) from public, anon;
grant execute on function public.admin_workshop_update(text, text, text, text, jsonb, text, jsonb, jsonb, date, text, int, jsonb) to authenticated;

-- Editing existing courses: admin_course_save takes the full skills list (p_axes, up to 3 rows) so editing a course
-- that teaches several skills doesn't shrink it to one. The old 13-argument version is replaced (p_axes defaults to
-- null = the single p_axis_id/p_from/p_to row, so older clients keep working).

drop function if exists public.admin_course_save(text, text, text, text, text, int, boolean, text, int, int, text, text, text);

create or replace function public.admin_course_save(
  p_id text, p_field_id text, p_title text, p_provider text, p_url text, p_hours int, p_free boolean,
  p_axis_id text, p_from int, p_to int, p_mode text default 'online', p_location text default '', p_schedule text default '',
  p_axes jsonb default null
)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  t text := btrim(coalesce(p_title, ''));
  pr text := btrim(coalesce(p_provider, ''));
  u text := btrim(coalesce(p_url, ''));
  loc text := btrim(coalesce(p_location, ''));
  axes jsonb := coalesce(p_axes, jsonb_build_array(jsonb_build_object('axisId', p_axis_id, 'from', p_from, 'to', p_to)));
  a jsonb;
  cid text;
begin
  if not private.is_admin() then raise exception 'wrong_role'; end if;
  if t = '' or pr = '' then raise exception 'empty'; end if;
  if u !~* '^https?://\S+$' then raise exception 'bad_url'; end if;
  if p_mode not in ('online', 'onsite') then raise exception 'bad_mode'; end if;
  if p_mode = 'onsite' and loc = '' then raise exception 'need_location'; end if;
  if p_hours is null or p_hours <= 0 then raise exception 'bad_range'; end if;
  if jsonb_typeof(axes) <> 'array' or jsonb_array_length(axes) not between 1 and 3 then raise exception 'bad_range'; end if;
  for a in select * from jsonb_array_elements(axes) loop
    if coalesce(a->>'axisId', '') not like (p_field_id || '.%') then raise exception 'not_found'; end if;
    if (a->>'from') is null or (a->>'to') is null or (a->>'from')::int < 0 or (a->>'to')::int > 4 or (a->>'from')::int >= (a->>'to')::int then
      raise exception 'bad_range';
    end if;
  end loop;
  cid := coalesce(nullif(btrim(coalesce(p_id, '')), ''), 'c-' || replace(gen_random_uuid()::text, '-', ''));
  insert into public.courses (id, field_id, title, provider, url, axes, hours, free, mode, location, schedule)
  values (cid, p_field_id, left(t, 120), left(pr, 80), left(u, 300), axes, p_hours, coalesce(p_free, false),
    p_mode, case when p_mode = 'onsite' then left(loc, 120) else '' end, left(btrim(coalesce(p_schedule, '')), 120))
  on conflict (id) do update
    set field_id = excluded.field_id, title = excluded.title, provider = excluded.provider, url = excluded.url, axes = excluded.axes,
        hours = excluded.hours, free = excluded.free, mode = excluded.mode, location = excluded.location, schedule = excluded.schedule;
  return cid;
end;
$$;
revoke all on function public.admin_course_save(text, text, text, text, text, int, boolean, text, int, int, text, text, text, jsonb) from public, anon;
grant execute on function public.admin_course_save(text, text, text, text, text, int, boolean, text, int, int, text, text, text, jsonb) to authenticated;

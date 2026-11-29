-- Course cover picture and a short description (shown on the course card and the course page).
-- Pictures go to the public `portfolio` bucket under the admin's folder: <admin uid>/course-<stamp>.jpg.

alter table public.courses
  add column if not exists summary text not null default '' check (char_length(summary) <= 500),
  add column if not exists image_path text;

-- p_image_path: null keeps the current picture, '' removes it, otherwise the admin's own uploaded object.
create or replace function public.admin_course_media(p_id text, p_summary text default '', p_image_path text default null)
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
  if char_length(btrim(coalesce(p_summary, ''))) > 500 then raise exception 'too_long'; end if;
  if p_image_path is not null and img <> '' then
    if img !~ ('^' || uid::text || '/course-[a-z0-9]+\.jpg$') then raise exception 'bad_image'; end if;
    if not exists (select 1 from storage.objects o where o.bucket_id = 'portfolio' and o.name = img) then raise exception 'bad_image'; end if;
  end if;
  update public.courses
     set summary = btrim(coalesce(p_summary, '')),
         image_path = case when p_image_path is null then image_path else nullif(img, '') end
   where id = p_id;
  if not found then raise exception 'not_found'; end if;
  return true;
end;
$$;
revoke all on function public.admin_course_media(text, text, text) from public, anon;
grant execute on function public.admin_course_media(text, text, text) to authenticated;

create or replace function private.courses_json()
returns jsonb
language sql
stable
set search_path = ''
as $$
  select coalesce(jsonb_agg(
    jsonb_build_object(
      'id', c.id, 'fieldId', c.field_id, 'title', c.title, 'provider', c.provider, 'url', c.url,
      'axes', c.axes, 'hours', c.hours, 'free', c.free, 'mode', c.mode, 'location', c.location, 'schedule', c.schedule,
      'summary', c.summary, 'image', c.image_path
    )
    order by c.created_at asc, c.id asc
  ), '[]'::jsonb)
  from public.courses c
$$;

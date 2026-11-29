-- Profile character picked in Settings (the career-discovery quiz was removed). Stored in discovery_profiles,
-- which growth_snapshot() already returns to every page, so the chosen character shows everywhere without
-- changing the snapshot. riasec/fit/keywords are left empty for these rows.
-- p_avatar null removes the character (the person falls back to their photo or the initial circle).

create or replace function public.set_avatar(p_avatar jsonb default null)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
begin
  if uid is null then raise exception 'signed_out'; end if;
  if not exists (select 1 from public.profiles where id = uid) then raise exception 'not_found'; end if;
  if p_avatar is null then
    delete from public.discovery_profiles where user_id = uid;
    return true;
  end if;
  if jsonb_typeof(p_avatar) <> 'object'
     or coalesce(p_avatar->>'body', '') not in ('R', 'I', 'A', 'S', 'E', 'C')
     or coalesce(p_avatar->>'accessory', '') not in ('wrench', 'glasses', 'beret', 'heart', 'crown', 'clipboard')
     or coalesce(p_avatar->>'eyes', '') not in ('round', 'happy', 'sparkle')
     or coalesce(p_avatar->>'mouth', '') not in ('smile', 'grin', 'open')
     or coalesce(p_avatar->>'bg', '') !~ '^#[0-9a-f]{6}$' then
    raise exception 'bad_image';
  end if;
  insert into public.discovery_profiles (user_id, riasec, fit, keywords, avatar, at)
  values (uid, '{"R":0,"I":0,"A":0,"S":0,"E":0,"C":0}'::jsonb, '[]'::jsonb, '[]'::jsonb,
          jsonb_build_object('body', p_avatar->>'body', 'accessory', p_avatar->>'accessory', 'eyes', p_avatar->>'eyes',
                             'mouth', p_avatar->>'mouth', 'bg', p_avatar->>'bg'), now())
  on conflict (user_id) do update set avatar = excluded.avatar, at = now();
  return true;
end;
$$;
revoke all on function public.set_avatar(jsonb) from public, anon;
grant execute on function public.set_avatar(jsonb) to authenticated;

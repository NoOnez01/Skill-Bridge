-- Security hygiene: remove functions the app no longer calls, so they are not reachable through the API.
--   save_discovery: the discovery quiz was removed (avatars now use set_avatar).
--   add_review(uuid, boolean, boolean, boolean): replaced by add_review(uuid, jsonb).
drop function if exists public.save_discovery(jsonb, jsonb, jsonb, jsonb);
drop function if exists public.add_review(uuid, boolean, boolean, boolean);

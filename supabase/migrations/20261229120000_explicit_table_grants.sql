-- Newer Supabase projects no longer give the API roles access to new tables by default, so say it here.
-- Only the tables the app reads directly (or listens to through Realtime) are opened, and RLS still decides
-- which rows; everything else goes through SECURITY DEFINER functions. Signed-out visitors get no table access.
grant select, insert, update on public.profiles to authenticated;
grant select on public.messages, public.chats, public.jobs, public.notifications, public.ai_runs
  to authenticated;

-- Edge Functions (service_role key, server side only).
grant select, insert, update, delete on all tables in schema public to service_role;

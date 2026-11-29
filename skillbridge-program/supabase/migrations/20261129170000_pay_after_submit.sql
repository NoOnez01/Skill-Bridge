-- Pay only after the worker has submitted the work (was: right after accepting). Same mock escrow otherwise.
create or replace function public.pay_job(p_job_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  j public.jobs;
  pay jsonb;
begin
  if uid is null then raise exception 'signed_out'; end if;
  select * into j from public.jobs where id = p_job_id for update;
  if j.id is null then raise exception 'not_found'; end if;
  if j.employer_id <> uid then raise exception 'wrong_role'; end if;
  if j.amount <= 0 or coalesce(j.payment->>'status', 'unpaid') <> 'unpaid' or j.status not in ('submitted', 'closed', 'completed', 'auto_closed') then
    raise exception 'cannot_pay';
  end if;
  pay := jsonb_build_object('status', 'held', 'paidAt', now(),
    'ref', 'MOCK-' || upper(left(replace(j.id::text, '-', ''), 6)) || '-' || upper(to_hex(extract(epoch from now())::bigint)));
  update public.jobs set payment = pay where id = j.id;
  insert into public.notifications (recipient, body)
  values (j.user_id::text, 'ผู้จ้างชำระค่าจ้าง "' || j.title || '" เข้าระบบแล้ว (จำลอง) เงินจะโอนให้เมื่อปิดงาน');
  return pay;
end;
$$;

revoke all on function public.pay_job(uuid) from public, anon;
grant execute on function public.pay_job(uuid) to authenticated;

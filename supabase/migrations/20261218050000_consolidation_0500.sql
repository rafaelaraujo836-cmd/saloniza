-- Run after the pre-existing portal protection trigger.
alter trigger pro_guard on public.employees rename to zz_pro_guard;
alter table public.employees add column payout_cycle text not null default 'monthly' check(payout_cycle in ('daily','weekly','fortnightly','monthly'));
alter table public.employee_commissions add column settled_on date, add column reversed_at timestamptz;
create index commissions_unsettled on public.employee_commissions(owner_id,employee_id,earned_at) where settled_on is null and reversed_at is null;
create table private.commission_log(id uuid, owner_id uuid, amount numeric, event text, occurred_at timestamptz default now());
revoke all on private.commission_log from public,anon,authenticated;
create function public.settle_commissions(p_ids uuid[]) returns integer language plpgsql security definer set search_path=public as $$
declare n integer;
begin
 with paid as (update employee_commissions set settled_on=(now() at time zone 'America/Sao_Paulo')::date
 where id=any(p_ids) and owner_id=auth.uid() and settled_on is null and reversed_at is null returning *)
 insert into private.commission_log(id,owner_id,amount,event) select id,owner_id,amount,'paid' from paid;
 get diagnostics n=row_count;
 return n;
end $$;
revoke all on function public.settle_commissions(uuid[]) from public,anon;
grant execute on function public.settle_commissions(uuid[]) to authenticated;

create function public.confirm_appointment(p_id uuid,p_paid boolean) returns jsonb language plpgsql security invoker set search_path=public as $$
declare a service_appointments; s services; e employees; ids uuid[]; pct numeric; value_due numeric; base numeric; today date:=(now() at time zone 'America/Sao_Paulo')::date;
begin
 select * into strict a from service_appointments where id=p_id and owner_id=auth.uid() for update;
 if not p_paid then
  if exists(select from client_payments where appointment_id=a.id) then raise exception 'Estorne o recebimento antes de marcar como não pago.'; end if;
  update service_appointments set payment_status='unpaid' where id=a.id;
  return '{}'::jsonb;
 end if;
 if a.visit_status='cancelled' then raise exception 'Atendimento cancelado.'; end if;
 select * into strict s from services where id=a.service_id and owner_id=auth.uid();
 select amount into base from client_payments where appointment_id=a.id and owner_id=auth.uid();
 if not found then
   base:=s.price;
   insert into client_payments(owner_id,client_id,service_id,service_name,amount,paid_at,appointment_id)
   values(auth.uid(),a.client_id,s.id,a.service_name,base,today,a.id);
 end if;
 update clients set listed=true where id=a.client_id and owner_id=auth.uid();
 select array_agg(distinct employee_id) into ids from service_employees where service_id=s.id and owner_id=auth.uid();
 select * into e from employees where owner_id=auth.uid() and id=coalesce(a.employee_id,case when cardinality(ids)=1 then ids[1] when ids is null then s.employee_id end);
 pct:=case when e.commission_scope='per_service' then s.commission_percent else e.commission_percent end;
 if e.pay_type in ('commission','both') and pct>0 and base>0 then
  value_due:=round(base*pct/100,2);
  insert into employee_commissions(owner_id,employee_id,appointment_id,service_name,base_amount,percent,amount,earned_at)
  values(auth.uid(),e.id,a.id,a.service_name,base,pct,value_due,today)
  on conflict(appointment_id) where appointment_id is not null do update set reversed_at=null
  where employee_commissions.reversed_at is not null and employee_commissions.owner_id=auth.uid();
 end if;
 update service_appointments set payment_status='paid',visit_status=case when (select completion_rule from salons where owner_id=auth.uid())='manual' then visit_status else 'completed' end where id=a.id;
 return jsonb_build_object('employeeName',e.name,'commissionAmount',value_due);
end $$;
revoke all on function public.confirm_appointment(uuid,boolean) from public,anon;
grant execute on function public.confirm_appointment(uuid,boolean) to authenticated;

create function private.undo_commission() returns trigger language plpgsql security definer set search_path=public as $$
begin
 if old.appointment_id is not null then
  with undone as (update employee_commissions set reversed_at=now() where owner_id=old.owner_id and appointment_id=old.appointment_id and reversed_at is null returning *)
  insert into private.commission_log(id,owner_id,amount,event) select id,owner_id,amount,'reversed' from undone;
  update service_appointments set payment_status='unpaid' where owner_id=old.owner_id and id=old.appointment_id;
 end if;
 return old;
end $$;
create trigger undo_commission after delete on public.client_payments for each row execute function private.undo_commission();
do $edit$
declare src text;
begin
  select pg_get_functiondef(oid) into strict src from pg_proc where pronamespace='public'::regnamespace and proname='staff_portal_board';
  if strpos(src,$old$'amount', m.amount$old$)=0 then raise exception 'Versão incompatível de staff_portal_board'; end if;
  execute replace(src,$old$'amount', m.amount$old$,$new$'amount', m.amount, 'settled_on', m.settled_on$new$);
end $edit$;
do $edit$
declare src text;
begin
  select pg_get_functiondef(oid) into strict src from pg_proc where pronamespace='public'::regnamespace and proname='staff_portal_board';
  if strpos(src,$old$where m.employee_id = v_employee.id$old$)=0 then raise exception 'Versão incompatível de staff_portal_board'; end if;
  execute replace(src,$old$where m.employee_id = v_employee.id$old$,$new$where m.employee_id = v_employee.id and m.reversed_at is null$new$);
end $edit$;

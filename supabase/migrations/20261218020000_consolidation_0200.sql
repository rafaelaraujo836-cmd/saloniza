create table private.demo_salons(salon_id uuid primary key references public.salons(id) on delete cascade, plan text references public.platform_plans(id));
revoke all on private.demo_salons from public,anon,authenticated;
create function public.admin_demo(p_token text,p_id uuid,p_plan text) returns void language plpgsql security definer set search_path=public as $$
declare actor uuid; s public.salons;
begin
 actor:=public.admin_require(p_token);
 select * into strict s from public.salons where id=p_id for update;
 if p_plan is not null and (s.asaas_customer_id is not null or s.asaas_subscription_id is not null or s.asaas_pending_subscription_id is not null
  or exists(select from subscription_payments where salon_id=p_id)
  or exists(select from referral_attributions where p_id in (referrer_salon_id,referred_salon_id))) then
  raise exception 'Use um estabelecimento novo, sem cobrança ou indicação vinculada.';
 end if;
 insert into private.demo_salons values(p_id,p_plan) on conflict(salon_id) do update set plan=excluded.plan;
 update whatsapp_messages set sent_at=now(),error='Simulação sem envio' where owner_id=s.owner_id and sent_at is null;
 perform private.record_security_event('admin',actor::text,p_id,'demo_plan','ok',coalesce(p_plan,'off'));
end $$;
create function public.my_demo() returns text language sql stable security definer set search_path=public as $$
 select d.plan from private.demo_salons d join salons s on s.id=d.salon_id where s.owner_id=auth.uid()
$$;
revoke all on function public.my_demo() from public,anon;
grant execute on function public.my_demo() to authenticated;
create function private.demo_payment_guard() returns trigger language plpgsql security definer set search_path=public as $$
begin
 if exists(select from private.demo_salons where salon_id=new.salon_id and plan is not null) then raise exception 'Demonstração sem cobrança.'; end if;
 return new;
end $$;
create trigger demo_payment_guard before insert or update on public.subscription_payments for each row execute function private.demo_payment_guard();
create function private.demo_message_guard() returns trigger language plpgsql security definer set search_path=public as $$
begin
 if exists(select from private.demo_salons d join salons s on s.id=d.salon_id where s.owner_id=new.owner_id and d.plan is not null) then
  new.sent_at:=now(); new.error:='Simulação sem envio';
 end if;
 return new;
end $$;
create trigger demo_messages before insert on public.whatsapp_messages for each row execute function private.demo_message_guard();
do $edit$
declare src text;
begin
  select pg_get_functiondef(oid) into strict src from pg_proc where pronamespace='public'::regnamespace and proname='salon_entitlement';
  if strpos(src,$old$  if v_plan is not null then$old$)=0 then raise exception 'Versão incompatível de salon_entitlement'; end if;
  execute replace(src,$old$  if v_plan is not null then$old$,$new$  if exists(select from private.demo_salons where salon_id=v_salon.id and plan is not null) then
    select plan into v_plan from private.demo_salons where salon_id=v_salon.id;
    v_entitled:=true;
  elsif v_plan is not null then$new$);
end $edit$;
do $edit$
declare src text;
begin
  select pg_get_functiondef(oid) into strict src from pg_proc where pronamespace='public'::regnamespace and proname='admin_companies';
  if strpos(src,$old$      s.logo_url,$old$)=0 then raise exception 'Versão incompatível de admin_companies'; end if;
  execute replace(src,$old$      s.logo_url,$old$,$new$      (select plan from private.demo_salons where salon_id=s.id) as demo_plan,
      s.logo_url,$new$);
end $edit$;
do $edit$
declare src text;
begin
  select pg_get_functiondef(oid) into strict src from pg_proc where pronamespace='public'::regnamespace and proname='admin_dashboard';
  if strpos(src,$old$into v_companies from public.salons;$old$)=0 then raise exception 'Versão incompatível de admin_dashboard'; end if;
  execute replace(src,$old$into v_companies from public.salons;$old$,$new$into v_companies from public.salons s where not exists(select from private.demo_salons where salon_id=s.id and plan is not null);$new$);
end $edit$;
do $edit$
declare src text;
begin
  select pg_get_functiondef(oid) into strict src from pg_proc where pronamespace='public'::regnamespace and proname='claim_referral';
  if strpos(src,$old$if v_salon.id is null then$old$)=0 then raise exception 'Versão incompatível de claim_referral'; end if;
  execute replace(src,$old$if v_salon.id is null then$old$,$new$if v_salon.id is null or public.my_demo() is not null then$new$);
end $edit$;
do $edit$
declare src text;
begin
  select pg_get_functiondef(oid) into strict src from pg_proc where pronamespace='public'::regnamespace and proname='dispatch_whatsapp_due';
  if strpos(src,$old$  loop
    if exists ($old$)=0 then raise exception 'Versão incompatível de dispatch_whatsapp_due'; end if;
  execute replace(src,$old$  loop
    if exists ($old$,$new$  loop
    if exists(select from private.demo_salons d join salons s on s.id=d.salon_id where s.owner_id=msg.owner_id and d.plan is not null) then
      update public.whatsapp_messages set sent_at=now(),error='Simulação sem envio' where id=msg.id;
      continue;
    end if;
    if exists ($new$);
end $edit$;

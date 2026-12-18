alter table public.platform_plans add column available boolean not null default true,
 add column employee_limit int check(employee_limit>=0), add column client_limit int check(client_limit>=0),
 add column offer_features text[], add column portal boolean not null default true;
create table private.plan_history(at timestamptz default now(), actor uuid, previous jsonb, published jsonb);
create table private.contract_terms(salon_id uuid, subscription text, plan text, terms jsonb not null,primary key(salon_id,subscription,plan));
revoke all on private.plan_history,private.contract_terms from public,anon,authenticated;

create function private.offers() returns jsonb language sql stable security definer set search_path=public as $$
 with plans as (
 select p.*,coalesce(p.offer_features,array(select feature_id from platform_plan_features where plan_id=p.id)) ids
 from platform_plans p
 ), normalized as (
 select *,case when 'funcionarios_ilimitados'=any(ids) then null else coalesce(employee_limit,5) end staff,
 case when 'clientes_ilimitados'=any(ids) then null else coalesce(client_limit,250) end clients from plans
 )
 select coalesce(jsonb_agg(jsonb_build_object('id',id,'name',name,'price',price,'tagline',tagline,'sort_order',sort_order,
 'highlighted',highlighted,'available',available,'employee_limit',staff,'client_limit',clients,'portal',portal,
 'features',(select jsonb_agg(jsonb_build_object('id',f.id,'label',case f.id
 when 'funcionarios_3' then 'Até '||p.staff||' profissionais'
 when 'clientes_50' then 'Até '||p.clients||' clientes'
 else f.label end) order by f.sort_order) from platform_features f where f.id=any(p.ids))) order by sort_order,id),'[]')
 from normalized p
$$;
revoke all on function private.offers() from public,anon,authenticated;
create or replace function public.platform_catalog() returns jsonb language sql stable security definer set search_path=public as $$
 select coalesce(jsonb_agg(item order by pos),'[]') from jsonb_array_elements(private.offers()) with ordinality a(item,pos)
 where (item->>'available')::boolean
$$;
grant execute on function public.platform_catalog() to anon,authenticated;
do $edit$
declare src text;
begin
  select pg_get_functiondef(oid) into strict src from pg_proc where pronamespace='public'::regnamespace and proname='admin_plans';
  if strpos(src,$old$public.platform_catalog()$old$)=0 then raise exception 'Versão incompatível de admin_plans'; end if;
  execute replace(src,$old$public.platform_catalog()$old$,$new$private.offers()$new$);
end $edit$;

-- Preserve the catalog in force before the first edit. Never modify remote charges.
insert into private.contract_terms
select s.id,coalesce(s.asaas_subscription_id,'manual'),s.subscription_plan,t
from salons s cross join jsonb_array_elements(private.offers()) t
where t->>'id'=s.subscription_plan and (s.asaas_subscription_id is not null or exists(select from subscription_payments sp where sp.salon_id=s.id and sp.reversed_at is null))
on conflict do nothing;
insert into private.contract_terms
select s.id,s.asaas_pending_subscription_id,s.asaas_pending_plan,t
from salons s cross join jsonb_array_elements(private.offers()) t
where t->>'id'=s.asaas_pending_plan and s.asaas_pending_subscription_id is not null on conflict do nothing;

create function private.freeze_offer() returns trigger language plpgsql security definer set search_path=public as $$
begin
 if new.asaas_pending_subscription_id is not null and new.asaas_pending_subscription_id is distinct from old.asaas_pending_subscription_id then
  if exists(select from private.demo_salons where salon_id=new.id and plan is not null) then raise exception 'Conta demonstrativa.'; end if;
  insert into private.contract_terms select new.id,new.asaas_pending_subscription_id,new.asaas_pending_plan,t
   from jsonb_array_elements(platform_catalog()) t where t->>'id'=new.asaas_pending_plan on conflict do nothing;
 end if;
 return new;
end $$;
create trigger freeze_offer after update on public.salons for each row execute function private.freeze_offer();

create function public.admin_publish_offer(p_token text,p_id text,p_data jsonb) returns void language plpgsql security definer set search_path=public as $$
declare actor uuid; before_data jsonb; ids text[]; staff int; clients int; amount numeric;
begin
 actor:=admin_require(p_token);
 perform pg_advisory_xact_lock(7230441);
 before_data:=private.offers();
 staff:=(p_data->>'employee_limit')::int;
 clients:=(p_data->>'client_limit')::int;
 amount:=(p_data->>'price')::numeric;
 if nullif(trim(p_data->>'name'),'') is null or amount is null or amount<=0 or amount<>round(amount,2)
 or (p_data->>'highlighted')::boolean and not (p_data->>'available')::boolean then raise exception 'Revise nome, preço e disponibilidade.'; end if;
 select array_agg(distinct f.id) into ids from platform_features f where (p_data->'ids') ? f.id
 and f.id not in ('funcionarios_3','funcionarios_ilimitados','clientes_50','clientes_ilimitados');
 ids:=coalesce(ids,'{}') || array[case when staff is null then 'funcionarios_ilimitados' else 'funcionarios_3' end,
 case when clients is null then 'clientes_ilimitados' else 'clientes_50' end];
 if (p_data->>'highlighted')::boolean then update platform_plans set highlighted=false where highlighted; end if;
 update platform_plans set name=trim(p_data->>'name'),tagline=trim(p_data->>'tagline'),price=amount,
  employee_limit=staff,client_limit=clients,offer_features=ids,highlighted=(p_data->>'highlighted')::boolean,
  available=(p_data->>'available')::boolean,portal=(p_data->>'portal')::boolean,sort_order=(p_data->>'sort_order')::int where id=p_id;
 if not found then raise exception 'Plano desconhecido.'; end if;
 insert into private.plan_history values(now(),actor,before_data,private.offers());
 perform private.record_security_event('admin',actor::text,null,'plan_published','ok',p_id);
end $$;
revoke execute on function public.admin_save_plan(text,text,text,text,numeric), public.admin_set_plan_feature(text,text,text,boolean) from public,anon,authenticated;
do $edit$
declare src text;
begin
  select pg_get_functiondef(oid) into strict src from pg_proc where pronamespace='public'::regnamespace and proname='salon_entitlement';
  if strpos(src,$old$  v_features jsonb;$old$)=0 then raise exception 'Versão incompatível de salon_entitlement'; end if;
  execute replace(src,$old$  v_features jsonb;$old$,$new$  v_features jsonb;
  terms jsonb;
  paid_plan boolean;$new$);
end $edit$;
do $edit$
declare src text;
begin
  select pg_get_functiondef(oid) into strict src from pg_proc where pronamespace='public'::regnamespace and proname='salon_entitlement';
  if strpos(src,$old$  v_trial_end := null;$old$)=0 then raise exception 'Versão incompatível de salon_entitlement'; end if;
  execute replace(src,$old$  v_trial_end := null;$old$,$new$  paid_plan:=v_plan is not null;
  v_trial_end := null;$new$);
end $edit$;
do $edit$
declare src text;
begin
  select pg_get_functiondef(oid) into strict src from pg_proc where pronamespace='public'::regnamespace and proname='salon_entitlement';
  if strpos(src,$old$  select coalesce(jsonb_agg(pf.feature_id), '[]'::jsonb) into v_features
  from public.platform_plan_features pf
  where pf.plan_id = v_plan;$old$)=0 then raise exception 'Versão incompatível de salon_entitlement'; end if;
  execute replace(src,$old$  select coalesce(jsonb_agg(pf.feature_id), '[]'::jsonb) into v_features
  from public.platform_plan_features pf
  where pf.plan_id = v_plan;$old$,$new$  if paid_plan then
    select c.terms into terms from private.contract_terms c where c.salon_id=v_salon.id and c.subscription=coalesce(v_salon.asaas_subscription_id,'manual') and c.plan=v_plan;
  end if;
  if terms is null then select t into terms from jsonb_array_elements(private.offers()) t where t->>'id'=v_plan; end if;
  select jsonb_agg(f->>'id') into v_features from jsonb_array_elements(terms->'features') f;$new$);
end $edit$;
do $edit$
declare src text;
begin
  select pg_get_functiondef(oid) into strict src from pg_proc where pronamespace='public'::regnamespace and proname='salon_entitlement';
  if strpos(src,$old$'entitled', v_entitled,$old$)=0 then raise exception 'Versão incompatível de salon_entitlement'; end if;
  execute replace(src,$old$'entitled', v_entitled,$old$,$new$'entitled', v_entitled, 'employee_limit', terms->'employee_limit', 'client_limit', terms->'client_limit', 'portal',terms->'portal',$new$);
end $edit$;
do $edit$
declare src text;
begin
  select pg_get_functiondef(oid) into strict src from pg_proc where pronamespace='public'::regnamespace and proname='current_salon_gate';
  if strpos(src,$old$'feature_ids', v_gate->'feature_ids',$old$)=0 then raise exception 'Versão incompatível de current_salon_gate'; end if;
  execute replace(src,$old$'feature_ids', v_gate->'feature_ids',$old$,$new$'feature_ids', v_gate->'feature_ids','employee_limit',v_gate->'employee_limit','client_limit',v_gate->'client_limit','demo',public.my_demo(),$new$);
end $edit$;
do $edit$
declare src text;
begin
  select pg_get_functiondef(oid) into strict src from pg_proc where pronamespace='public'::regnamespace and proname='enforce_plan_capacity';
  if strpos(src,$old$  v_features := public.salon_entitlement$old$)=0 then raise exception 'Versão incompatível de enforce_plan_capacity'; end if;
  execute replace(src,$old$  v_features := public.salon_entitlement$old$,$new$  perform pg_advisory_xact_lock(hashtextextended(new.owner_id::text,1));
  v_features := public.salon_entitlement$new$);
end $edit$;
do $edit$
declare src text;
begin
  select pg_get_functiondef(oid) into strict src from pg_proc where pronamespace='public'::regnamespace and proname='enforce_plan_capacity';
  if strpos(src,$old$if v_count >= 250 then
      raise exception 'O plano permite até 250 clientes.';$old$)=0 then raise exception 'Versão incompatível de enforce_plan_capacity'; end if;
  execute replace(src,$old$if v_count >= 250 then
      raise exception 'O plano permite até 250 clientes.';$old$,$new$if v_count >= (public.salon_entitlement(new.owner_id)->>'client_limit')::int then
      raise exception 'Limite de clientes do plano atingido.';$new$);
end $edit$;
do $edit$
declare src text;
begin
  select pg_get_functiondef(oid) into strict src from pg_proc where pronamespace='public'::regnamespace and proname='enforce_plan_capacity';
  if strpos(src,$old$if v_count >= 5 then
      raise exception 'O plano permite até 5 funcionários.';$old$)=0 then raise exception 'Versão incompatível de enforce_plan_capacity'; end if;
  execute replace(src,$old$if v_count >= 5 then
      raise exception 'O plano permite até 5 funcionários.';$old$,$new$if v_count >= (public.salon_entitlement(new.owner_id)->>'employee_limit')::int then
      raise exception 'Limite de profissionais do plano atingido.';$new$);
end $edit$;
do $edit$
declare src text;
begin
  select pg_get_functiondef(oid) into strict src from pg_proc where pronamespace='public'::regnamespace and proname='staff_portal_board';
  if strpos(src,$old$  select s.name, s.whatsapp_booking_message$old$)=0 then raise exception 'Versão incompatível de staff_portal_board'; end if;
  execute replace(src,$old$  select s.name, s.whatsapp_booking_message$old$,$new$  if (public.salon_entitlement(v_employee.owner_id)->>'portal')::boolean is not true then return null; end if;
  select s.name, s.whatsapp_booking_message$new$);
end $edit$;
do $edit$
declare src text;
begin
  select pg_get_functiondef(oid) into strict src from pg_proc where pronamespace='public'::regnamespace and proname='asaas_apply_notice';
  if strpos(src,$old$  select price into v_price from public.platform_plans where id = v_plan;$old$)=0 then raise exception 'Versão incompatível de asaas_apply_notice'; end if;
  execute replace(src,$old$  select price into v_price from public.platform_plans where id = v_plan;$old$,$new$  select (terms->>'price')::numeric into v_price from private.contract_terms where salon_id=v_salon and subscription=v_subscription and plan=v_plan;
  if v_price is null then select price into v_price from public.platform_plans where id=v_plan and available; end if;$new$);
end $edit$;
do $edit$
declare src text;
begin
  select pg_get_functiondef(oid) into strict src from pg_proc where pronamespace='public'::regnamespace and proname='asaas_apply_notice';
  if strpos(src,$old$v_amount + 0.009 < v_price$old$)=0 then raise exception 'Versão incompatível de asaas_apply_notice'; end if;
  execute replace(src,$old$v_amount + 0.009 < v_price$old$,$new$v_amount <> v_price$new$);
end $edit$;

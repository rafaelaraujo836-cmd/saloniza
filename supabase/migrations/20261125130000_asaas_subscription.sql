alter table public.salons
  add column if not exists asaas_customer_id text,
  add column if not exists asaas_subscription_id text,
  add column if not exists asaas_pending_subscription_id text,
  add column if not exists asaas_pending_plan text;

alter table public.salons
  drop constraint if exists salons_asaas_pending_plan_check;

alter table public.salons
  add constraint salons_asaas_pending_plan_check
  check (asaas_pending_plan is null or asaas_pending_plan in ('starter', 'professional', 'business'));

alter table public.subscription_payments
  add column if not exists asaas_payment_id text;

create unique index if not exists subscription_payments_asaas_payment_id_idx
  on public.subscription_payments (asaas_payment_id)
  where asaas_payment_id is not null;

create index if not exists salons_asaas_customer_id_idx
  on public.salons (asaas_customer_id)
  where asaas_customer_id is not null;

create index if not exists salons_asaas_subscription_id_idx
  on public.salons (asaas_subscription_id)
  where asaas_subscription_id is not null;

create index if not exists salons_asaas_pending_subscription_id_idx
  on public.salons (asaas_pending_subscription_id)
  where asaas_pending_subscription_id is not null;

alter table public.platform_settings
  add column if not exists asaas_webhook_hash text;

drop policy if exists "owner inserts subscription payments" on public.subscription_payments;
revoke insert on public.subscription_payments from authenticated;

create or replace function public.asaas_require(p_token text)
returns void
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_hash text;
begin
  select asaas_webhook_hash into v_hash from public.platform_settings where id = 1;
  if coalesce(v_hash, '') = '' or coalesce(p_token, '') = '' or v_hash is distinct from crypt(p_token, v_hash) then
    raise exception 'Pagamento não autorizado.';
  end if;
end;
$$;

create or replace function public.asaas_save_pending(
  p_token text,
  p_salon_id uuid,
  p_customer_id text,
  p_subscription_id text,
  p_plan text
)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  perform public.asaas_require(p_token);
  if p_plan not in ('starter', 'professional', 'business') then
    raise exception 'Plano inválido.';
  end if;
  update public.salons
  set
    asaas_customer_id = nullif(p_customer_id, ''),
    asaas_pending_subscription_id = nullif(p_subscription_id, ''),
    asaas_pending_plan = p_plan,
    updated_at = now()
  where id = p_salon_id;
  if not found then
    raise exception 'Salão não encontrado.';
  end if;
end;
$$;

create or replace function public.asaas_apply_notice(
  p_token text,
  p_kind text,
  p_payment_id text,
  p_subscription_id text,
  p_customer_id text,
  p_external_reference text,
  p_amount numeric,
  p_paid_on date
)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_salon uuid;
  v_plan text;
  v_old text;
  v_ref text := lower(trim(coalesce(p_external_reference, '')));
  v_customer text := coalesce(p_customer_id, '');
  v_subscription text := coalesce(p_subscription_id, '');
begin
  perform public.asaas_require(p_token);
  if p_kind not in ('paid', 'overdue') then
    raise exception 'Aviso inválido.';
  end if;

  if v_ref ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}:(starter|professional|business)$' then
    v_salon := split_part(v_ref, ':', 1)::uuid;
    v_plan := split_part(v_ref, ':', 2);
  else
    select s.id, coalesce(s.asaas_pending_plan, s.subscription_plan)
      into v_salon, v_plan
    from public.salons s
    where (v_subscription <> '' and (s.asaas_subscription_id = v_subscription or s.asaas_pending_subscription_id = v_subscription))
       or (v_customer <> '' and s.asaas_customer_id = v_customer)
    limit 1;
  end if;

  if v_salon is null
    or v_plan not in ('starter', 'professional', 'business')
    or not exists (select 1 from public.salons where id = v_salon) then
    raise exception 'Salão não encontrado.';
  end if;

  if p_kind = 'overdue' then
    update public.salons
    set subscription_active = false, updated_at = now()
    where id = v_salon
      and asaas_subscription_id = v_subscription
      and (asaas_pending_subscription_id is null or asaas_pending_subscription_id is distinct from v_subscription);
    return '';
  end if;

  if coalesce(p_payment_id, '') = '' then
    raise exception 'Cobrança inválida.';
  end if;
  if exists (select 1 from public.subscription_payments where asaas_payment_id = p_payment_id) then
    return 'skip';
  end if;

  select asaas_subscription_id into v_old from public.salons where id = v_salon;

  update public.salons
  set
    subscription_plan = v_plan,
    subscription_active = true,
    asaas_customer_id = coalesce(nullif(v_customer, ''), asaas_customer_id),
    asaas_subscription_id = nullif(v_subscription, ''),
    asaas_pending_subscription_id = case
      when asaas_pending_subscription_id = v_subscription then null
      else asaas_pending_subscription_id
    end,
    asaas_pending_plan = case
      when asaas_pending_subscription_id = v_subscription then null
      else asaas_pending_plan
    end,
    updated_at = now()
  where id = v_salon;

  insert into public.subscription_payments (salon_id, owner_id, plan_id, amount, paid_at, asaas_payment_id)
  select s.id, s.owner_id, v_plan, round(coalesce(p_amount, 0), 2), coalesce(p_paid_on, (timezone('America/Sao_Paulo', now()))::date), p_payment_id
  from public.salons s
  where s.id = v_salon
  on conflict (asaas_payment_id) where asaas_payment_id is not null do nothing;

  if v_old is not null and v_old <> v_subscription then
    return v_old;
  end if;
  return 'applied';
end;
$$;

create or replace function public.protect_salon_billing()
returns trigger
language plpgsql
as $$
begin
  if current_user in ('authenticated', 'anon') then
    if new.subscription_plan is distinct from old.subscription_plan
      or new.subscription_active is distinct from old.subscription_active
      or new.account_active is distinct from old.account_active
      or new.trial_ends_at is distinct from old.trial_ends_at
      or new.trial_plan is distinct from old.trial_plan
      or new.asaas_customer_id is distinct from old.asaas_customer_id
      or new.asaas_subscription_id is distinct from old.asaas_subscription_id
      or new.asaas_pending_plan is distinct from old.asaas_pending_plan
      or new.asaas_pending_subscription_id is distinct from old.asaas_pending_subscription_id
    then
      raise exception 'A assinatura só muda quando o pagamento é confirmado.';
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists salons_protect_billing on public.salons;
create trigger salons_protect_billing
  before update on public.salons
  for each row
  execute function public.protect_salon_billing();

revoke all on function public.asaas_require(text) from public, anon, authenticated;
revoke all on function public.asaas_save_pending(text, uuid, text, text, text) from public;
revoke all on function public.asaas_apply_notice(text, text, text, text, text, text, numeric, date) from public;
revoke all on function public.protect_salon_billing() from public;
grant execute on function public.protect_salon_billing() to anon, authenticated;

grant execute on function public.asaas_save_pending(text, uuid, text, text, text) to anon, authenticated;
grant execute on function public.asaas_apply_notice(text, text, text, text, text, text, numeric, date) to anon, authenticated;

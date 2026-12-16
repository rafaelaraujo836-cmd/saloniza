alter table public.salons
  add column if not exists subscription_cancelled_at timestamptz;

create or replace function public.protect_salon_billing()
returns trigger
language plpgsql
set search_path = public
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
      or new.subscription_cancelled_at is distinct from old.subscription_cancelled_at
    then
      raise exception 'A assinatura só muda quando o pagamento é confirmado.';
    end if;
  end if;
  return new;
end;
$$;

create or replace function public.cancel_own_subscription()
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'Sessão expirada. Entre novamente.';
  end if;

  update public.salons
  set
    subscription_active = false,
    asaas_subscription_id = null,
    asaas_pending_subscription_id = null,
    asaas_pending_plan = null,
    subscription_cancelled_at = now(),
    trial_ends_at = case when trial_ends_at > now() then now() else trial_ends_at end,
    updated_at = now()
  where owner_id = (select auth.uid());

  if not found then
    raise exception 'Salão não encontrado.';
  end if;
end;
$$;

revoke all on function public.cancel_own_subscription() from public, anon;
grant execute on function public.cancel_own_subscription() to authenticated;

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
    subscription_cancelled_at = null,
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

create or replace function public.current_salon_gate()
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_salon public.salons%rowtype;
  v_settings public.platform_settings%rowtype;
  v_plan text;
  v_entitled boolean := false;
  v_blocked text;
  v_features jsonb;
  v_support jsonb;
  v_trial_end timestamptz;
  v_cancelled boolean;
begin
  select * into v_settings from public.platform_settings where id = 1;
  select * into v_salon from public.salons where owner_id = auth.uid() limit 1;
  if v_salon.id is null then
    return jsonb_build_object('blocked', null, 'feature_ids', '[]'::jsonb, 'catalog', public.platform_catalog(), 'support', '{}'::jsonb);
  end if;

  v_plan := coalesce(v_salon.subscription_plan, 'starter');
  v_trial_end := null;
  v_cancelled := v_salon.subscription_cancelled_at is not null
    and coalesce(v_salon.subscription_active, true) = false
    and v_salon.asaas_subscription_id is null
    and v_salon.asaas_pending_subscription_id is null;

  if v_cancelled then
    v_entitled := false;
    v_plan := 'starter';
  elsif v_salon.trial_ends_at is not null and v_salon.trial_ends_at > now() then
    v_plan := coalesce(nullif(v_salon.trial_plan, ''), v_plan);
    v_entitled := true;
    if coalesce(v_salon.subscription_active, true) = false then
      v_trial_end := v_salon.trial_ends_at;
    end if;
  elsif v_settings.global_trial_days > 0
    and v_salon.created_at + make_interval(days => v_settings.global_trial_days) > now() then
    v_entitled := true;
    if coalesce(v_salon.subscription_active, true) = false then
      v_plan := coalesce(nullif(v_settings.global_trial_plan, ''), v_plan);
      v_trial_end := v_salon.created_at + make_interval(days => v_settings.global_trial_days);
    end if;
  elsif coalesce(v_salon.subscription_active, true) then
    v_entitled := true;
  else
    v_plan := 'starter';
  end if;

  if coalesce(v_salon.account_active, true) = false then
    v_blocked := 'inactive';
  elsif coalesce(v_settings.require_subscription, false) and not v_entitled then
    v_blocked := 'subscription';
  else
    v_blocked := null;
  end if;

  select coalesce(jsonb_agg(pf.feature_id), '[]'::jsonb) into v_features
  from public.platform_plan_features pf
  where pf.plan_id = v_plan;

  v_support := jsonb_build_object(
    'owner_name', coalesce(v_settings.owner_name, ''),
    'company_name', coalesce(v_settings.company_name, ''),
    'phone', coalesce(v_settings.support_phone, ''),
    'email', coalesce(v_settings.support_email, '')
  );

  return jsonb_build_object(
    'blocked', v_blocked,
    'plan', v_plan,
    'feature_ids', v_features,
    'catalog', public.platform_catalog(),
    'support', v_support,
    'require_subscription', coalesce(v_settings.require_subscription, false),
    'trial_ends_at', v_trial_end
  );
end;
$$;

alter table public.salons
  add column if not exists referral_code text;

create unique index if not exists salons_referral_code_idx
  on public.salons (referral_code)
  where referral_code is not null;

create table if not exists public.referral_attributions (
  id uuid primary key default gen_random_uuid(),
  referrer_salon_id uuid not null references public.salons (id) on delete cascade,
  referred_salon_id uuid not null references public.salons (id) on delete cascade,
  code text not null,
  registered_at timestamptz not null default now(),
  paid_at timestamptz,
  payment_id text,
  constraint referral_attributions_not_self check (referrer_salon_id <> referred_salon_id)
);

create unique index if not exists referral_attributions_referred_idx
  on public.referral_attributions (referred_salon_id);

create index if not exists referral_attributions_referrer_idx
  on public.referral_attributions (referrer_salon_id);

create table if not exists public.referral_rewards (
  id uuid primary key default gen_random_uuid(),
  salon_id uuid not null references public.salons (id) on delete cascade,
  milestone integer not null check (milestone > 0 and milestone % 5 = 0),
  earned_at timestamptz not null default now(),
  applied_at timestamptz,
  asaas_payment_id text,
  constraint referral_rewards_milestone_unique unique (salon_id, milestone)
);

create index if not exists referral_rewards_pending_idx
  on public.referral_rewards (salon_id)
  where applied_at is null;

alter table public.referral_attributions enable row level security;
alter table public.referral_rewards enable row level security;

revoke all on table public.referral_attributions from public, anon, authenticated;
revoke all on table public.referral_rewards from public, anon, authenticated;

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
      or new.referral_code is distinct from old.referral_code
    then
      raise exception 'A assinatura só muda quando o pagamento é confirmado.';
    end if;
  end if;
  return new;
end;
$$;

create or replace function public.referral_code_for(p_salon uuid)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_code text;
  v_existing text;
  v_alphabet constant text := 'abcdefghjkmnpqrstuvwxyz23456789';
  v_try integer := 0;
  v_i integer;
  v_n integer;
begin
  select referral_code into v_existing from public.salons where id = p_salon;
  if v_existing is not null then
    return v_existing;
  end if;
  if not exists (select 1 from public.salons where id = p_salon) then
    return null;
  end if;

  while v_try < 8 loop
    v_try := v_try + 1;
    v_code := '';
    for v_i in 1..8 loop
      v_n := 1 + floor(random() * length(v_alphabet))::integer;
      v_code := v_code || substr(v_alphabet, v_n, 1);
    end loop;
    begin
      update public.salons
      set referral_code = v_code, updated_at = now()
      where id = p_salon and referral_code is null;
      if found then
        return v_code;
      end if;
      select referral_code into v_existing from public.salons where id = p_salon;
      return v_existing;
    exception
      when unique_violation then
        null;
    end;
  end loop;
  return null;
end;
$$;

create or replace function public.referral_on_paid(p_salon uuid, p_payment_id text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_referrer uuid;
  v_paid integer;
begin
  perform public.referral_code_for(p_salon);

  update public.referral_attributions
  set paid_at = now(), payment_id = nullif(p_payment_id, '')
  where referred_salon_id = p_salon and paid_at is null
  returning referrer_salon_id into v_referrer;

  if v_referrer is null then
    return;
  end if;

  select count(*)::integer into v_paid
  from public.referral_attributions
  where referrer_salon_id = v_referrer and paid_at is not null;

  if v_paid < 5 or v_paid % 5 <> 0 then
    return;
  end if;

  insert into public.referral_rewards (salon_id, milestone)
  values (v_referrer, v_paid)
  on conflict (salon_id, milestone) do nothing;
exception
  when others then
    return;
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

  perform public.referral_on_paid(v_salon, p_payment_id);

  if v_old is not null and v_old <> v_subscription then
    return v_old;
  end if;
  return 'applied';
end;
$$;

create or replace function public.claim_referral(p_code text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_code text := lower(trim(coalesce(p_code, '')));
  v_salon public.salons%rowtype;
  v_referrer uuid;
begin
  if auth.uid() is null then
    raise exception 'Sessão expirada. Entre novamente.';
  end if;
  if v_code !~ '^[a-z0-9]{8}$' then
    return;
  end if;

  select * into v_salon from public.salons where owner_id = auth.uid() limit 1;
  if v_salon.id is null then
    return;
  end if;
  if v_salon.created_at < now() - interval '14 days' then
    return;
  end if;
  if exists (select 1 from public.subscription_payments where salon_id = v_salon.id) then
    return;
  end if;
  if exists (select 1 from public.referral_attributions where referred_salon_id = v_salon.id) then
    return;
  end if;

  select s.id into v_referrer
  from public.salons s
  where s.referral_code = v_code
    and s.id <> v_salon.id
    and exists (select 1 from public.subscription_payments p where p.salon_id = s.id)
  limit 1;

  if v_referrer is null then
    return;
  end if;

  insert into public.referral_attributions (referrer_salon_id, referred_salon_id, code)
  values (v_referrer, v_salon.id, v_code)
  on conflict (referred_salon_id) do nothing;
end;
$$;

create or replace function public.own_referral()
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_salon uuid;
  v_code text;
  v_registered integer;
  v_paid integer;
  v_rewards integer;
  v_pending integer;
begin
  if auth.uid() is null then
    raise exception 'Sessão expirada. Entre novamente.';
  end if;

  select id into v_salon from public.salons where owner_id = auth.uid() limit 1;
  if v_salon is null then
    return jsonb_build_object('eligible', false, 'code', null, 'registered', 0, 'paid', 0, 'rewards', 0, 'pending', 0);
  end if;

  if not exists (select 1 from public.subscription_payments where salon_id = v_salon)
    and not exists (
      select 1 from public.salons
      where id = v_salon and asaas_subscription_id is not null and coalesce(subscription_active, true)
    ) then
    return jsonb_build_object('eligible', false, 'code', null, 'registered', 0, 'paid', 0, 'rewards', 0, 'pending', 0);
  end if;

  v_code := public.referral_code_for(v_salon);
  select count(*)::integer into v_registered from public.referral_attributions where referrer_salon_id = v_salon;
  select count(*)::integer into v_paid from public.referral_attributions where referrer_salon_id = v_salon and paid_at is not null;
  select count(*)::integer into v_rewards from public.referral_rewards where salon_id = v_salon;
  select count(*)::integer into v_pending from public.referral_rewards where salon_id = v_salon and applied_at is null;

  return jsonb_build_object(
    'eligible', v_code is not null,
    'code', v_code,
    'registered', v_registered,
    'paid', v_paid,
    'rewards', v_rewards,
    'pending', v_pending
  );
end;
$$;

create or replace function public.admin_list_referrals(p_token text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_salon uuid;
begin
  perform public.admin_require(p_token);

  for v_salon in
    select distinct salon_id from public.subscription_payments
  loop
    perform public.referral_code_for(v_salon);
  end loop;

  return coalesce((
    select jsonb_agg(item.payload order by item.paid desc, item.name)
    from (
      select
        s.name,
        (select count(*) from public.referral_attributions a where a.referrer_salon_id = s.id and a.paid_at is not null) as paid,
        jsonb_build_object(
          'id', s.id,
          'name', s.name,
          'code', s.referral_code,
          'registered', (select count(*) from public.referral_attributions a where a.referrer_salon_id = s.id),
          'paid', (select count(*) from public.referral_attributions a where a.referrer_salon_id = s.id and a.paid_at is not null),
          'rewards', (select count(*) from public.referral_rewards r where r.salon_id = s.id),
          'pending', (select count(*) from public.referral_rewards r where r.salon_id = s.id and r.applied_at is null),
          'referrals', coalesce((
            select jsonb_agg(jsonb_build_object(
              'name', referred.name,
              'registered_at', attribution.registered_at,
              'paid_at', attribution.paid_at
            ) order by attribution.registered_at desc)
            from public.referral_attributions attribution
            join public.salons referred on referred.id = attribution.referred_salon_id
            where attribution.referrer_salon_id = s.id
          ), '[]'::jsonb)
        ) as payload
      from public.salons s
      where s.referral_code is not null
    ) item
  ), '[]'::jsonb);
end;
$$;

create or replace function public.referral_pending_rewards(p_token text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
begin
  perform public.asaas_require(p_token);
  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'reward_id', r.id,
      'subscription_id', s.asaas_subscription_id
    ) order by r.earned_at)
    from public.referral_rewards r
    join public.salons s on s.id = r.salon_id
    where r.applied_at is null
      and coalesce(s.asaas_subscription_id, '') <> ''
  ), '[]'::jsonb);
end;
$$;

create or replace function public.referral_mark_reward(p_token text, p_reward_id uuid, p_payment_id text)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  perform public.asaas_require(p_token);
  if coalesce(p_payment_id, '') = '' then
    return;
  end if;
  update public.referral_rewards
  set applied_at = now(), asaas_payment_id = p_payment_id
  where id = p_reward_id and applied_at is null;
end;
$$;

revoke all on function public.referral_code_for(uuid) from public, anon, authenticated;
revoke all on function public.referral_on_paid(uuid, text) from public, anon, authenticated;
revoke all on function public.claim_referral(text) from public, anon;
revoke all on function public.own_referral() from public, anon;
revoke all on function public.admin_list_referrals(text) from public;
revoke all on function public.referral_pending_rewards(text) from public;
revoke all on function public.referral_mark_reward(text, uuid, text) from public;

grant execute on function public.claim_referral(text) to authenticated;
grant execute on function public.own_referral() to authenticated;
grant execute on function public.admin_list_referrals(text) to anon, authenticated;
grant execute on function public.referral_pending_rewards(text) to anon, authenticated;
grant execute on function public.referral_mark_reward(text, uuid, text) to anon, authenticated;

do $$
declare
  v_salon uuid;
begin
  for v_salon in
    select distinct salon_id from public.subscription_payments
  loop
    perform public.referral_code_for(v_salon);
  end loop;
end $$;

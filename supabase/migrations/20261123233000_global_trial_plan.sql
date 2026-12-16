alter table public.platform_settings
  add column if not exists global_trial_plan text not null default 'professional';

alter table public.platform_settings
  drop constraint if exists platform_settings_global_trial_plan_check;

alter table public.platform_settings
  add constraint platform_settings_global_trial_plan_check
  check (global_trial_plan in ('starter', 'professional', 'business'));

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
begin
  select * into v_settings from public.platform_settings where id = 1;
  select * into v_salon from public.salons where owner_id = auth.uid() limit 1;
  if v_salon.id is null then
    return jsonb_build_object('blocked', null, 'feature_ids', '[]'::jsonb, 'catalog', public.platform_catalog(), 'support', '{}'::jsonb);
  end if;

  v_plan := coalesce(v_salon.subscription_plan, 'starter');
  v_trial_end := null;
  if v_salon.trial_ends_at is not null and v_salon.trial_ends_at > now() then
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

create or replace function public.admin_companies(p_token text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_settings public.platform_settings%rowtype;
  v_rows jsonb;
begin
  perform public.admin_require(p_token);
  select * into v_settings from public.platform_settings where id = 1;
  select coalesce(jsonb_agg(row_to_json(item)::jsonb), '[]'::jsonb) into v_rows
  from (
    select
      s.id,
      s.name,
      s.whatsapp,
      coalesce(u.email, '') as email,
      coalesce(s.subscription_plan, 'starter') as subscription_plan,
      coalesce(s.account_active, true) as account_active,
      coalesce(s.subscription_active, true) as subscription_active,
      s.trial_ends_at,
      s.trial_plan,
      s.created_at
    from public.salons s
    left join auth.users u on u.id = s.owner_id
    order by s.created_at desc
  ) item;
  return jsonb_build_object(
    'global_trial_days', coalesce(v_settings.global_trial_days, 0),
    'global_trial_plan', coalesce(nullif(v_settings.global_trial_plan, ''), 'professional'),
    'require_subscription', coalesce(v_settings.require_subscription, false),
    'companies', v_rows,
    'catalog', public.platform_catalog()
  );
end;
$$;

drop function if exists public.admin_set_global_trial(text, integer);

create or replace function public.admin_set_global_trial(p_token text, p_days integer, p_plan text)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  perform public.admin_require(p_token);
  if p_days is null or p_days < 0 then
    raise exception 'Informe um número de dias a partir de zero.';
  end if;
  if p_plan not in ('starter', 'professional', 'business') then
    raise exception 'Plano inválido.';
  end if;
  update public.platform_settings
  set global_trial_days = p_days, global_trial_plan = p_plan, updated_at = now()
  where id = 1;
end;
$$;

revoke all on function public.admin_set_global_trial(text, integer, text) from public;
grant execute on function public.admin_set_global_trial(text, integer, text) to anon, authenticated;

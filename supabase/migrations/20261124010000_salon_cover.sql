alter table public.salons
  add column if not exists cover_url text;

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
      s.logo_url,
      s.cover_url,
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

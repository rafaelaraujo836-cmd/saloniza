create or replace function public.admin_dashboard(p_token text, p_start date, p_end date)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_totals jsonb;
  v_payments jsonb;
  v_total numeric;
  v_companies integer;
  v_company_value numeric;
begin
  perform public.admin_require(p_token);
  select coalesce(jsonb_agg(jsonb_build_object(
    'plan_id', t.plan_id,
    'plan_name', t.plan_name,
    'amount', t.amount
  ) order by t.sort_order), '[]'::jsonb)
  into v_totals
  from (
    select p.id as plan_id, p.name as plan_name, p.sort_order, coalesce(sum(pay.amount), 0) as amount
    from public.platform_plans p
    left join public.subscription_payments pay
      on pay.plan_id = p.id and pay.paid_at between p_start and p_end
    group by p.id, p.name, p.sort_order
  ) t;

  select coalesce(sum(amount), 0) into v_total
  from public.subscription_payments
  where paid_at between p_start and p_end;

  select count(*)::integer into v_companies from public.salons;

  select coalesce(sum(amount), 0) into v_company_value
  from public.subscription_payments;

  select coalesce(jsonb_agg(row_to_json(item)::jsonb order by item.paid_at desc), '[]'::jsonb) into v_payments
  from (
    select pay.id, s.name as salon_name, coalesce(pl.name, pay.plan_id) as plan_name, pay.amount, pay.paid_at
    from public.subscription_payments pay
    join public.salons s on s.id = pay.salon_id
    left join public.platform_plans pl on pl.id = pay.plan_id
    where pay.paid_at between p_start and p_end
    order by pay.paid_at desc, pay.created_at desc
  ) item;

  return jsonb_build_object(
    'totals', v_totals,
    'total', v_total,
    'payments', v_payments,
    'company_count', v_companies,
    'company_value', v_company_value
  );
end;
$$;

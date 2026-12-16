create or replace function public.admin_new_payments(p_token text, p_after timestamptz)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_rows jsonb;
begin
  perform public.admin_require(p_token);
  select coalesce(jsonb_agg(row_to_json(item)::jsonb order by item.created_at), '[]'::jsonb)
  into v_rows
  from (
    select
      pay.id,
      s.name as salon_name,
      coalesce(pl.name, pay.plan_id) as plan_name,
      pay.amount,
      pay.created_at
    from public.subscription_payments pay
    join public.salons s on s.id = pay.salon_id
    left join public.platform_plans pl on pl.id = pay.plan_id
    where pay.created_at > coalesce(p_after, now())
    order by pay.created_at
  ) item;
  return v_rows;
end;
$$;

revoke all on function public.admin_new_payments(text, timestamptz) from public;
grant execute on function public.admin_new_payments(text, timestamptz) to anon, authenticated;

do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists (
       select 1 from pg_publication_tables
       where pubname = 'supabase_realtime'
         and schemaname = 'public'
         and tablename = 'service_appointments'
     ) then
    alter publication supabase_realtime add table public.service_appointments;
  end if;
end $$;

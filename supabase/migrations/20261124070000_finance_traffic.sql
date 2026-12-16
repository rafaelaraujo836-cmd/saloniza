alter table public.platform_incomes add column if not exists traffic text not null default 'none';
alter table public.platform_expenses add column if not exists traffic text not null default 'none';

alter table public.platform_incomes drop constraint if exists platform_incomes_traffic_check;
alter table public.platform_expenses drop constraint if exists platform_expenses_traffic_check;

alter table public.platform_incomes
  add constraint platform_incomes_traffic_check
  check (traffic in ('facebook', 'youtube', 'tiktok', 'google', 'organic', 'none'));

alter table public.platform_expenses
  add constraint platform_expenses_traffic_check
  check (traffic in ('facebook', 'youtube', 'tiktok', 'google', 'organic', 'none'));

create or replace function public.admin_platform_finance(p_token text, p_start date, p_end date)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_subscriptions numeric;
begin
  perform public.admin_require(p_token);
  select coalesce(sum(amount), 0) into v_subscriptions
  from public.subscription_payments
  where paid_at between p_start and p_end;

  return jsonb_build_object(
    'subscriptions', v_subscriptions,
    'incomes', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', id, 'name', name, 'amount', amount, 'received_at', received_at, 'tag', tag, 'traffic', traffic, 'created_at', created_at
      ) order by received_at desc, created_at desc)
      from public.platform_incomes
    ), '[]'::jsonb),
    'expenses', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', id, 'name', name, 'amount', amount, 'spent_at', spent_at, 'tag', tag, 'traffic', traffic, 'created_at', created_at
      ) order by spent_at desc, created_at desc)
      from public.platform_expenses
    ), '[]'::jsonb),
    'recurring_incomes', coalesce((
      select jsonb_agg(jsonb_build_object('id', id, 'name', name, 'amount', amount, 'due_day', due_day, 'starts_at', starts_at) order by name)
      from public.platform_recurring_incomes
    ), '[]'::jsonb),
    'recurring_expenses', coalesce((
      select jsonb_agg(jsonb_build_object('id', id, 'name', name, 'amount', amount, 'due_day', due_day, 'starts_at', starts_at) order by name)
      from public.platform_recurring_expenses
    ), '[]'::jsonb)
  );
end;
$$;

drop function if exists public.admin_platform_finance_add(text, text, text, numeric, date, text);

create or replace function public.admin_platform_finance_add(
  p_token text,
  p_direction text,
  p_name text,
  p_amount numeric,
  p_date date,
  p_tag text,
  p_traffic text
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_id uuid;
  v_name text := btrim(p_name);
  v_tag text := btrim(p_tag);
  v_traffic text := btrim(coalesce(p_traffic, 'none'));
begin
  perform public.admin_require(p_token);
  if v_name = '' or p_amount is null or p_amount < 0 or p_date is null or v_tag = '' then
    raise exception 'Informe descrição, valor, data e tag.';
  end if;
  if char_length(v_name) > 200 or char_length(v_tag) > 80 then
    raise exception 'Descrição ou tag muito longa.';
  end if;
  if v_traffic not in ('facebook', 'youtube', 'tiktok', 'google', 'organic', 'none') then
    raise exception 'Escolha a rede de tráfego.';
  end if;
  if p_direction = 'in' then
    insert into public.platform_incomes (name, amount, received_at, tag, traffic)
    values (v_name, p_amount, p_date, v_tag, v_traffic)
    returning id into v_id;
  elsif p_direction = 'out' then
    insert into public.platform_expenses (name, amount, spent_at, tag, traffic)
    values (v_name, p_amount, p_date, v_tag, v_traffic)
    returning id into v_id;
  else
    raise exception 'Lançamento inválido.';
  end if;
  return v_id;
end;
$$;

create or replace function public.admin_session_ok(p_token text)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
begin
  perform public.admin_require(p_token);
  return true;
end;
$$;

revoke all on function public.admin_platform_finance_add(text, text, text, numeric, date, text, text) from public;
revoke all on function public.admin_session_ok(text) from public;
grant execute on function public.admin_platform_finance_add(text, text, text, numeric, date, text, text) to anon, authenticated;
grant execute on function public.admin_session_ok(text) to anon, authenticated;

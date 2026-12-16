create table if not exists public.platform_incomes (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  amount numeric(12, 2) not null check (amount >= 0),
  received_at date not null default current_date,
  created_at timestamptz not null default now()
);

create table if not exists public.platform_expenses (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  amount numeric(12, 2) not null check (amount >= 0),
  spent_at date not null default current_date,
  created_at timestamptz not null default now()
);

create table if not exists public.platform_recurring_incomes (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  amount numeric(12, 2) not null check (amount >= 0),
  due_day int not null check (due_day >= 1 and due_day <= 31),
  starts_at date not null,
  created_at timestamptz not null default now()
);

create table if not exists public.platform_recurring_expenses (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  amount numeric(12, 2) not null check (amount >= 0),
  due_day int not null check (due_day >= 1 and due_day <= 31),
  starts_at date not null,
  created_at timestamptz not null default now()
);

alter table public.platform_incomes enable row level security;
alter table public.platform_expenses enable row level security;
alter table public.platform_recurring_incomes enable row level security;
alter table public.platform_recurring_expenses enable row level security;

revoke all on public.platform_incomes from public, anon, authenticated;
revoke all on public.platform_expenses from public, anon, authenticated;
revoke all on public.platform_recurring_incomes from public, anon, authenticated;
revoke all on public.platform_recurring_expenses from public, anon, authenticated;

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
      select jsonb_agg(jsonb_build_object('id', id, 'name', name, 'amount', amount, 'received_at', received_at) order by received_at desc, created_at desc)
      from public.platform_incomes
    ), '[]'::jsonb),
    'expenses', coalesce((
      select jsonb_agg(jsonb_build_object('id', id, 'name', name, 'amount', amount, 'spent_at', spent_at) order by spent_at desc, created_at desc)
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

create or replace function public.admin_platform_finance_add(
  p_token text,
  p_direction text,
  p_kind text,
  p_name text,
  p_amount numeric,
  p_date date
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_id uuid;
  v_name text := btrim(p_name);
  v_day int;
begin
  perform public.admin_require(p_token);
  if v_name = '' or p_amount is null or p_amount < 0 or p_date is null then
    raise exception 'Informe nome, valor e data.';
  end if;
  if p_direction not in ('in', 'out') or p_kind not in ('once', 'fixed') then
    raise exception 'Lançamento inválido.';
  end if;
  v_day := extract(day from p_date)::int;
  if p_direction = 'in' and p_kind = 'fixed' then
    insert into public.platform_recurring_incomes (name, amount, due_day, starts_at)
    values (v_name, p_amount, v_day, p_date)
    returning id into v_id;
  elsif p_direction = 'in' then
    insert into public.platform_incomes (name, amount, received_at)
    values (v_name, p_amount, p_date)
    returning id into v_id;
  elsif p_kind = 'fixed' then
    insert into public.platform_recurring_expenses (name, amount, due_day, starts_at)
    values (v_name, p_amount, v_day, p_date)
    returning id into v_id;
  else
    insert into public.platform_expenses (name, amount, spent_at)
    values (v_name, p_amount, p_date)
    returning id into v_id;
  end if;
  return v_id;
end;
$$;

create or replace function public.admin_platform_finance_delete(p_token text, p_bucket text, p_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  perform public.admin_require(p_token);
  if p_bucket = 'income' then
    delete from public.platform_incomes where id = p_id;
  elsif p_bucket = 'expense' then
    delete from public.platform_expenses where id = p_id;
  elsif p_bucket = 'recurring_income' then
    delete from public.platform_recurring_incomes where id = p_id;
  elsif p_bucket = 'recurring_expense' then
    delete from public.platform_recurring_expenses where id = p_id;
  else
    raise exception 'Lançamento inválido.';
  end if;
end;
$$;

revoke all on function public.admin_platform_finance(text, date, date) from public;
revoke all on function public.admin_platform_finance_add(text, text, text, text, numeric, date) from public;
revoke all on function public.admin_platform_finance_delete(text, text, uuid) from public;
grant execute on function public.admin_platform_finance(text, date, date) to anon, authenticated;
grant execute on function public.admin_platform_finance_add(text, text, text, text, numeric, date) to anon, authenticated;
grant execute on function public.admin_platform_finance_delete(text, text, uuid) to anon, authenticated;

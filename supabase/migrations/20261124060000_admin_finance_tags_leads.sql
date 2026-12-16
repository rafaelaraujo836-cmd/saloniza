alter table public.platform_incomes add column if not exists tag text not null default '';
alter table public.platform_expenses add column if not exists tag text not null default '';

create table if not exists public.platform_leads (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('business', 'influencer')),
  name text not null,
  company text not null default '',
  niche text not null default '',
  phone text not null default '',
  call_on date,
  call_time time,
  instagram text not null default '',
  followers integer check (followers is null or followers >= 0),
  traffic text not null check (traffic in ('facebook', 'youtube', 'tiktok', 'google', 'organic', 'none')),
  created_at timestamptz not null default now()
);

alter table public.platform_leads enable row level security;
revoke all on public.platform_leads from public, anon, authenticated;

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
        'id', id, 'name', name, 'amount', amount, 'received_at', received_at, 'tag', tag, 'created_at', created_at
      ) order by received_at desc, created_at desc)
      from public.platform_incomes
    ), '[]'::jsonb),
    'expenses', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', id, 'name', name, 'amount', amount, 'spent_at', spent_at, 'tag', tag, 'created_at', created_at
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

drop function if exists public.admin_platform_finance_add(text, text, text, text, numeric, date);

create or replace function public.admin_platform_finance_add(
  p_token text,
  p_direction text,
  p_name text,
  p_amount numeric,
  p_date date,
  p_tag text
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
begin
  perform public.admin_require(p_token);
  if v_name = '' or p_amount is null or p_amount < 0 or p_date is null or v_tag = '' then
    raise exception 'Informe descrição, valor, data e tag.';
  end if;
  if char_length(v_name) > 200 or char_length(v_tag) > 80 then
    raise exception 'Descrição ou tag muito longa.';
  end if;
  if p_direction = 'in' then
    insert into public.platform_incomes (name, amount, received_at, tag)
    values (v_name, p_amount, p_date, v_tag)
    returning id into v_id;
  elsif p_direction = 'out' then
    insert into public.platform_expenses (name, amount, spent_at, tag)
    values (v_name, p_amount, p_date, v_tag)
    returning id into v_id;
  else
    raise exception 'Lançamento inválido.';
  end if;
  return v_id;
end;
$$;

create or replace function public.admin_platform_leads(p_token text)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  perform public.admin_require(p_token);
  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'id', id,
      'kind', kind,
      'name', name,
      'company', company,
      'niche', niche,
      'phone', phone,
      'call_on', call_on,
      'call_time', to_char(call_time, 'HH24:MI'),
      'instagram', instagram,
      'followers', followers,
      'traffic', traffic,
      'created_at', created_at
    ) order by created_at desc)
    from public.platform_leads
  ), '[]'::jsonb);
end;
$$;

create or replace function public.admin_platform_lead_add(
  p_token text,
  p_kind text,
  p_name text,
  p_company text,
  p_niche text,
  p_phone text,
  p_call_on date,
  p_call_time text,
  p_instagram text,
  p_followers integer,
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
  v_time time;
begin
  perform public.admin_require(p_token);
  if p_kind not in ('business', 'influencer') then
    raise exception 'Tipo de lead inválido.';
  end if;
  if v_name = '' then
    raise exception 'Informe o nome.';
  end if;
  if p_traffic not in ('facebook', 'youtube', 'tiktok', 'google', 'organic', 'none') then
    raise exception 'Escolha a rede de tráfego.';
  end if;
  if p_followers is not null and p_followers < 0 then
    raise exception 'Número de seguidores inválido.';
  end if;
  if p_call_time is null or btrim(p_call_time) = '' then
    v_time := null;
  else
    v_time := btrim(p_call_time)::time;
  end if;
  insert into public.platform_leads (
    kind, name, company, niche, phone, call_on, call_time, instagram, followers, traffic
  ) values (
    p_kind,
    v_name,
    btrim(coalesce(p_company, '')),
    btrim(coalesce(p_niche, '')),
    btrim(coalesce(p_phone, '')),
    p_call_on,
    v_time,
    btrim(coalesce(p_instagram, '')),
    p_followers,
    p_traffic
  )
  returning id into v_id;
  return v_id;
end;
$$;

create or replace function public.admin_platform_lead_delete(p_token text, p_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  perform public.admin_require(p_token);
  delete from public.platform_leads where id = p_id;
end;
$$;

revoke all on function public.admin_platform_finance_add(text, text, text, numeric, date, text) from public;
revoke all on function public.admin_platform_leads(text) from public;
revoke all on function public.admin_platform_lead_add(text, text, text, text, text, text, date, text, text, integer, text) from public;
revoke all on function public.admin_platform_lead_delete(text, uuid) from public;
grant execute on function public.admin_platform_finance_add(text, text, text, numeric, date, text) to anon, authenticated;
grant execute on function public.admin_platform_leads(text) to anon, authenticated;
grant execute on function public.admin_platform_lead_add(text, text, text, text, text, text, date, text, text, integer, text) to anon, authenticated;
grant execute on function public.admin_platform_lead_delete(text, uuid) to anon, authenticated;

create extension if not exists pgcrypto with schema extensions;

create table if not exists public.platform_settings (
  id integer primary key default 1 check (id = 1),
  owner_name text not null default '',
  company_name text not null default '',
  support_phone text not null default '',
  support_email text not null default '',
  require_subscription boolean not null default false,
  global_trial_days integer not null default 0 check (global_trial_days >= 0),
  updated_at timestamptz not null default now()
);

insert into public.platform_settings (id)
values (1)
on conflict (id) do nothing;

create table if not exists public.platform_admins (
  id uuid primary key default gen_random_uuid(),
  email text not null unique,
  password_hash text not null,
  created_at timestamptz not null default now()
);

create table if not exists public.platform_admin_sessions (
  token text primary key,
  admin_id uuid not null references public.platform_admins (id) on delete cascade,
  expires_at timestamptz not null
);

create table if not exists public.platform_features (
  id text primary key,
  label text not null,
  sort_order integer not null default 0
);

create table if not exists public.platform_plans (
  id text primary key,
  name text not null,
  tagline text not null default '',
  price numeric(12, 2) not null default 0 check (price >= 0),
  highlighted boolean not null default false,
  sort_order integer not null default 0
);

create table if not exists public.platform_plan_features (
  plan_id text not null references public.platform_plans (id) on delete cascade,
  feature_id text not null references public.platform_features (id) on delete cascade,
  primary key (plan_id, feature_id)
);

create table if not exists public.subscription_payments (
  id uuid primary key default gen_random_uuid(),
  salon_id uuid not null references public.salons (id) on delete cascade,
  owner_id uuid not null references auth.users (id) on delete cascade,
  plan_id text not null,
  amount numeric(12, 2) not null,
  paid_at date not null,
  created_at timestamptz not null default now()
);

alter table public.salons
  add column if not exists account_active boolean not null default true,
  add column if not exists subscription_active boolean not null default true,
  add column if not exists trial_ends_at timestamptz,
  add column if not exists trial_plan text;

alter table public.platform_settings
  add column if not exists global_trial_plan text not null default 'professional';

alter table public.platform_settings
  add column if not exists logo_url text not null default '';

alter table public.platform_settings
  drop constraint if exists platform_settings_global_trial_plan_check;

alter table public.platform_settings
  add constraint platform_settings_global_trial_plan_check
  check (global_trial_plan in ('starter', 'professional', 'business'));

insert into public.platform_features (id, label, sort_order) values
  ('financeiro', 'Painel financeiro', 10),
  ('funcionarios_3', 'Até 5 funcionários', 20),
  ('funcionarios_ilimitados', 'Funcionárias ilimitadas', 30),
  ('clientes_50', 'Até 250 clientes', 40),
  ('clientes_ilimitados', 'Clientes ilimitados', 50),
  ('servicos', 'Cadastro de serviços', 60),
  ('galeria', 'Galeria', 70),
  ('produtos', 'Produtos e estoque', 80),
  ('whatsapp', 'Integração com WhatsApp', 90),
  ('usuarios', 'Múltiplos usuários na conta', 100),
  ('relatorios', 'Exportação de relatórios', 110),
  ('suporte_email', 'Suporte por e-mail', 120),
  ('suporte_prioritario', 'Suporte prioritário', 130)
on conflict (id) do update set label = excluded.label, sort_order = excluded.sort_order;

insert into public.platform_plans (id, name, tagline, price, highlighted, sort_order) values
  ('starter', 'Starter', 'Ideal para cabeleireiras que estão começando e querem organizar o salão.', 69.90, false, 1),
  ('professional', 'Profissional', 'Para salões em crescimento que precisam de mais controle e visibilidade.', 99.90, true, 2),
  ('business', 'Business', 'Solução completa para salões que querem escalar com máxima performance.', 149.90, false, 3)
on conflict (id) do update set
  name = excluded.name,
  tagline = excluded.tagline,
  price = excluded.price,
  highlighted = excluded.highlighted,
  sort_order = excluded.sort_order;

insert into public.platform_plan_features (plan_id, feature_id)
select plan_id, feature_id
from (
  values
    ('starter', 'financeiro'),
    ('starter', 'funcionarios_3'),
    ('starter', 'clientes_50'),
    ('starter', 'servicos'),
    ('starter', 'suporte_email'),
    ('professional', 'financeiro'),
    ('professional', 'funcionarios_ilimitados'),
    ('professional', 'clientes_ilimitados'),
    ('professional', 'servicos'),
    ('professional', 'galeria'),
    ('professional', 'produtos'),
    ('professional', 'suporte_email'),
    ('business', 'financeiro'),
    ('business', 'funcionarios_ilimitados'),
    ('business', 'clientes_ilimitados'),
    ('business', 'servicos'),
    ('business', 'galeria'),
    ('business', 'produtos'),
    ('business', 'whatsapp'),
    ('business', 'usuarios'),
    ('business', 'relatorios'),
    ('business', 'suporte_prioritario')
) as seed(plan_id, feature_id)
on conflict do nothing;

-- The administrator account is created in the database.
-- Its password is not stored in this repository.

alter table public.platform_settings enable row level security;
alter table public.platform_admins enable row level security;
alter table public.platform_admin_sessions enable row level security;
alter table public.platform_features enable row level security;
alter table public.platform_plans enable row level security;
alter table public.platform_plan_features enable row level security;
alter table public.subscription_payments enable row level security;

drop policy if exists "owner reads subscription payments" on public.subscription_payments;
create policy "owner reads subscription payments" on public.subscription_payments
  for select to authenticated
  using (owner_id = (select auth.uid()));

drop policy if exists "owner inserts subscription payments" on public.subscription_payments;
create policy "owner inserts subscription payments" on public.subscription_payments
  for insert to authenticated
  with check (owner_id = (select auth.uid()));

revoke all on public.platform_settings from public, anon, authenticated;
revoke all on public.platform_admins from public, anon, authenticated;
revoke all on public.platform_admin_sessions from public, anon, authenticated;
revoke all on public.platform_features from public, anon, authenticated;
revoke all on public.platform_plans from public, anon, authenticated;
revoke all on public.platform_plan_features from public, anon, authenticated;
revoke all on public.subscription_payments from public, anon;
grant select, insert on public.subscription_payments to authenticated;

create or replace function public.admin_require(p_token text)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_admin uuid;
begin
  select s.admin_id into v_admin
  from public.platform_admin_sessions s
  where s.token = p_token and s.expires_at > now();
  if v_admin is null then
    raise exception 'Sessão do painel expirada. Entre novamente.';
  end if;
  return v_admin;
end;
$$;

create or replace function public.admin_sign_in(p_email text, p_password text)
returns text
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_id uuid;
  v_hash text;
  v_token text;
begin
  select id, password_hash into v_id, v_hash
  from public.platform_admins
  where lower(email) = lower(trim(p_email));
  if v_id is null or v_hash is distinct from crypt(p_password, v_hash) then
    raise exception 'E-mail ou senha inválidos.';
  end if;
  v_token := encode(gen_random_bytes(32), 'hex');
  insert into public.platform_admin_sessions (token, admin_id, expires_at)
  values (v_token, v_id, now() + interval '12 hours');
  return v_token;
end;
$$;

create or replace function public.admin_sign_out(p_token text)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  delete from public.platform_admin_sessions where token = p_token;
end;
$$;

create or replace function public.admin_change_password(p_token text, p_password text)
returns void
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_admin uuid;
begin
  v_admin := public.admin_require(p_token);
  if length(trim(p_password)) < 6 then
    raise exception 'A senha precisa ter pelo menos 6 caracteres.';
  end if;
  update public.platform_admins
  set password_hash = crypt(p_password, gen_salt('bf'))
  where id = v_admin;
end;
$$;

create or replace function public.admin_change_email(p_token text, p_email text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_admin uuid;
  v_email text;
begin
  v_admin := public.admin_require(p_token);
  v_email := lower(trim(coalesce(p_email, '')));
  if v_email !~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$' then
    raise exception 'Informe um e-mail válido.';
  end if;
  if exists (
    select 1 from public.platform_admins
    where lower(email) = v_email and id <> v_admin
  ) then
    raise exception 'Esse e-mail já está em uso.';
  end if;
  update public.platform_admins set email = v_email where id = v_admin;
end;
$$;

create or replace function public.platform_catalog()
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(jsonb_agg(row_to_json(plan_row)::jsonb order by plan_row.sort_order), '[]'::jsonb)
  from (
    select
      p.id,
      p.name,
      p.tagline,
      p.price,
      p.highlighted,
      p.sort_order,
      coalesce((
        select jsonb_agg(jsonb_build_object('id', f.id, 'label', f.label) order by f.sort_order)
        from public.platform_plan_features pf
        join public.platform_features f on f.id = pf.feature_id
        where pf.plan_id = p.id
      ), '[]'::jsonb) as features
    from public.platform_plans p
  ) plan_row;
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

  select coalesce(jsonb_agg(row_to_json(item)::jsonb order by item.paid_at desc), '[]'::jsonb) into v_payments
  from (
    select pay.id, s.name as salon_name, coalesce(pl.name, pay.plan_id) as plan_name, pay.amount, pay.paid_at
    from public.subscription_payments pay
    join public.salons s on s.id = pay.salon_id
    left join public.platform_plans pl on pl.id = pay.plan_id
    where pay.paid_at between p_start and p_end
    order by pay.paid_at desc, pay.created_at desc
  ) item;

  return jsonb_build_object('totals', v_totals, 'total', v_total, 'payments', v_payments);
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

create or replace function public.admin_update_company(
  p_token text,
  p_salon_id uuid,
  p_account_active boolean,
  p_subscription_active boolean,
  p_plan text,
  p_trial_days integer,
  p_trial_plan text,
  p_record_payment boolean
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_salon public.salons%rowtype;
  v_price numeric;
  v_owner uuid;
begin
  perform public.admin_require(p_token);
  select * into v_salon from public.salons where id = p_salon_id;
  if v_salon.id is null then
    raise exception 'Empresa não encontrada.';
  end if;
  if p_plan not in ('starter', 'professional', 'business') then
    raise exception 'Plano inválido.';
  end if;

  update public.salons
  set
    account_active = p_account_active,
    subscription_active = p_subscription_active,
    subscription_plan = p_plan,
    trial_ends_at = case
      when p_trial_days is null then trial_ends_at
      when p_trial_days <= 0 then null
      else now() + make_interval(days => p_trial_days)
    end,
    trial_plan = case
      when p_trial_days is null then trial_plan
      when p_trial_days <= 0 then null
      else nullif(p_trial_plan, '')
    end,
    updated_at = now()
  where id = p_salon_id
  returning owner_id into v_owner;

  if p_record_payment and p_subscription_active then
    select price into v_price from public.platform_plans where id = p_plan;
    insert into public.subscription_payments (salon_id, owner_id, plan_id, amount, paid_at)
    values (p_salon_id, v_owner, p_plan, coalesce(v_price, 0), (timezone('America/Sao_Paulo', now()))::date);
  end if;
end;
$$;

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

create or replace function public.admin_set_require_subscription(p_token text, p_enabled boolean)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  perform public.admin_require(p_token);
  update public.platform_settings
  set require_subscription = p_enabled, updated_at = now()
  where id = 1;
end;
$$;

create or replace function public.admin_settings(p_token text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_admin uuid;
  v_email text;
  v_settings public.platform_settings%rowtype;
begin
  v_admin := public.admin_require(p_token);
  select email into v_email from public.platform_admins where id = v_admin;
  select * into v_settings from public.platform_settings where id = 1;
  return jsonb_build_object(
    'email', v_email,
    'owner_name', coalesce(v_settings.owner_name, ''),
    'company_name', coalesce(v_settings.company_name, ''),
    'support_phone', coalesce(v_settings.support_phone, ''),
    'support_email', coalesce(v_settings.support_email, ''),
    'logo_url', coalesce(v_settings.logo_url, ''),
    'require_subscription', coalesce(v_settings.require_subscription, false)
  );
end;
$$;

create or replace function public.admin_save_settings(
  p_token text,
  p_owner_name text,
  p_company_name text,
  p_phone text,
  p_email text
)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  perform public.admin_require(p_token);
  update public.platform_settings
  set
    owner_name = trim(coalesce(p_owner_name, '')),
    company_name = trim(coalesce(p_company_name, '')),
    support_phone = trim(coalesce(p_phone, '')),
    support_email = trim(coalesce(p_email, '')),
    updated_at = now()
  where id = 1;
end;
$$;

create or replace function public.admin_set_logo(p_token text, p_logo text)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  perform public.admin_require(p_token);
  if p_logo is null then
    p_logo := '';
  end if;
  if length(p_logo) > 700000 then
    raise exception 'A foto ficou grande demais. Escolha outra.';
  end if;
  if p_logo <> '' and p_logo not like 'data:image/%' then
    raise exception 'Foto inválida.';
  end if;
  update public.platform_settings
  set logo_url = p_logo, updated_at = now()
  where id = 1;
end;
$$;

create or replace function public.admin_plans(p_token text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_features jsonb;
begin
  perform public.admin_require(p_token);
  select coalesce(jsonb_agg(jsonb_build_object('id', id, 'label', label) order by sort_order), '[]'::jsonb)
  into v_features
  from public.platform_features;
  return jsonb_build_object('features', v_features, 'plans', public.platform_catalog());
end;
$$;

create or replace function public.admin_save_plan(
  p_token text,
  p_plan_id text,
  p_name text,
  p_tagline text,
  p_price numeric
)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  perform public.admin_require(p_token);
  if p_price is null or p_price < 0 then
    raise exception 'Informe um valor a partir de zero.';
  end if;
  update public.platform_plans
  set name = trim(p_name), tagline = trim(coalesce(p_tagline, '')), price = p_price
  where id = p_plan_id;
  if not found then
    raise exception 'Plano não encontrado.';
  end if;
end;
$$;

create or replace function public.admin_set_plan_feature(
  p_token text,
  p_plan_id text,
  p_feature_id text,
  p_enabled boolean
)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  perform public.admin_require(p_token);
  if p_enabled then
    insert into public.platform_plan_features (plan_id, feature_id)
    values (p_plan_id, p_feature_id)
    on conflict do nothing;
  else
    delete from public.platform_plan_features
    where plan_id = p_plan_id and feature_id = p_feature_id;
  end if;
end;
$$;

create or replace function public.admin_add_feature(p_token text, p_label text)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_label text;
  v_id text;
  v_sort integer;
begin
  perform public.admin_require(p_token);
  v_label := trim(coalesce(p_label, ''));
  if v_label = '' then
    raise exception 'Informe o nome da função.';
  end if;
  if length(v_label) > 80 then
    raise exception 'Use um nome de até 80 caracteres.';
  end if;
  if exists (select 1 from public.platform_features where lower(label) = lower(v_label)) then
    raise exception 'Essa função já existe.';
  end if;
  v_id := lower(translate(
    v_label,
    'áàâãäéèêëíìîïóòôõöúùûüçñÁÀÂÃÄÉÈÊËÍÌÎÏÓÒÔÕÖÚÙÛÜÇÑ',
    'aaaaaeeeeiiiiooooouuuucnAAAAAEEEEIIIIOOOOOUUUUCN'
  ));
  v_id := trim(both '_' from regexp_replace(v_id, '[^a-z0-9]+', '_', 'g'));
  if v_id = '' then
    v_id := 'funcao';
  end if;
  v_id := left(v_id, 40);
  if exists (select 1 from public.platform_features where id = v_id) then
    v_id := left(v_id, 32) || '_' || substr(replace(gen_random_uuid()::text, '-', ''), 1, 6);
  end if;
  select coalesce(max(sort_order), 0) + 10 into v_sort from public.platform_features;
  insert into public.platform_features (id, label, sort_order)
  values (v_id, v_label, v_sort);
  return v_id;
end;
$$;

create or replace function public.admin_remove_feature(p_token text, p_feature_id text)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  perform public.admin_require(p_token);
  delete from public.platform_features where id = p_feature_id;
  if not found then
    raise exception 'Função não encontrada.';
  end if;
end;
$$;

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

revoke all on function public.admin_require(text) from public, anon, authenticated;
revoke all on function public.admin_sign_in(text, text) from public;
revoke all on function public.admin_sign_out(text) from public;
revoke all on function public.admin_change_password(text, text) from public;
revoke all on function public.admin_change_email(text, text) from public;
revoke all on function public.platform_catalog() from public;
revoke all on function public.current_salon_gate() from public;
revoke all on function public.admin_dashboard(text, date, date) from public;
revoke all on function public.admin_companies(text) from public;
revoke all on function public.admin_update_company(text, uuid, boolean, boolean, text, integer, text, boolean) from public;
revoke all on function public.admin_set_global_trial(text, integer, text) from public;
revoke all on function public.admin_set_require_subscription(text, boolean) from public;
revoke all on function public.admin_settings(text) from public;
revoke all on function public.admin_save_settings(text, text, text, text, text) from public;
revoke all on function public.admin_set_logo(text, text) from public;
revoke all on function public.admin_plans(text) from public;
revoke all on function public.admin_save_plan(text, text, text, text, numeric) from public;
revoke all on function public.admin_set_plan_feature(text, text, text, boolean) from public;
revoke all on function public.admin_add_feature(text, text) from public;
revoke all on function public.admin_remove_feature(text, text) from public;
revoke all on function public.admin_new_payments(text, timestamptz) from public;

grant execute on function public.admin_sign_in(text, text) to anon, authenticated;
grant execute on function public.admin_sign_out(text) to anon, authenticated;
grant execute on function public.admin_change_password(text, text) to anon, authenticated;
grant execute on function public.admin_change_email(text, text) to anon, authenticated;
grant execute on function public.platform_catalog() to authenticated;
grant execute on function public.current_salon_gate() to authenticated;
grant execute on function public.admin_dashboard(text, date, date) to anon, authenticated;
grant execute on function public.admin_companies(text) to anon, authenticated;
grant execute on function public.admin_update_company(text, uuid, boolean, boolean, text, integer, text, boolean) to anon, authenticated;
grant execute on function public.admin_set_global_trial(text, integer, text) to anon, authenticated;
grant execute on function public.admin_set_require_subscription(text, boolean) to anon, authenticated;
grant execute on function public.admin_settings(text) to anon, authenticated;
grant execute on function public.admin_save_settings(text, text, text, text, text) to anon, authenticated;
grant execute on function public.admin_set_logo(text, text) to anon, authenticated;
grant execute on function public.admin_plans(text) to anon, authenticated;
grant execute on function public.admin_save_plan(text, text, text, text, numeric) to anon, authenticated;
grant execute on function public.admin_set_plan_feature(text, text, text, boolean) to anon, authenticated;
grant execute on function public.admin_add_feature(text, text) to anon, authenticated;
grant execute on function public.admin_remove_feature(text, text) to anon, authenticated;
grant execute on function public.admin_new_payments(text, timestamptz) to anon, authenticated;

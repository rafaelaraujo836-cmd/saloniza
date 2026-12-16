-- Segurança de lançamento. Não altera preços.
-- O salão que já tem pagamento registrado continua liberado.
-- Não apaga dados.

alter table public.subscription_payments
  add column if not exists reversed_at timestamptz,
  add column if not exists reverse_reason text;

alter table public.platform_admin_sessions
  add column if not exists token_hash text;

create index if not exists platform_admin_sessions_token_hash_idx
  on public.platform_admin_sessions (token_hash)
  where token_hash is not null;

create table if not exists public.booking_attempt_log (
  id bigint generated always as identity primary key,
  slug text not null,
  action text not null,
  attempted_at timestamptz not null default now()
);

create index if not exists booking_attempt_log_slug_idx
  on public.booking_attempt_log (slug, attempted_at desc);

alter table public.booking_attempt_log enable row level security;
revoke all on table public.booking_attempt_log from public, anon, authenticated;

create table if not exists public.owner_trial_anchors (
  owner_id uuid primary key,
  started_at timestamptz not null
);

alter table public.owner_trial_anchors enable row level security;
revoke all on table public.owner_trial_anchors from public, anon, authenticated;

insert into public.owner_trial_anchors (owner_id, started_at)
select owner_id, min(created_at)
from public.salons
where owner_id is not null
group by owner_id
on conflict (owner_id) do nothing;

create or replace function public.capture_owner_trial()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.owner_trial_anchors (owner_id, started_at)
  values (new.owner_id, coalesce(new.created_at, now()))
  on conflict (owner_id) do nothing;
  return new;
end;
$$;

drop trigger if exists salons_capture_owner_trial on public.salons;
create trigger salons_capture_owner_trial
  after insert on public.salons
  for each row execute function public.capture_owner_trial();

revoke all on function public.capture_owner_trial() from public, anon, authenticated;

create or replace function public.protect_owner_trial()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if tg_op = 'UPDATE' then
    new.started_at := old.started_at;
    return new;
  end if;
  if current_user in ('authenticated', 'anon') then
    raise exception 'O período gratuito não pode ser alterado.';
  end if;
  return old;
end;
$$;

drop trigger if exists owner_trial_anchors_protect on public.owner_trial_anchors;
create trigger owner_trial_anchors_protect
  before update or delete on public.owner_trial_anchors
  for each row execute function public.protect_owner_trial();

revoke all on function public.protect_owner_trial() from public, anon, authenticated;

create or replace function public.salon_entitlement(p_owner uuid)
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
  v_paid boolean := false;
  v_trial_end timestamptz;
  v_trial_start timestamptz;
  v_features jsonb;
begin
  select * into v_settings from public.platform_settings where id = 1;
  select * into v_salon from public.salons where owner_id = p_owner limit 1;
  if v_salon.id is null then
    return jsonb_build_object('plan', 'starter', 'entitled', false, 'feature_ids', '[]'::jsonb, 'trial_ends_at', null);
  end if;

  v_paid := coalesce(v_salon.subscription_active, false)
    and (
      nullif(v_salon.asaas_subscription_id, '') is not null
      or exists (
        select 1 from public.subscription_payments p
        where p.salon_id = v_salon.id and p.reversed_at is null
      )
    );

  v_plan := 'starter';
  v_trial_end := null;
  select a.started_at into v_trial_start
  from public.owner_trial_anchors a
  where a.owner_id = v_salon.owner_id;
  v_trial_start := coalesce(v_trial_start, v_salon.created_at);

  if v_salon.subscription_cancelled_at is not null
    and coalesce(v_salon.subscription_active, true) = false
    and v_salon.asaas_subscription_id is null
    and v_salon.asaas_pending_subscription_id is null then
    v_entitled := false;
  elsif v_paid then
    v_plan := coalesce(v_salon.subscription_plan, 'starter');
    v_entitled := true;
  elsif v_salon.trial_ends_at is not null and v_salon.trial_ends_at > now() then
    v_plan := coalesce(nullif(v_salon.trial_plan, ''), nullif(v_settings.global_trial_plan, ''), 'business');
    v_entitled := true;
    v_trial_end := v_salon.trial_ends_at;
  elsif coalesce(v_settings.global_trial_days, 0) > 0
    and v_trial_start + make_interval(days => v_settings.global_trial_days) > now()
    and not exists (select 1 from public.subscription_payments p where p.salon_id = v_salon.id) then
    v_plan := coalesce(nullif(v_settings.global_trial_plan, ''), 'business');
    v_entitled := true;
    v_trial_end := v_trial_start + make_interval(days => v_settings.global_trial_days);
  elsif not coalesce(v_settings.require_subscription, false) then
    v_plan := 'starter';
    v_entitled := true;
  end if;

  if v_plan not in ('starter', 'professional', 'business') then
    v_plan := 'starter';
  end if;

  select coalesce(jsonb_agg(pf.feature_id), '[]'::jsonb) into v_features
  from public.platform_plan_features pf
  where pf.plan_id = v_plan;

  return jsonb_build_object(
    'plan', v_plan,
    'entitled', v_entitled,
    'feature_ids', coalesce(v_features, '[]'::jsonb),
    'trial_ends_at', v_trial_end
  );
end;
$$;

revoke all on function public.salon_entitlement(uuid) from public, anon, authenticated;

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
  v_gate jsonb;
  v_blocked text;
  v_support jsonb;
begin
  select * into v_settings from public.platform_settings where id = 1;
  select * into v_salon from public.salons where owner_id = auth.uid() limit 1;
  if v_salon.id is null then
    return jsonb_build_object('blocked', null, 'feature_ids', '[]'::jsonb, 'catalog', public.platform_catalog(), 'support', '{}'::jsonb);
  end if;

  v_gate := public.salon_entitlement(v_salon.owner_id);
  if coalesce(v_salon.account_active, true) = false then
    v_blocked := 'inactive';
  elsif coalesce(v_settings.require_subscription, false) and coalesce((v_gate->>'entitled')::boolean, false) = false then
    v_blocked := 'subscription';
  else
    v_blocked := null;
  end if;

  v_support := jsonb_build_object(
    'owner_name', coalesce(v_settings.owner_name, ''),
    'company_name', coalesce(v_settings.company_name, ''),
    'phone', coalesce(v_settings.support_phone, ''),
    'email', coalesce(v_settings.support_email, '')
  );

  return jsonb_build_object(
    'blocked', v_blocked,
    'plan', v_gate->>'plan',
    'feature_ids', v_gate->'feature_ids',
    'catalog', public.platform_catalog(),
    'support', v_support,
    'require_subscription', coalesce(v_settings.require_subscription, false),
    'trial_ends_at', v_gate->'trial_ends_at'
  );
end;
$$;

revoke all on function public.current_salon_gate() from public, anon;
grant execute on function public.current_salon_gate() to authenticated;

create or replace function public.protect_salon_billing()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if current_user in ('authenticated', 'anon') then
    if new.owner_id is distinct from old.owner_id
      or new.created_at is distinct from old.created_at
      or new.subscription_plan is distinct from old.subscription_plan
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

create or replace function public.enforce_salon_plan_fields()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_features jsonb;
begin
  if auth.uid() is null then
    return new;
  end if;
  if new.whatsapp_notify_enabled is distinct from old.whatsapp_notify_enabled
    or new.whatsapp_access_token is distinct from old.whatsapp_access_token
    or new.whatsapp_phone_number_id is distinct from old.whatsapp_phone_number_id
  then
    v_features := public.salon_entitlement(new.owner_id)->'feature_ids';
    if not coalesce(v_features, '[]'::jsonb) ? 'whatsapp' then
      raise exception 'A integração de WhatsApp não está no plano.';
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists salons_enforce_plan_fields on public.salons;
create trigger salons_enforce_plan_fields
  before update on public.salons
  for each row
  execute function public.enforce_salon_plan_fields();

revoke all on function public.enforce_salon_plan_fields() from public, anon, authenticated;

create or replace function public.enforce_plan_capacity()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_features jsonb;
  v_count integer;
begin
  if auth.uid() is not null and new.owner_id is distinct from auth.uid() then
    raise exception 'Sem permissão.';
  end if;
  v_features := public.salon_entitlement(new.owner_id)->'feature_ids';

  if tg_table_name = 'clients' and not coalesce(v_features, '[]'::jsonb) ? 'clientes_ilimitados' then
    select count(*) into v_count from public.clients where owner_id = new.owner_id;
    if v_count >= 250 then
      raise exception 'O plano permite até 250 clientes.';
    end if;
  elsif tg_table_name = 'employees' and not coalesce(v_features, '[]'::jsonb) ? 'funcionarios_ilimitados' then
    select count(*) into v_count from public.employees where owner_id = new.owner_id;
    if v_count >= 5 then
      raise exception 'O plano permite até 5 funcionários.';
    end if;
  elsif tg_table_name = 'products' and not coalesce(v_features, '[]'::jsonb) ? 'produtos' then
    raise exception 'Produtos e estoque não estão no plano.';
  elsif tg_table_name = 'before_after_cases' and not coalesce(v_features, '[]'::jsonb) ? 'galeria' then
    raise exception 'A galeria não está no plano.';
  end if;
  return new;
end;
$$;

revoke all on function public.enforce_plan_capacity() from public, anon, authenticated;

drop trigger if exists clients_plan_capacity on public.clients;
create trigger clients_plan_capacity
  before insert on public.clients
  for each row execute function public.enforce_plan_capacity();

drop trigger if exists employees_plan_capacity on public.employees;
create trigger employees_plan_capacity
  before insert on public.employees
  for each row execute function public.enforce_plan_capacity();

drop trigger if exists products_plan_capacity on public.products;
create trigger products_plan_capacity
  before insert on public.products
  for each row execute function public.enforce_plan_capacity();

drop trigger if exists gallery_plan_capacity on public.before_after_cases;
create trigger gallery_plan_capacity
  before insert on public.before_after_cases
  for each row execute function public.enforce_plan_capacity();

create or replace function public.asaas_save_pending(
  p_token text,
  p_salon_id uuid,
  p_customer_id text,
  p_subscription_id text,
  p_plan text
)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  perform public.asaas_require(p_token);
  if p_plan not in ('starter', 'professional', 'business') then
    raise exception 'Plano inválido.';
  end if;
  if auth.uid() is not null and not exists (
    select 1 from public.salons where id = p_salon_id and owner_id = auth.uid()
  ) then
    raise exception 'Salão não encontrado.';
  end if;
  update public.salons
  set
    asaas_customer_id = nullif(p_customer_id, ''),
    asaas_pending_subscription_id = nullif(p_subscription_id, ''),
    asaas_pending_plan = p_plan,
    updated_at = now()
  where id = p_salon_id;
  if not found then
    raise exception 'Salão não encontrado.';
  end if;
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
  v_price numeric;
  v_ref text := lower(trim(coalesce(p_external_reference, '')));
  v_customer text := coalesce(p_customer_id, '');
  v_subscription text := coalesce(p_subscription_id, '');
  v_matches integer;
begin
  perform public.asaas_require(p_token);
  if p_kind not in ('paid', 'overdue', 'reversed', 'cancelled') then
    raise exception 'Aviso inválido.';
  end if;

  if v_ref ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}:(starter|professional|business)$' then
    v_salon := split_part(v_ref, ':', 1)::uuid;
    v_plan := split_part(v_ref, ':', 2);
  elsif v_subscription <> '' then
    select s.id, coalesce(s.asaas_pending_plan, s.subscription_plan)
      into v_salon, v_plan
    from public.salons s
    where s.asaas_subscription_id = v_subscription or s.asaas_pending_subscription_id = v_subscription
    limit 1;
  elsif v_customer <> '' then
    select count(*) into v_matches from public.salons s where s.asaas_customer_id = v_customer;
    if v_matches = 1 then
      select s.id, coalesce(s.asaas_pending_plan, s.subscription_plan)
        into v_salon, v_plan
      from public.salons s
      where s.asaas_customer_id = v_customer;
    end if;
  end if;

  if v_salon is null
    or v_plan not in ('starter', 'professional', 'business')
    or not exists (select 1 from public.salons where id = v_salon) then
    raise exception 'Salão não encontrado.';
  end if;

  if p_kind = 'cancelled' then
    update public.salons
    set subscription_active = false, subscription_cancelled_at = now(), updated_at = now()
    where id = v_salon and asaas_subscription_id = v_subscription;
    return 'cancelled';
  end if;

  if p_kind = 'overdue' then
    update public.salons
    set subscription_active = false, updated_at = now()
    where id = v_salon
      and asaas_subscription_id = v_subscription
      and (asaas_pending_subscription_id is null or asaas_pending_subscription_id is distinct from v_subscription);
    return 'overdue';
  end if;

  if p_kind = 'reversed' then
    update public.subscription_payments
    set reversed_at = now(), reverse_reason = 'reversed'
    where asaas_payment_id = p_payment_id and reversed_at is null;
    if found then
      update public.salons
      set subscription_active = false, updated_at = now()
      where id = v_salon
        and not exists (
          select 1 from public.subscription_payments p
          where p.salon_id = v_salon and p.reversed_at is null
        );
    end if;
    return 'reversed';
  end if;

  if coalesce(p_payment_id, '') = '' then
    raise exception 'Cobrança inválida.';
  end if;
  if exists (select 1 from public.subscription_payments where asaas_payment_id = p_payment_id) then
    return 'skip';
  end if;
  if p_paid_on is not null and p_paid_on < (timezone('America/Sao_Paulo', now()))::date - 45 then
    return 'skip';
  end if;

  select price into v_price from public.platform_plans where id = v_plan;
  if v_price is null or round(coalesce(p_amount, 0), 2) + 0.009 < v_price then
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

  perform public.referral_on_paid(v_salon, p_payment_id);

  if v_old is not null and v_old <> v_subscription then
    return v_old;
  end if;
  return 'applied';
end;
$$;

create or replace function public.booking_phones_match(p_stored text, p_input text)
returns boolean
language sql
immutable
as $$
  select length(p_input) >= 10
    and length(p_stored) >= 10
    and (
      p_stored = p_input
      or p_stored = '55' || p_input
      or p_input = '55' || p_stored
    );
$$;

revoke all on function public.booking_phones_match(text, text) from public, anon, authenticated;

create or replace function public.booking_attempt_allowed(p_slug text, p_action text)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_count integer;
begin
  delete from public.booking_attempt_log
  where slug = p_slug and attempted_at < now() - interval '1 day';

  select count(*) into v_count
  from public.booking_attempt_log
  where slug = p_slug and action = p_action and attempted_at > now() - interval '10 minutes';

  insert into public.booking_attempt_log (slug, action) values (p_slug, p_action);
  return v_count < 40;
end;
$$;

revoke all on function public.booking_attempt_allowed(text, text) from public, anon, authenticated;

create or replace function public.public_my_bookings(p_slug text, p_phone text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
begin
  return '[]'::jsonb;
end;
$$;

create or replace function public.public_my_bookings(p_slug text, p_phone text, p_code text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_owner uuid;
  v_phone text;
  v_code text := lower(trim(coalesce(p_code, '')));
begin
  v_phone := regexp_replace(coalesce(p_phone, ''), '\D', '', 'g');
  if length(v_phone) < 10
    or v_code !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
    or not public.booking_attempt_allowed(p_slug, 'lookup') then
    return '[]'::jsonb;
  end if;

  select owner_id into v_owner from public.salons where booking_slug = p_slug limit 1;
  if v_owner is null then
    return '[]'::jsonb;
  end if;

  return coalesce((
    select jsonb_agg(item order by item->>'scheduled_at', item->>'starts_at')
    from (
      select jsonb_build_object(
        'id', a.id,
        'service', a.service_name,
        'scheduled_at', a.scheduled_at,
        'starts_at', to_char(a.starts_at, 'HH24:MI'),
        'employee', e.name
      ) as item
      from public.service_appointments a
      join public.clients c on c.id = a.client_id and c.owner_id = v_owner
      left join public.employees e on e.id = a.employee_id and e.owner_id = v_owner
      where a.owner_id = v_owner
        and lower(coalesce(a.public_token, '')) = v_code
        and public.booking_phones_match(regexp_replace(coalesce(c.phone, ''), '\D', '', 'g'), v_phone)
        and a.scheduled_at >= (timezone('America/Sao_Paulo', now()))::date
      order by a.scheduled_at, a.starts_at
    ) rows
  ), '[]'::jsonb);
end;
$$;

create or replace function public.public_cancel_booking(p_slug text, p_phone text, p_id uuid)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
begin
  return false;
end;
$$;

create or replace function public.public_cancel_booking(p_slug text, p_phone text, p_id uuid, p_code text)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_owner uuid;
  v_phone text;
  v_code text := lower(trim(coalesce(p_code, '')));
  v_deleted uuid;
begin
  v_phone := regexp_replace(coalesce(p_phone, ''), '\D', '', 'g');
  if length(v_phone) < 10
    or p_id is null
    or v_code !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
    or not public.booking_attempt_allowed(p_slug, 'cancel') then
    return false;
  end if;

  select owner_id into v_owner from public.salons where booking_slug = p_slug limit 1;
  if v_owner is null then
    return false;
  end if;

  delete from public.service_appointments a
  using public.clients c
  where a.id = p_id
    and a.owner_id = v_owner
    and c.id = a.client_id
    and c.owner_id = v_owner
    and lower(coalesce(a.public_token, '')) = v_code
    and public.booking_phones_match(regexp_replace(coalesce(c.phone, ''), '\D', '', 'g'), v_phone)
    and a.scheduled_at >= (timezone('America/Sao_Paulo', now()))::date
  returning a.id into v_deleted;

  return v_deleted is not null;
end;
$$;

revoke all on function public.public_my_bookings(text, text) from public;
revoke all on function public.public_my_bookings(text, text, text) from public;
revoke all on function public.public_cancel_booking(text, text, uuid) from public;
revoke all on function public.public_cancel_booking(text, text, uuid, text) from public;
grant execute on function public.public_my_bookings(text, text) to anon, authenticated;
grant execute on function public.public_my_bookings(text, text, text) to anon, authenticated;
grant execute on function public.public_cancel_booking(text, text, uuid) to anon, authenticated;
grant execute on function public.public_cancel_booking(text, text, uuid, text) to anon, authenticated;

revoke execute on function public.dispatch_whatsapp_due() from authenticated;

create or replace function public.admin_require(p_token text)
returns uuid
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_admin uuid;
  v_hash text;
begin
  if coalesce(p_token, '') = '' then
    raise exception 'Sessão do painel expirada. Entre novamente.';
  end if;
  v_hash := encode(digest(convert_to(p_token, 'UTF8'), 'sha256'), 'hex');
  select s.admin_id into v_admin
  from public.platform_admin_sessions s
  where s.expires_at > now()
    and (
      (s.token_hash is not null and s.token_hash = v_hash)
      or (s.token_hash is null and s.token = p_token)
    );
  if v_admin is null then
    raise exception 'Sessão do painel expirada. Entre novamente.';
  end if;
  return v_admin;
end;
$$;

create or replace function public.admin_sign_in(p_email text, p_password text, p_remember boolean default false)
returns text
language plpgsql
security definer
set search_path = public, extensions, private
as $$
declare
  v_email text := lower(trim(coalesce(p_email, '')));
  v_ip text := private.request_ip();
  v_id uuid;
  v_hash text;
  v_token text;
begin
  perform private.auth_reject_if_locked('admin-login-email:' || v_email);
  if v_ip is not null then
    perform private.auth_reject_if_locked('admin-login-ip:' || v_ip);
  end if;

  select id, password_hash into v_id, v_hash
  from public.platform_admins
  where lower(email) = v_email;

  if v_id is null or v_hash is distinct from crypt(p_password, v_hash) then
    perform private.auth_register_failure('admin-login-email:' || v_email, 5, interval '15 minutes');
    if v_ip is not null then
      perform private.auth_register_failure('admin-login-ip:' || v_ip, 20, interval '15 minutes');
    end if;
    if exists (
      select 1 from private.auth_throttle
      where bucket in ('admin-login-email:' || v_email, 'admin-login-ip:' || coalesce(v_ip, ''))
        and locked_until is not null
        and locked_until > now()
    ) then
      return 'rate-limited';
    end if;
    return 'invalid';
  end if;

  delete from private.auth_throttle where bucket = 'admin-login-email:' || v_email;
  v_token := encode(gen_random_bytes(32), 'hex');
  insert into public.platform_admin_sessions (token, token_hash, admin_id, expires_at)
  values (
    encode(gen_random_bytes(16), 'hex'),
    encode(digest(convert_to(v_token, 'UTF8'), 'sha256'), 'hex'),
    v_id,
    now() + case when p_remember then interval '30 days' else interval '12 hours' end
  );
  return v_token;
end;
$$;

drop policy if exists "salon media public read" on storage.objects;
create policy "salon media public read" on storage.objects
  for select to public
  using (
    bucket_id = 'salon-media'
    and coalesce((storage.foldername(name))[2], '') not in ('clients', 'before-after')
  );

drop policy if exists "salon media private read" on storage.objects;
create policy "salon media private read" on storage.objects
  for select to authenticated
  using (
    bucket_id = 'salon-media'
    and (storage.foldername(name))[2] in ('clients', 'before-after')
    and (
      (storage.foldername(name))[1] = (select auth.uid()::text)
      or (storage.foldername(name))[1] = (
        select e.owner_id::text from public.employees e where e.auth_user_id = (select auth.uid()) limit 1
      )
    )
  );

-- O código do horário nasce no banco. A página só mostra o que já foi gerado.
create or replace function public.assign_booking_token()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if new.public_token is null or btrim(new.public_token) = '' then
    new.public_token := gen_random_uuid()::text;
  end if;
  return new;
end;
$$;

drop trigger if exists service_appointments_assign_token on public.service_appointments;
create trigger service_appointments_assign_token
  before insert on public.service_appointments
  for each row execute function public.assign_booking_token();

update public.service_appointments
set public_token = gen_random_uuid()::text
where public_token is null or btrim(public_token) = '';

revoke all on function public.assign_booking_token() from public, anon, authenticated;

-- A tabela comercial: Profissional não tem o limite de 250 junto com ilimitado.
delete from public.platform_plan_features
where plan_id = 'professional'
  and feature_id in ('clientes_50', 'funcionarios_3');

delete from public.platform_plan_features
where plan_id = 'starter'
  and feature_id in ('clientes_ilimitados', 'funcionarios_ilimitados', 'produtos', 'galeria', 'whatsapp', 'relatorios', 'usuarios');

delete from public.platform_plan_features
where plan_id = 'professional'
  and feature_id in ('whatsapp', 'relatorios', 'usuarios');

-- Pagamento de assinatura só entra pela função do Asaas.
drop policy if exists "owner inserts subscription payments" on public.subscription_payments;
revoke insert, update, delete, truncate, references, trigger on table public.subscription_payments from anon, authenticated;

-- TRUNCATE ignora RLS e apagaria os dados de todos os salões.
do $$
declare
  v_table text;
begin
  for v_table in
    select c.relname
    from pg_class c
    join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relkind = 'r'
  loop
    execute format('revoke truncate, references, trigger on table public.%I from anon, authenticated', v_table);
    execute format('revoke all on table public.%I from anon', v_table);
  end loop;
end $$;

create or replace function public.skip_whatsapp_outside_plan()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if not coalesce(public.salon_entitlement(new.owner_id)->'feature_ids', '[]'::jsonb) ? 'whatsapp' then
    return null;
  end if;
  return new;
end;
$$;

drop trigger if exists whatsapp_messages_plan_gate on public.whatsapp_messages;
create trigger whatsapp_messages_plan_gate
  before insert on public.whatsapp_messages
  for each row execute function public.skip_whatsapp_outside_plan();

revoke all on function public.skip_whatsapp_outside_plan() from public, anon, authenticated;

create or replace function public.staff_portal_board()
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_employee public.employees%rowtype;
  v_salon text;
  v_message text;
begin
  if auth.uid() is null then
    return null;
  end if;

  select * into v_employee
  from public.employees
  where auth_user_id = (select auth.uid())
  limit 1;

  if not found then
    return null;
  end if;

  select s.name, s.whatsapp_booking_message
  into v_salon, v_message
  from public.salons s
  where s.owner_id = v_employee.owner_id
  limit 1;

  return jsonb_build_object(
    'name', v_employee.name,
    'salon', coalesce(v_salon, ''),
    'message', v_message,
    'role', coalesce(v_employee.role, 'employee'),
    'character_id', coalesce(v_employee.character_id, '01'),
    'appointments', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', a.id,
        'service', a.service_name,
        'date', a.scheduled_at,
        'time', to_char(a.starts_at, 'HH24:MI'),
        'duration', a.duration_minutes,
        'client', c.name,
        'phone', c.phone,
        'price', sv.price,
        'upcoming', a.scheduled_at >= (timezone('America/Sao_Paulo', now()))::date
      ) order by a.scheduled_at, a.starts_at)
      from public.service_appointments a
      join public.clients c on c.id = a.client_id and c.owner_id = v_employee.owner_id
      left join public.services sv on sv.id = a.service_id and sv.owner_id = v_employee.owner_id
      where a.employee_id = v_employee.id
        and a.owner_id = v_employee.owner_id
        and a.scheduled_at >= (timezone('America/Sao_Paulo', now()))::date - 14
    ), '[]'::jsonb),
    'commissions', case
      when coalesce(v_employee.role, 'employee') = 'apprentice' then '[]'::jsonb
      else coalesce((
        select jsonb_agg(jsonb_build_object(
          'id', m.id,
          'service', m.service_name,
          'date', m.earned_at,
          'amount', m.amount
        ) order by m.earned_at desc)
        from public.employee_commissions m
        where m.employee_id = v_employee.id
          and m.owner_id = v_employee.owner_id
          and m.earned_at >= (timezone('America/Sao_Paulo', now()))::date - 365
      ), '[]'::jsonb)
    end
  );
end;
$$;

revoke all on function public.staff_portal_board() from public, anon;
grant execute on function public.staff_portal_board() to authenticated;

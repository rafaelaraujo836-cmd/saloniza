create table if not exists private.auth_throttle (
  bucket text primary key,
  failures integer not null default 0,
  window_started timestamptz not null default now(),
  locked_until timestamptz
);

revoke all on table private.auth_throttle from public, anon, authenticated;

create or replace function private.request_ip()
returns text
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  headers text;
  ip text;
begin
  headers := current_setting('request.headers', true);
  if coalesce(headers, '') = '' then
    return null;
  end if;
  ip := btrim(split_part(coalesce(
    (headers::json)->>'x-forwarded-for',
    (headers::json)->>'x-real-ip',
    ''
  ), ',', 1));
  if ip = '' then
    return null;
  end if;
  return ip;
exception when others then
  return null;
end;
$$;

create or replace function private.auth_reject_if_locked(p_bucket text)
returns void
language plpgsql
security definer
set search_path = private
as $$
declare
  v_until timestamptz;
begin
  select locked_until into v_until from auth_throttle where bucket = p_bucket;
  if v_until is not null and v_until > now() then
    raise exception 'Muitas tentativas. Espere alguns minutos e tente de novo.';
  end if;
  if v_until is not null then
    update auth_throttle
    set failures = 0, window_started = now(), locked_until = null
    where bucket = p_bucket;
  end if;
end;
$$;

create or replace function private.auth_register_failure(p_bucket text, p_limit integer, p_window interval)
returns void
language plpgsql
security definer
set search_path = private
as $$
begin
  delete from auth_throttle
  where (locked_until is null or locked_until < now())
    and window_started < now() - interval '1 day';

  insert into auth_throttle as t (bucket, failures, window_started, locked_until)
  values (
    p_bucket,
    1,
    now(),
    case when p_limit <= 1 then now() + p_window else null end
  )
  on conflict (bucket) do update set
    failures = case
      when t.locked_until is not null and t.locked_until > now() then t.failures
      when t.window_started < now() - p_window then 1
      else t.failures + 1
    end,
    window_started = case
      when t.locked_until is not null and t.locked_until > now() then t.window_started
      when t.window_started < now() - p_window then now()
      else t.window_started
    end,
    locked_until = case
      when t.locked_until is not null and t.locked_until > now() then t.locked_until
      when (
        case
          when t.window_started < now() - p_window then 1
          else t.failures + 1
        end
      ) >= p_limit then now() + p_window
      else null
    end;
end;
$$;

revoke all on function private.request_ip() from public, anon, authenticated;
revoke all on function private.auth_reject_if_locked(text) from public, anon, authenticated;
revoke all on function private.auth_register_failure(text, integer, interval) from public, anon, authenticated;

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
  insert into public.platform_admin_sessions (token, admin_id, expires_at)
  values (v_token, v_id, now() + case when p_remember then interval '30 days' else interval '12 hours' end);
  return v_token;
end;
$$;

revoke all on function public.admin_sign_in(text, text, boolean) from public;
grant execute on function public.admin_sign_in(text, text, boolean) to anon, authenticated;

create or replace function public.admin_prepare_recovery(p_email text)
returns void
language plpgsql
security definer
set search_path = public, extensions, auth, private
as $$
declare
  v_email text := lower(trim(coalesce(p_email, '')));
  v_ip text := private.request_ip();
  v_user uuid;
  v_instance uuid;
begin
  if v_ip is not null then
    perform private.auth_reject_if_locked('admin-recovery-ip:' || v_ip);
    perform private.auth_register_failure('admin-recovery-ip:' || v_ip, 20, interval '1 hour');
  end if;
  perform private.auth_reject_if_locked('admin-recovery-email:' || v_email);
  perform private.auth_register_failure('admin-recovery-email:' || v_email, 5, interval '1 hour');

  if v_email !~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$' then
    return;
  end if;
  if not exists (select 1 from public.platform_admins where lower(email) = v_email) then
    return;
  end if;
  select id into v_user from auth.users where lower(email) = v_email limit 1;
  if v_user is not null then
    return;
  end if;

  select instance_id into v_instance from auth.users where instance_id is not null limit 1;
  if v_instance is null then
    v_instance := '00000000-0000-0000-0000-000000000000';
  end if;
  v_user := gen_random_uuid();

  insert into auth.users (
    instance_id,
    id,
    aud,
    role,
    email,
    encrypted_password,
    email_confirmed_at,
    confirmation_token,
    recovery_token,
    email_change_token_new,
    email_change,
    email_change_token_current,
    phone_change,
    phone_change_token,
    reauthentication_token,
    raw_app_meta_data,
    raw_user_meta_data,
    created_at,
    updated_at,
    is_sso_user,
    is_anonymous
  ) values (
    v_instance,
    v_user,
    'authenticated',
    'authenticated',
    v_email,
    crypt(encode(gen_random_bytes(32), 'hex'), gen_salt('bf')),
    now(),
    '',
    '',
    '',
    '',
    '',
    '',
    '',
    '',
    '{"provider":"email","providers":["email"],"platform_admin":true}'::jsonb,
    '{}'::jsonb,
    now(),
    now(),
    false,
    false
  );

  insert into auth.identities (
    user_id,
    identity_data,
    provider,
    provider_id,
    last_sign_in_at,
    created_at,
    updated_at
  ) values (
    v_user,
    jsonb_build_object('sub', v_user::text, 'email', v_email, 'email_verified', true),
    'email',
    v_user::text,
    now(),
    now(),
    now()
  );
end;
$$;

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
    then
      raise exception 'A assinatura só muda quando o pagamento é confirmado.';
    end if;
  end if;
  return new;
end;
$$;

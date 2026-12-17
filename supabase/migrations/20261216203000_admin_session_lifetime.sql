-- Sessão do administrador: 8 horas no máximo, 15 minutos sem uso,
-- sem "manter conectado". O segundo fator só fica obrigatório depois
-- que um código de recuperação for conferido. Não apaga dados.

-- Save only function definitions, never passwords, sessions or MFA material.
create table private.admin_before_lifetime as
select oid::regprocedure::text as signature, pg_get_functiondef(oid) as definition
from pg_proc where pronamespace = 'public'::regnamespace and proname in
('audit_platform_admin','admin_require','admin_sign_in','admin_sign_out',
 'admin_mfa_commit','admin_mfa_disable','admin_mfa_finish','admin_mfa_recover',
 'admin_mfa_open','admin_mfa_fail');
revoke all on private.admin_before_lifetime from public, anon, authenticated;

alter table public.platform_admin_sessions
  add column if not exists created_at timestamptz not null default now(),
  add column if not exists last_seen_at timestamptz not null default now();


alter table public.platform_admin_mfa
  add column if not exists recovery_confirmed boolean not null default false;

update public.platform_admin_mfa set recovery_confirmed = true where enabled;

create table if not exists private.admin_gate (
  id integer primary key default 1 check (id = 1),
  gate_hash text
);

revoke all on table private.admin_gate from public, anon, authenticated;

create or replace function private.admin_gate_ok(p_required boolean)
returns boolean
language plpgsql
stable
security definer
set search_path = public, extensions
as $$
declare
  v_hash text;
  v_header text;
begin
  select gate_hash into v_hash from private.admin_gate where id = 1;
  if coalesce(v_hash, '') = '' then
    return not coalesce(p_required, false);
  end if;
  begin
    v_header := coalesce((current_setting('request.headers', true)::json)->>'x-admin-gate', '');
  exception when others then
    v_header := '';
  end;
  if v_header = '' then
    return false;
  end if;
  return encode(digest(convert_to(v_header, 'UTF8'), 'sha256'), 'hex') = v_hash;
end;
$$;

revoke all on function private.admin_gate_ok(boolean) from public, anon, authenticated;

create or replace function public.audit_platform_admin()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.password_hash is distinct from old.password_hash then
    delete from public.platform_admin_sessions where admin_id = new.id;
    delete from public.platform_admin_mfa_challenges where admin_id = new.id;
    perform private.record_security_event('admin', new.id::text, null, 'admin_password_change', 'ok', null);
  end if;
  if lower(new.email) is distinct from lower(old.email) then
    perform private.record_security_event('admin', new.id::text, null, 'admin_email_change', 'ok', null);
  end if;
  return new;
end;
$$;

create or replace function public.admin_require(p_token text)
returns uuid
language plpgsql
security definer
set search_path = public, extensions, private
as $$
declare
  v_admin uuid;
  v_hash text;
  v_created timestamptz;
  v_seen timestamptz;
  v_touch text := '0';
begin
  if not private.admin_gate_ok(true) then
    raise exception 'Sessão do painel expirada. Entre novamente.';
  end if;
  if coalesce(p_token, '') = '' then
    raise exception 'Sessão do painel expirada. Entre novamente.';
  end if;
  v_hash := encode(digest(convert_to(p_token, 'UTF8'), 'sha256'), 'hex');
  select s.admin_id, s.created_at, s.last_seen_at
    into v_admin, v_created, v_seen
  from public.platform_admin_sessions s
  where s.expires_at > now()
    and (
      (s.token_hash is not null and s.token_hash = v_hash)
      or (s.token_hash is null and s.token = p_token)
    );
  if v_admin is null
     or v_created <= now() - interval '8 hours'
     or v_seen <= now() - interval '15 minutes' then
    delete from public.platform_admin_sessions
    where token_hash = v_hash
       or (token_hash is null and token = p_token);
    if v_admin is not null then
      perform private.record_security_event('admin', v_admin::text, null, 'admin_session_expired', 'alert', null);
    end if;
    raise exception 'Sessão do painel expirada. Entre novamente.';
  end if;
  begin
    v_touch := coalesce((current_setting('request.headers', true)::json)->>'x-admin-touch', '0');
  exception when others then
    v_touch := '0';
  end;
  if v_touch is distinct from '0' then
    update public.platform_admin_sessions
    set last_seen_at = now()
    where token_hash = v_hash
       or (token_hash is null and token = p_token);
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
  v_email text := lower(btrim(coalesce(p_email, '')));
  v_ip text := private.request_ip();
  v_id uuid;
  v_hash text;
  v_token text;
  v_challenge uuid;
  v_known text;
begin
  if not private.admin_gate_ok(true) then
    return 'invalid';
  end if;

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
    perform private.record_security_event('admin', null, null, 'admin_login', 'denied', null);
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

  if exists (
    select 1 from public.platform_admin_mfa
    where admin_id = v_id and enabled and recovery_confirmed and secret_ciphertext is not null
  ) then
    delete from public.platform_admin_mfa_challenges
    where admin_id = v_id and (expires_at < now() or attempts >= 5);
    insert into public.platform_admin_mfa_challenges (admin_id, remember, expires_at)
    values (v_id, false, now() + interval '5 minutes')
    returning id into v_challenge;
    perform private.record_security_event('admin', v_id::text, null, 'admin_login_mfa_challenge', 'ok', null);
    return 'mfa:' || v_challenge::text;
  end if;

  select detail into v_known
  from public.security_events
  where actor_kind = 'admin'
    and actor_id = v_id::text
    and action = 'admin_login'
    and result = 'ok'
    and detail is not null
  order by occurred_at desc
  limit 1;
  if v_known is not null and v_ip is not null and v_known is distinct from v_ip then
    perform private.record_security_event('admin', v_id::text, null, 'admin_login_new_ip', 'alert', null);
  end if;

  v_token := encode(gen_random_bytes(32), 'hex');
  insert into public.platform_admin_sessions (token, token_hash, admin_id, expires_at, created_at, last_seen_at)
  values (
    encode(gen_random_bytes(16), 'hex'),
    encode(digest(convert_to(v_token, 'UTF8'), 'sha256'), 'hex'),
    v_id,
    now() + interval '8 hours',
    now(),
    now()
  );
  perform private.record_security_event('admin', v_id::text, null, 'admin_login', 'ok', v_ip);
  return v_token;
end;
$$;

create or replace function public.admin_sign_out(p_token text)
returns void
language plpgsql
security definer
set search_path = public, extensions, private
as $$
declare
  v_hash text;
  v_admin uuid;
begin
  if not private.admin_gate_ok(true) or coalesce(p_token, '') = '' then
    return;
  end if;
  v_hash := encode(digest(convert_to(p_token, 'UTF8'), 'sha256'), 'hex');
  delete from public.platform_admin_sessions
  where token_hash = v_hash
     or (token_hash is null and token = p_token)
  returning admin_id into v_admin;
  if v_admin is not null then
    perform private.record_security_event('admin', v_admin::text, null, 'admin_logout', 'ok', null);
  end if;
end;
$$;

create or replace function public.admin_mfa_commit(p_token text, p_hashes text[])
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_admin uuid;
  v_pending text;
  v_hash text;
begin
  v_admin := public.admin_require(p_token);
  if exists (select 1 from public.platform_admin_mfa where admin_id = v_admin and enabled for update) then
    raise exception 'Segundo fator já ativo.';
  end if;
  select pending_ciphertext into v_pending
  from public.platform_admin_mfa
  where admin_id = v_admin
  for update;
  if v_pending is null or coalesce(array_length(p_hashes, 1), 0) < 8 then
    raise exception 'Confirme o código do aplicativo antes de concluir.';
  end if;
  update public.platform_admin_mfa
  set secret_ciphertext = v_pending,
      pending_ciphertext = null,
      enabled = false,
      recovery_confirmed = false,
      last_step = null,
      updated_at = now()
  where admin_id = v_admin;
  delete from public.platform_admin_recovery_codes where admin_id = v_admin;
  foreach v_hash in array p_hashes loop
    if v_hash ~ '^[a-f0-9]{64}$' then
      insert into public.platform_admin_recovery_codes (admin_id, code_hash)
      values (v_admin, v_hash);
    end if;
  end loop;
  perform private.record_security_event('admin', v_admin::text, null, 'admin_mfa_codes_issued', 'ok', null);
  return true;
end;
$$;

create or replace function public.admin_mfa_arm(p_token text, p_code_hash text)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_admin uuid;
begin
  if p_code_hash !~ '^[a-f0-9]{64}$' then
    raise exception 'Código de recuperação inválido.';
  end if;
  v_admin := public.admin_require(p_token);
  if not exists (
    select 1 from public.platform_admin_recovery_codes
    where admin_id = v_admin and code_hash = p_code_hash and used_at is null
  ) then
    perform private.record_security_event('admin', v_admin::text, null, 'admin_mfa_arm', 'denied', null);
    raise exception 'Código de recuperação inválido.';
  end if;
  update public.platform_admin_mfa
  set enabled = true,
      recovery_confirmed = true,
      updated_at = now()
  where admin_id = v_admin
    and secret_ciphertext is not null and not enabled;
  if not found then
    raise exception 'Comece de novo a configuração.';
  end if;
  delete from public.platform_admin_sessions where admin_id = v_admin
    and token_hash is distinct from encode(extensions.digest(convert_to(p_token,'UTF8'),'sha256'),'hex');
  perform private.record_security_event('admin', v_admin::text, null, 'admin_mfa_enabled', 'ok', null);
  return true;
end;
$$;

create or replace function public.admin_mfa_disable(p_token text, p_password text)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_admin uuid;
begin
  v_admin := public.admin_require(p_token);
  perform private.record_security_event('admin', v_admin::text, null, 'admin_mfa_disable', 'denied', null);
  raise exception 'O segundo fator permanece obrigatório depois de ativado.';
end;
$$;

create or replace function public.admin_mfa_finish(p_challenge uuid, p_step bigint)
returns text
language plpgsql
security definer
set search_path = public, extensions, private
as $$
declare
  v_admin uuid;
  v_token text;
  v_updated uuid;
begin
  if not private.admin_gate_ok(true) then
    return null;
  end if;
  select c.admin_id into v_admin
  from public.platform_admin_mfa_challenges c
  where c.id = p_challenge and c.expires_at > now() and c.attempts < 5
  for update;
  if v_admin is null then
    return null;
  end if;
  update public.platform_admin_mfa
  set last_step = p_step, updated_at = now()
  where admin_id = v_admin
    and enabled
    and recovery_confirmed
    and (last_step is null or last_step < p_step)
  returning admin_id into v_updated;
  if v_updated is null then
    perform private.record_security_event('admin', v_admin::text, null, 'admin_mfa_replay', 'denied', null);
    return null;
  end if;
  delete from public.platform_admin_mfa_challenges where id = p_challenge;
  v_token := encode(gen_random_bytes(32), 'hex');
  insert into public.platform_admin_sessions (token, token_hash, admin_id, expires_at, created_at, last_seen_at)
  values (
    encode(gen_random_bytes(16), 'hex'),
    encode(digest(convert_to(v_token, 'UTF8'), 'sha256'), 'hex'),
    v_admin,
    now() + interval '8 hours',
    now(),
    now()
  );
  perform private.record_security_event('admin', v_admin::text, null, 'admin_login', 'ok', private.request_ip());
  return v_token;
end;
$$;

create or replace function public.admin_mfa_recover(p_challenge uuid, p_code_hash text)
returns text
language plpgsql
security definer
set search_path = public, extensions, private
as $$
declare
  v_admin uuid;
  v_code uuid;
  v_token text;
begin
  if not private.admin_gate_ok(true) or p_code_hash !~ '^[a-f0-9]{64}$' then
    return null;
  end if;
  select c.admin_id into v_admin
  from public.platform_admin_mfa_challenges c
  where c.id = p_challenge and c.expires_at > now() and c.attempts < 5
  for update;
  if v_admin is null then
    return null;
  end if;
  update public.platform_admin_recovery_codes
  set used_at = now()
  where admin_id = v_admin and code_hash = p_code_hash and used_at is null
  returning id into v_code;
  if v_code is null then
    update public.platform_admin_mfa_challenges
    set attempts = attempts + 1
    where id = p_challenge;
    perform private.record_security_event('admin', v_admin::text, null, 'admin_mfa_recovery', 'denied', null);
    return null;
  end if;
  delete from public.platform_admin_mfa_challenges where admin_id = v_admin;
  delete from public.platform_admin_sessions where admin_id = v_admin;
  v_token := encode(gen_random_bytes(32), 'hex');
  insert into public.platform_admin_sessions (token, token_hash, admin_id, expires_at, created_at, last_seen_at)
  values (
    encode(gen_random_bytes(16), 'hex'),
    encode(digest(convert_to(v_token, 'UTF8'), 'sha256'), 'hex'),
    v_admin,
    now() + interval '8 hours',
    now(),
    now()
  );
  perform private.record_security_event('admin', v_admin::text, null, 'admin_mfa_recovery', 'ok', null);
  return v_token;
end;
$$;

create or replace function public.admin_mfa_open(p_challenge uuid)
returns table (admin_id uuid, secret_ciphertext text, last_step bigint, remember boolean, attempts integer)
language plpgsql
security definer
set search_path = public, private
as $$
begin
  if not private.admin_gate_ok(true) then
    return;
  end if;
  return query
  select c.admin_id, m.secret_ciphertext, m.last_step, c.remember, c.attempts
  from public.platform_admin_mfa_challenges c
  join public.platform_admin_mfa m on m.admin_id = c.admin_id
  where c.id = p_challenge
    and c.expires_at > now()
    and c.attempts < 5
    and m.enabled
    and m.recovery_confirmed
    and m.secret_ciphertext is not null;
end;
$$;

create or replace function public.admin_mfa_fail(p_challenge uuid)
returns integer
language plpgsql
security definer
set search_path = public, private
as $$
declare
  v_attempts integer;
  v_admin uuid;
begin
  if not private.admin_gate_ok(true) then
    return 5;
  end if;
  update public.platform_admin_mfa_challenges
  set attempts = attempts + 1
  where id = p_challenge and expires_at > now()
  returning attempts, admin_id into v_attempts, v_admin;
  if v_admin is null then
    return 5;
  end if;
  if v_attempts >= 5 then
    delete from public.platform_admin_mfa_challenges where id = p_challenge;
  end if;
  perform private.record_security_event('admin', v_admin::text, null, 'admin_mfa_challenge', 'denied', null);
  return coalesce(v_attempts, 5);
end;
$$;

create or replace function public.admin_security_feed(p_token text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_admin uuid;
begin
  v_admin := public.admin_require(p_token);
  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'at', item.occurred_at,
      'action', item.action,
      'result', item.result
    ) order by item.occurred_at desc)
    from (
      select occurred_at, action, result
      from public.security_events
      where actor_kind = 'admin'
        and actor_id = v_admin::text
        and result in ('denied', 'alert')
        and occurred_at > now() - interval '30 days'
      order by occurred_at desc
      limit 8
    ) item
  ), '[]'::jsonb);
end;
$$;

revoke all on function public.admin_mfa_arm(text, text) from public;
revoke all on function public.admin_security_feed(text) from public;
revoke all on function public.admin_mfa_open(uuid) from public;
revoke all on function public.admin_mfa_finish(uuid, bigint) from public;
revoke all on function public.admin_mfa_recover(uuid, text) from public;
revoke all on function public.admin_mfa_fail(uuid) from public;
grant execute on function public.admin_mfa_arm(text, text) to anon, authenticated;
grant execute on function public.admin_security_feed(text) to anon, authenticated;
grant execute on function public.admin_mfa_open(uuid) to anon, authenticated;
grant execute on function public.admin_mfa_finish(uuid, bigint) to anon, authenticated;
grant execute on function public.admin_mfa_recover(uuid, text) to anon, authenticated;
grant execute on function public.admin_mfa_fail(uuid) to anon, authenticated;

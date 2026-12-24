-- Entrada do administrador pelo Google. Só a chave de serviço executa.
-- O servidor confere a sessão do Google e envia o e-mail já verificado.
-- Continua valendo o mesmo e-mail cadastrado em platform_admins.

create or replace function public.admin_sign_in_google(p_email text)
returns text
language plpgsql
security definer
set search_path = public, extensions, private
as $$
declare
  v_email text := lower(btrim(coalesce(p_email, '')));
  v_ip text := private.request_ip();
  v_id uuid;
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

  select id into v_id
  from public.platform_admins
  where lower(email) = v_email;

  if v_id is null then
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

revoke all on function public.admin_sign_in_google(text) from public, anon, authenticated;
grant execute on function public.admin_sign_in_google(text) to service_role;

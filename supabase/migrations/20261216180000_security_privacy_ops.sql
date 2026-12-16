-- Segurança operacional: segundo fator do administrador, auditoria,
-- privacidade, segredo do WhatsApp fora da linha visível ao navegador
-- e registro de backups. Não apaga dados fiscais.

create table if not exists public.platform_admin_mfa (
  admin_id uuid primary key references public.platform_admins (id) on delete cascade,
  enabled boolean not null default false,
  secret_ciphertext text,
  pending_ciphertext text,
  last_step bigint,
  updated_at timestamptz not null default now()
);

create table if not exists public.platform_admin_mfa_challenges (
  id uuid primary key default gen_random_uuid(),
  admin_id uuid not null references public.platform_admins (id) on delete cascade,
  remember boolean not null default false,
  attempts integer not null default 0,
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);

create index if not exists platform_admin_mfa_challenges_expires_idx
  on public.platform_admin_mfa_challenges (expires_at);

create table if not exists public.platform_admin_recovery_codes (
  id uuid primary key default gen_random_uuid(),
  admin_id uuid not null references public.platform_admins (id) on delete cascade,
  code_hash text not null,
  used_at timestamptz,
  unique (admin_id, code_hash)
);

create table if not exists public.security_events (
  id bigint generated always as identity primary key,
  occurred_at timestamptz not null default now(),
  actor_kind text not null,
  actor_id text,
  salon_id uuid,
  action text not null,
  result text not null,
  detail text
);

create index if not exists security_events_occurred_idx
  on public.security_events (occurred_at desc, id desc);

create table if not exists public.privacy_requests (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  salon_id uuid,
  kind text not null check (kind in ('acesso', 'correcao', 'exportacao', 'exclusao', 'revogacao')),
  status text not null default 'aberta',
  contact text,
  note text
);

create table if not exists public.privacy_consents (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  subject_id uuid,
  document text not null,
  version text not null,
  purpose text not null,
  revoked_at timestamptz
);

create index if not exists privacy_consents_subject_idx
  on public.privacy_consents (subject_id, created_at desc);

create table if not exists public.media_publication_grants (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null,
  object_path text not null,
  granted_at timestamptz not null default now(),
  revoked_at timestamptz
);

create index if not exists media_publication_grants_owner_idx
  on public.media_publication_grants (owner_id, object_path);

create table if not exists public.salon_integration_secrets (
  salon_id uuid primary key references public.salons (id) on delete cascade,
  whatsapp_token text,
  whatsapp_ciphertext bytea,
  updated_at timestamptz not null default now()
);

create table if not exists public.backup_runs (
  id bigint generated always as identity primary key,
  started_at timestamptz not null default now(),
  finished_at timestamptz,
  kind text not null,
  status text not null,
  byte_count bigint,
  sha256 text,
  location_label text,
  error_code text
);

create table if not exists public.ops_incidents (
  id bigint generated always as identity primary key,
  occurred_at timestamptz not null default now(),
  environment text,
  area text not null,
  message text not null
);

alter table public.salons
  add column if not exists whatsapp_token_configured boolean not null default false;

update public.salons
set whatsapp_token_configured = true
where nullif(btrim(coalesce(whatsapp_access_token, '')), '') is not null
   or whatsapp_token_configured = false and exists (
     select 1 from public.salon_integration_secrets sec where sec.salon_id = salons.id
   );

insert into public.salon_integration_secrets (salon_id, whatsapp_token)
select id, whatsapp_access_token
from public.salons
where nullif(btrim(coalesce(whatsapp_access_token, '')), '') is not null
on conflict (salon_id) do update
set whatsapp_token = excluded.whatsapp_token,
    updated_at = now()
where public.salon_integration_secrets.whatsapp_token is null
  and public.salon_integration_secrets.whatsapp_ciphertext is null;

update public.salons
set whatsapp_access_token = null
where whatsapp_access_token is not null;

alter table public.platform_admin_mfa enable row level security;
alter table public.platform_admin_mfa_challenges enable row level security;
alter table public.platform_admin_recovery_codes enable row level security;
alter table public.security_events enable row level security;
alter table public.privacy_requests enable row level security;
alter table public.privacy_consents enable row level security;
alter table public.media_publication_grants enable row level security;
alter table public.salon_integration_secrets enable row level security;
alter table public.backup_runs enable row level security;
alter table public.ops_incidents enable row level security;

revoke all on public.platform_admin_mfa from public, anon, authenticated;
revoke all on public.platform_admin_mfa_challenges from public, anon, authenticated;
revoke all on public.platform_admin_recovery_codes from public, anon, authenticated;
revoke all on public.security_events from public, anon, authenticated;
revoke all on public.privacy_requests from public, anon, authenticated;
revoke all on public.privacy_consents from public, anon, authenticated;
revoke all on public.media_publication_grants from public, anon, authenticated;
revoke all on public.salon_integration_secrets from public, anon, authenticated;
revoke all on public.backup_runs from public, anon, authenticated;
revoke all on public.ops_incidents from public, anon, authenticated;

create or replace function private.record_security_event(
  p_actor_kind text,
  p_actor_id text,
  p_salon_id uuid,
  p_action text,
  p_result text,
  p_detail text
)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.security_events (actor_kind, actor_id, salon_id, action, result, detail)
  values (
    left(coalesce(p_actor_kind, 'system'), 40),
    nullif(left(coalesce(p_actor_id, ''), 80), ''),
    p_salon_id,
    left(coalesce(p_action, 'event'), 80),
    left(coalesce(p_result, 'ok'), 20),
    left(nullif(btrim(coalesce(p_detail, '')), ''), 180)
  );
end;
$$;

revoke all on function private.record_security_event(text, text, uuid, text, text, text) from public, anon, authenticated;

create or replace function private.integration_key()
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_key text;
begin
  select decrypted_secret into v_key
  from vault.decrypted_secrets
  where name = 'saloniza_integration_key'
  limit 1;
  return nullif(btrim(coalesce(v_key, '')), '');
exception
  when undefined_table or invalid_schema_name then
    return null;
end;
$$;

revoke all on function private.integration_key() from public, anon, authenticated;

create or replace function public.block_security_event_mutation()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if tg_op = 'DELETE' and current_setting('saloniza.retain_events', true) = 'on' then
    return old;
  end if;
  raise exception 'O histórico de segurança não pode ser alterado.';
end;
$$;

drop trigger if exists security_events_no_mutation on public.security_events;
create trigger security_events_no_mutation
  before update or delete on public.security_events
  for each row execute function public.block_security_event_mutation();

revoke all on function public.block_security_event_mutation() from public, anon, authenticated;

create or replace function public.audit_platform_admin()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.password_hash is distinct from old.password_hash then
    perform private.record_security_event('admin', new.id::text, null, 'admin_password_change', 'ok', null);
  end if;
  if lower(new.email) is distinct from lower(old.email) then
    perform private.record_security_event('admin', new.id::text, null, 'admin_email_change', 'ok', null);
  end if;
  return new;
end;
$$;

drop trigger if exists platform_admins_audit on public.platform_admins;
create trigger platform_admins_audit
  after update on public.platform_admins
  for each row execute function public.audit_platform_admin();

revoke all on function public.audit_platform_admin() from public, anon, authenticated;

create or replace function public.revoke_staff_auth()
returns trigger
language plpgsql
security definer
set search_path = public, auth
as $$
declare
  v_user uuid;
  v_salon uuid;
begin
  if tg_op = 'DELETE' then
    v_user := old.auth_user_id;
  elsif new.auth_user_id is null and old.auth_user_id is not null then
    v_user := old.auth_user_id;
  end if;

  if v_user is not null and v_user is distinct from old.owner_id then
    delete from auth.sessions where user_id = v_user;
    delete from auth.refresh_tokens where user_id::text = v_user::text;
    select id into v_salon from public.salons where owner_id = old.owner_id limit 1;
    perform private.record_security_event('owner', old.owner_id::text, v_salon, 'staff_access_revoked', 'ok', null);
  end if;

  if tg_op = 'DELETE' then
    return old;
  end if;
  return new;
end;
$$;

drop trigger if exists employees_revoke_auth on public.employees;
create trigger employees_revoke_auth
  before update or delete on public.employees
  for each row execute function public.revoke_staff_auth();

revoke all on function public.revoke_staff_auth() from public, anon, authenticated;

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
    where admin_id = v_id and enabled and secret_ciphertext is not null
  ) then
    delete from public.platform_admin_mfa_challenges
    where admin_id = v_id and (expires_at < now() or attempts >= 5);
    insert into public.platform_admin_mfa_challenges (admin_id, remember, expires_at)
    values (v_id, coalesce(p_remember, false), now() + interval '5 minutes')
    returning id into v_challenge;
    perform private.record_security_event('admin', v_id::text, null, 'admin_login_mfa_challenge', 'ok', null);
    return 'mfa:' || v_challenge::text;
  end if;

  v_token := encode(gen_random_bytes(32), 'hex');
  insert into public.platform_admin_sessions (token, token_hash, admin_id, expires_at)
  values (
    encode(gen_random_bytes(16), 'hex'),
    encode(digest(convert_to(v_token, 'UTF8'), 'sha256'), 'hex'),
    v_id,
    now() + case when p_remember then interval '30 days' else interval '12 hours' end
  );
  perform private.record_security_event('admin', v_id::text, null, 'admin_login', 'ok', null);
  return v_token;
end;
$$;

create or replace function public.admin_mfa_status(p_token text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_admin uuid;
  v_enabled boolean := false;
  v_left integer := 0;
begin
  v_admin := public.admin_require(p_token);
  select enabled into v_enabled
  from public.platform_admin_mfa
  where admin_id = v_admin;
  select count(*) into v_left
  from public.platform_admin_recovery_codes
  where admin_id = v_admin and used_at is null;
  return jsonb_build_object('enabled', coalesce(v_enabled, false), 'recovery_remaining', coalesce(v_left, 0));
end;
$$;

revoke all on function public.admin_mfa_status(text) from public;
grant execute on function public.admin_mfa_status(text) to anon, authenticated;

create or replace function public.admin_mfa_begin(p_token text, p_ciphertext text)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_admin uuid;
begin
  if length(coalesce(p_ciphertext, '')) < 16 or length(p_ciphertext) > 2000 then
    raise exception 'Não foi possível preparar o segundo fator.';
  end if;
  v_admin := public.admin_require(p_token);
  insert into public.platform_admin_mfa (admin_id, enabled, pending_ciphertext, updated_at)
  values (v_admin, false, p_ciphertext, now())
  on conflict (admin_id) do update
  set pending_ciphertext = excluded.pending_ciphertext,
      updated_at = now();
  perform private.record_security_event('admin', v_admin::text, null, 'admin_mfa_setup_started', 'ok', null);
  return true;
end;
$$;

create or replace function public.admin_mfa_pending(p_token text)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_admin uuid;
  v_secret text;
begin
  v_admin := public.admin_require(p_token);
  select pending_ciphertext into v_secret
  from public.platform_admin_mfa
  where admin_id = v_admin;
  return v_secret;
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
      enabled = true,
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
  delete from public.platform_admin_sessions
  where admin_id = v_admin
    and token_hash is distinct from encode(digest(convert_to(p_token, 'UTF8'), 'sha256'), 'hex');
  perform private.record_security_event('admin', v_admin::text, null, 'admin_mfa_enabled', 'ok', null);
  return true;
end;
$$;

create or replace function public.admin_mfa_disable(p_token text, p_password text)
returns boolean
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_admin uuid;
  v_hash text;
begin
  v_admin := public.admin_require(p_token);
  select password_hash into v_hash from public.platform_admins where id = v_admin;
  if v_hash is distinct from crypt(p_password, v_hash) then
    perform private.record_security_event('admin', v_admin::text, null, 'admin_mfa_disable', 'denied', null);
    raise exception 'Senha inválida.';
  end if;
  delete from public.platform_admin_recovery_codes where admin_id = v_admin;
  delete from public.platform_admin_mfa_challenges where admin_id = v_admin;
  update public.platform_admin_mfa
  set enabled = false,
      secret_ciphertext = null,
      pending_ciphertext = null,
      last_step = null,
      updated_at = now()
  where admin_id = v_admin;
  delete from public.platform_admin_sessions
  where admin_id = v_admin
    and token_hash is distinct from encode(digest(convert_to(p_token, 'UTF8'), 'sha256'), 'hex');
  perform private.record_security_event('admin', v_admin::text, null, 'admin_mfa_disabled', 'ok', null);
  return true;
end;
$$;

create or replace function public.admin_mfa_open(p_challenge uuid)
returns table (admin_id uuid, secret_ciphertext text, last_step bigint, remember boolean, attempts integer)
language plpgsql
security definer
set search_path = public
as $$
begin
  return query
  select c.admin_id, m.secret_ciphertext, m.last_step, c.remember, c.attempts
  from public.platform_admin_mfa_challenges c
  join public.platform_admin_mfa m on m.admin_id = c.admin_id
  where c.id = p_challenge
    and c.expires_at > now()
    and c.attempts < 5
    and m.enabled
    and m.secret_ciphertext is not null;
end;
$$;

create or replace function public.admin_mfa_fail(p_challenge uuid)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_attempts integer;
  v_admin uuid;
begin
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

create or replace function public.admin_mfa_finish(p_challenge uuid, p_step bigint)
returns text
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_admin uuid;
  v_remember boolean;
  v_token text;
  v_updated uuid;
begin
  select c.admin_id, c.remember into v_admin, v_remember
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
    and (last_step is null or last_step < p_step)
  returning admin_id into v_updated;
  if v_updated is null then
    perform private.record_security_event('admin', v_admin::text, null, 'admin_mfa_replay', 'denied', null);
    return null;
  end if;
  delete from public.platform_admin_mfa_challenges where id = p_challenge;
  v_token := encode(gen_random_bytes(32), 'hex');
  insert into public.platform_admin_sessions (token, token_hash, admin_id, expires_at)
  values (
    encode(gen_random_bytes(16), 'hex'),
    encode(digest(convert_to(v_token, 'UTF8'), 'sha256'), 'hex'),
    v_admin,
    now() + case when v_remember then interval '30 days' else interval '12 hours' end
  );
  perform private.record_security_event('admin', v_admin::text, null, 'admin_login', 'ok', null);
  return v_token;
end;
$$;

create or replace function public.admin_mfa_recover(p_challenge uuid, p_code_hash text)
returns text
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_admin uuid;
  v_remember boolean;
  v_code uuid;
  v_token text;
begin
  if p_code_hash !~ '^[a-f0-9]{64}$' then
    return null;
  end if;
  select c.admin_id, c.remember into v_admin, v_remember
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
  insert into public.platform_admin_sessions (token, token_hash, admin_id, expires_at)
  values (
    encode(gen_random_bytes(16), 'hex'),
    encode(digest(convert_to(v_token, 'UTF8'), 'sha256'), 'hex'),
    v_admin,
    now() + interval '12 hours'
  );
  perform private.record_security_event('admin', v_admin::text, null, 'admin_mfa_recovery', 'ok', null);
  return v_token;
end;
$$;

revoke all on function public.admin_mfa_begin(text, text) from public, anon, authenticated;
revoke all on function public.admin_mfa_pending(text) from public, anon, authenticated;
revoke all on function public.admin_mfa_commit(text, text[]) from public, anon, authenticated;
revoke all on function public.admin_mfa_disable(text, text) from public, anon, authenticated;
revoke all on function public.admin_mfa_open(uuid) from public, anon, authenticated;
revoke all on function public.admin_mfa_fail(uuid) from public, anon, authenticated;
revoke all on function public.admin_mfa_finish(uuid, bigint) from public, anon, authenticated;
revoke all on function public.admin_mfa_recover(uuid, text) from public, anon, authenticated;

create or replace function public.admin_security_events(
  p_token text,
  p_action text default null,
  p_before bigint default null,
  p_limit integer default 30
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_admin uuid;
  v_limit integer := least(greatest(coalesce(p_limit, 30), 1), 50);
  v_rows jsonb;
begin
  v_admin := public.admin_require(p_token);
  select coalesce(jsonb_agg(row_to_json(item)), '[]'::jsonb) into v_rows
  from (
    select id, occurred_at, actor_kind, actor_id, salon_id, action, result
    from public.security_events
    where (p_action is null or btrim(p_action) = '' or action = p_action)
      and (p_before is null or id < p_before)
    order by id desc
    limit v_limit
  ) item;
  return v_rows;
end;
$$;

revoke all on function public.admin_security_events(text, text, bigint, integer) from public;
grant execute on function public.admin_security_events(text, text, bigint, integer) to anon, authenticated;

create or replace function public.health_ok()
returns boolean
language sql
stable
security invoker
set search_path = public
as $$
  select true
$$;

revoke all on function public.health_ok() from public;
grant execute on function public.health_ok() to anon, authenticated;

create or replace function public.open_privacy_request(p_kind text, p_contact text, p_note text)
returns uuid
language plpgsql
security definer
set search_path = public, private
as $$
declare
  v_kind text := lower(btrim(coalesce(p_kind, '')));
  v_contact text := left(btrim(coalesce(p_contact, '')), 160);
  v_ip text := private.request_ip();
  v_id uuid;
  v_salon uuid;
begin
  if v_kind not in ('acesso', 'correcao', 'exportacao', 'exclusao', 'revogacao') then
    raise exception 'Escolha o tipo do pedido.';
  end if;
  if v_contact !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then
    raise exception 'Informe um e-mail para resposta.';
  end if;
  if v_ip is not null then
    perform private.auth_reject_if_locked('privacy:' || v_ip);
    perform private.auth_register_failure('privacy:' || v_ip, 8, interval '1 hour');
  end if;
  if auth.uid() is not null then
    select id into v_salon from public.salons where owner_id = auth.uid() limit 1;
  end if;
  insert into public.privacy_requests (salon_id, kind, contact, note)
  values (v_salon, v_kind, v_contact, left(nullif(btrim(coalesce(p_note, '')), ''), 500))
  returning id into v_id;
  perform private.record_security_event(
    case when auth.uid() is null then 'public' else 'owner' end,
    auth.uid()::text,
    v_salon,
    'privacy_request',
    'ok',
    v_kind
  );
  return v_id;
end;
$$;

revoke all on function public.open_privacy_request(text, text, text) from public;
grant execute on function public.open_privacy_request(text, text, text) to anon, authenticated;

create or replace function public.record_consent(p_document text, p_version text, p_purpose text)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_id uuid;
begin
  if auth.uid() is null then
    raise exception 'Entre na conta para registrar a autorização.';
  end if;
  if length(btrim(coalesce(p_document, ''))) < 3 or length(btrim(coalesce(p_version, ''))) < 4 then
    raise exception 'Documento inválido.';
  end if;
  insert into public.privacy_consents (subject_id, document, version, purpose)
  values (auth.uid(), left(btrim(p_document), 80), left(btrim(p_version), 40), left(btrim(coalesce(p_purpose, '')), 160))
  returning id into v_id;
  return v_id;
end;
$$;

create or replace function public.revoke_consent(p_id uuid)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_updated uuid;
begin
  if auth.uid() is null then
    raise exception 'Entre na conta para revogar a autorização.';
  end if;
  update public.privacy_consents
  set revoked_at = now()
  where id = p_id and subject_id = auth.uid() and revoked_at is null
  returning id into v_updated;
  return v_updated is not null;
end;
$$;

revoke all on function public.record_consent(text, text, text) from public;
grant execute on function public.record_consent(text, text, text) to authenticated;
revoke all on function public.revoke_consent(uuid) from public;
grant execute on function public.revoke_consent(uuid) to authenticated;

create or replace function public.export_my_salon()
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_owner uuid := auth.uid();
  v_salon uuid;
begin
  if v_owner is null then
    raise exception 'Entre na conta para exportar.';
  end if;
  select id into v_salon from public.salons where owner_id = v_owner limit 1;
  perform private.record_security_event('owner', v_owner::text, v_salon, 'data_export', 'ok', null);
  return jsonb_build_object(
    'exported_at', now(),
    'salon', (
      select to_jsonb(s) - 'whatsapp_access_token'
      from public.salons s where s.owner_id = v_owner
    ),
    'clients', coalesce((
      select jsonb_agg(to_jsonb(c))
      from (
        select id, name, cpf, phone, tag, created_at
        from public.clients where owner_id = v_owner
        order by created_at
        limit 5000
      ) c
    ), '[]'::jsonb),
    'appointments', coalesce((
      select jsonb_agg(to_jsonb(a))
      from (
        select id, client_id, service_id, employee_id, scheduled_at, visit_status
        from public.service_appointments where owner_id = v_owner
        order by scheduled_at desc
        limit 5000
      ) a
    ), '[]'::jsonb),
    'employees', coalesce((
      select jsonb_agg(to_jsonb(e))
      from (
        select id, name, phone, created_at
        from public.employees where owner_id = v_owner
        order by name
        limit 500
      ) e
    ), '[]'::jsonb)
  );
end;
$$;

revoke all on function public.export_my_salon() from public;
grant execute on function public.export_my_salon() to authenticated;

create or replace function public.anonymize_my_clients()
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_owner uuid := auth.uid();
  v_salon uuid;
  v_count integer := 0;
begin
  if v_owner is null then
    raise exception 'Entre na conta para pedir a exclusão.';
  end if;
  select id into v_salon from public.salons where owner_id = v_owner limit 1;
  update public.clients
  set name = 'Pessoa removida',
      cpf = null,
      phone = null,
      tag = null,
      photo_url = null
  where owner_id = v_owner
    and name is distinct from 'Pessoa removida';
  get diagnostics v_count = row_count;
  insert into public.privacy_requests (salon_id, kind, status, note)
  values (v_salon, 'exclusao', 'concluida', 'Cadastro das clientes anonimizado. Lançamentos financeiros e agendamentos foram mantidos.');
  perform private.record_security_event('owner', v_owner::text, v_salon, 'client_anonymized', 'ok', null);
  return v_count;
end;
$$;

revoke all on function public.anonymize_my_clients() from public;
grant execute on function public.anonymize_my_clients() to authenticated;

create or replace function public.grant_media_publication(p_path text)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_owner uuid := auth.uid();
  v_path text := left(btrim(coalesce(p_path, '')), 400);
begin
  if v_owner is null or v_path = '' or position(v_owner::text || '/' in v_path) <> 1 then
    raise exception 'Sem permissão para autorizar esta imagem.';
  end if;
  if v_path !~ '/(clients|before-after)/' then
    return true;
  end if;
  insert into public.media_publication_grants (owner_id, object_path)
  values (v_owner, v_path);
  return true;
end;
$$;

create or replace function public.revoke_media_publication(p_path text)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_owner uuid := auth.uid();
begin
  if v_owner is null then
    return false;
  end if;
  update public.media_publication_grants
  set revoked_at = now()
  where owner_id = v_owner and object_path = left(btrim(coalesce(p_path, '')), 400) and revoked_at is null;
  return true;
end;
$$;

revoke all on function public.grant_media_publication(text) from public;
grant execute on function public.grant_media_publication(text) to authenticated;
revoke all on function public.revoke_media_publication(text) from public;
grant execute on function public.revoke_media_publication(text) to authenticated;

create or replace function public.save_whatsapp_credentials(
  p_phone_number_id text,
  p_access_token text,
  p_enabled boolean
)
returns boolean
language plpgsql
security definer
set search_path = public, extensions, private
as $$
declare
  v_owner uuid := auth.uid();
  v_salon uuid;
  v_features jsonb;
  v_token text := nullif(btrim(coalesce(p_access_token, '')), '');
  v_key text;
begin
  if v_owner is null then
    raise exception 'Entre na conta para salvar o WhatsApp.';
  end if;
  select id into v_salon from public.salons where owner_id = v_owner limit 1;
  if v_salon is null then
    raise exception 'Estabelecimento não encontrado.';
  end if;
  v_features := public.salon_entitlement(v_owner)->'feature_ids';
  if not coalesce(v_features, '[]'::jsonb) ? 'whatsapp' then
    raise exception 'A integração de WhatsApp não está no plano.';
  end if;
  if v_token is not null then
    v_key := private.integration_key();
    insert into public.salon_integration_secrets (salon_id, whatsapp_token, whatsapp_ciphertext, updated_at)
    values (
      v_salon,
      case when v_key is null then v_token else null end,
      case when v_key is null then null else extensions.pgp_sym_encrypt(v_token, v_key) end,
      now()
    )
    on conflict (salon_id) do update
    set whatsapp_token = excluded.whatsapp_token,
        whatsapp_ciphertext = excluded.whatsapp_ciphertext,
        updated_at = now();
    update public.salons
    set whatsapp_token_configured = true,
        whatsapp_access_token = null,
        whatsapp_phone_number_id = nullif(btrim(coalesce(p_phone_number_id, '')), ''),
        whatsapp_notify_enabled = coalesce(p_enabled, false)
    where id = v_salon;
  else
    update public.salons
    set whatsapp_phone_number_id = nullif(btrim(coalesce(p_phone_number_id, '')), ''),
        whatsapp_notify_enabled = coalesce(p_enabled, false)
    where id = v_salon;
  end if;
  perform private.record_security_event('owner', v_owner::text, v_salon, 'whatsapp_credentials', 'ok', null);
  return true;
end;
$$;

revoke all on function public.save_whatsapp_credentials(text, text, boolean) from public;
grant execute on function public.save_whatsapp_credentials(text, text, boolean) to authenticated;

create or replace function public.block_whatsapp_token_column()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if auth.uid() is not null
    and new.whatsapp_access_token is not null
    and new.whatsapp_access_token is distinct from old.whatsapp_access_token then
    raise exception 'O token do WhatsApp não é gravado por aqui.';
  end if;
  return new;
end;
$$;

drop trigger if exists salons_block_whatsapp_token on public.salons;
create trigger salons_block_whatsapp_token
  before update on public.salons
  for each row execute function public.block_whatsapp_token_column();

revoke all on function public.block_whatsapp_token_column() from public, anon, authenticated;

create or replace function public.protect_whatsapp_tokens()
returns integer
language plpgsql
security definer
set search_path = public, extensions, private
as $$
declare
  v_key text := private.integration_key();
  v_count integer := 0;
begin
  if v_key is null then
    return 0;
  end if;
  update public.salon_integration_secrets
  set whatsapp_ciphertext = extensions.pgp_sym_encrypt(whatsapp_token, v_key),
      whatsapp_token = null,
      updated_at = now()
  where whatsapp_token is not null;
  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

revoke all on function public.protect_whatsapp_tokens() from public, anon, authenticated;

do $$
declare
  cols text;
begin
  select string_agg(quote_ident(column_name), ', ' order by ordinal_position)
  into cols
  from information_schema.columns
  where table_schema = 'public'
    and table_name = 'salons'
    and column_name <> 'whatsapp_access_token';
  execute 'create or replace view public.salons_client with (security_invoker = true) as select '
    || cols || ' from public.salons';
end $$;

revoke all on public.salons_client from public, anon;
grant select on public.salons_client to authenticated;

create or replace function public.dispatch_whatsapp_due()
returns void
language plpgsql
security definer
set search_path = public, extensions, private
as $$
declare
  msg record;
  v_enabled boolean;
  v_phone_id text;
  v_token text;
  v_template text;
  v_body jsonb;
  v_request bigint;
begin
  update public.whatsapp_messages m
  set error = left(coalesce(r.error_msg, r.content, 'Falha ao enviar no WhatsApp'), 400)
  from net._http_response r
  where m.request_id = r.id
    and m.sent_at is not null
    and (r.status_code is null or r.status_code >= 400 or r.timed_out);

  for msg in
    select *
    from public.whatsapp_messages
    where sent_at is null and send_at <= now()
    order by send_at
    limit 30
    for update skip locked
  loop
    if exists (
      select 1
      from public.clients c
      where c.owner_id = msg.owner_id
        and c.message_opt_out is true
        and right(regexp_replace(coalesce(c.phone, ''), '[^0-9]', '', 'g'), 11) = right(msg.client_phone, 11)
    ) then
      update public.whatsapp_messages
      set sent_at = now(), error = 'A cliente recusou mensagens automáticas.'
      where id = msg.id;
      continue;
    end if;

    if not exists (
      select 1
      from jsonb_array_elements_text(coalesce(public.salon_entitlement(msg.owner_id)->'feature_ids', '[]'::jsonb)) feature
      where feature = 'whatsapp'
    ) then
      update public.whatsapp_messages
      set sent_at = now(), error = 'O plano atual não inclui o WhatsApp automático.'
      where id = msg.id;
      continue;
    end if;

    begin
      select s.whatsapp_notify_enabled,
             s.whatsapp_phone_number_id,
             coalesce(
               case
                 when sec.whatsapp_ciphertext is not null and private.integration_key() is not null
                   then extensions.pgp_sym_decrypt(sec.whatsapp_ciphertext, private.integration_key())
                 else nullif(sec.whatsapp_token, '')
               end,
               nullif(s.whatsapp_access_token, '')
             ),
             case
               when msg.kind = 'reminder' then s.whatsapp_reminder_template
               when msg.kind = 'reminder_24h' then s.whatsapp_reminder_24h_template
               when msg.kind = 'at_time' then s.whatsapp_at_time_template
               else s.whatsapp_confirm_template
             end
        into v_enabled, v_phone_id, v_token, v_template
      from public.salons s
      left join public.salon_integration_secrets sec on sec.salon_id = s.id
      where s.owner_id = msg.owner_id;
    exception
      when others then
        update public.whatsapp_messages
        set sent_at = now(), error = 'Não foi possível ler a credencial do WhatsApp.'
        where id = msg.id;
        continue;
    end;

    if not coalesce(v_enabled, false) or nullif(btrim(coalesce(v_phone_id, '')), '') is null or nullif(btrim(coalesce(v_token, '')), '') is null then
      update public.whatsapp_messages
      set sent_at = now(), error = 'Conecte o WhatsApp Business em Configurações.'
      where id = msg.id;
      continue;
    end if;

    if nullif(btrim(coalesce(v_template, '')), '') is not null then
      v_body := jsonb_build_object(
        'messaging_product', 'whatsapp',
        'to', msg.client_phone,
        'type', 'template',
        'template', jsonb_build_object(
          'name', btrim(v_template),
          'language', jsonb_build_object('code', 'pt_BR'),
          'components', jsonb_build_array(jsonb_build_object(
            'type', 'body',
            'parameters', msg.template_params
          ))
        )
      );
    else
      v_body := jsonb_build_object(
        'messaging_product', 'whatsapp',
        'to', msg.client_phone,
        'type', 'text',
        'text', jsonb_build_object('preview_url', false, 'body', msg.body)
      );
    end if;

    select net.http_post(
      url := 'https://graph.facebook.com/v21.0/' || btrim(v_phone_id) || '/messages',
      body := v_body,
      params := '{}'::jsonb,
      headers := jsonb_build_object(
        'Authorization', 'Bearer ' || btrim(v_token),
        'Content-Type', 'application/json'
      ),
      timeout_milliseconds := 8000
    ) into v_request;

    update public.whatsapp_messages
    set sent_at = now(), request_id = v_request, error = null
    where id = msg.id;
  end loop;
end;
$$;

revoke all on function public.dispatch_whatsapp_due() from public, anon, authenticated;

create or replace function public.record_backup_run(
  p_kind text,
  p_status text,
  p_bytes bigint,
  p_sha256 text,
  p_location text,
  p_error text
)
returns bigint
language plpgsql
security definer
set search_path = public
as $$
declare
  v_id bigint;
begin
  insert into public.backup_runs (finished_at, kind, status, byte_count, sha256, location_label, error_code)
  values (now(), left(coalesce(p_kind, 'database'), 40), left(coalesce(p_status, 'error'), 20), p_bytes, left(p_sha256, 64), left(p_location, 120), left(p_error, 80))
  returning id into v_id;
  if p_status is distinct from 'ok' then
    perform private.record_security_event('system', null, null, 'backup_failed', 'error', left(coalesce(p_error, ''), 80));
  end if;
  return v_id;
end;
$$;

revoke all on function public.record_backup_run(text, text, bigint, text, text, text) from public, anon, authenticated;

create or replace function public.retain_security_events()
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_count integer;
begin
  perform set_config('saloniza.retain_events', 'on', true);
  delete from public.security_events where occurred_at < now() - interval '24 months';
  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

revoke all on function public.retain_security_events() from public, anon, authenticated;

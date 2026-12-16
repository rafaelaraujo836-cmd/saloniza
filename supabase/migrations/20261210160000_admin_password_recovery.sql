create or replace function private.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if exists (
    select 1 from public.platform_admins
    where lower(email) = lower(new.email)
  ) then
    return new;
  end if;

  insert into public.salons (owner_id, name)
  values (new.id, 'Meu salão');
  return new;
end;
$$;

revoke all on function private.handle_new_user() from public, anon, authenticated;

create or replace function private.reject_platform_admin_salon()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if exists (
    select 1
    from auth.users as account
    join public.platform_admins as admin on lower(admin.email) = lower(account.email)
    where account.id = new.owner_id
  ) then
    raise exception 'Essa conta é do administrador da plataforma.';
  end if;
  return new;
end;
$$;

revoke all on function private.reject_platform_admin_salon() from public, anon, authenticated;

drop trigger if exists reject_platform_admin_salon on public.salons;
create trigger reject_platform_admin_salon
  before insert on public.salons
  for each row execute function private.reject_platform_admin_salon();

create or replace function public.admin_prepare_recovery(p_email text)
returns void
language plpgsql
security definer
set search_path = public, extensions, auth
as $$
declare
  v_email text := lower(trim(coalesce(p_email, '')));
  v_user uuid;
  v_instance uuid;
begin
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

revoke all on function public.admin_prepare_recovery(text) from public;
grant execute on function public.admin_prepare_recovery(text) to anon, authenticated;

create or replace function public.admin_set_recovered_password(p_password text)
returns void
language plpgsql
security definer
set search_path = public, extensions, auth
as $$
declare
  v_email text;
  v_admin uuid;
begin
  if auth.uid() is null then
    raise exception 'Abra o link enviado para o seu e-mail antes de escolher a nova senha.';
  end if;
  if length(trim(coalesce(p_password, ''))) < 6 then
    raise exception 'A senha precisa ter pelo menos 6 caracteres.';
  end if;

  select lower(email) into v_email from auth.users where id = auth.uid();
  select id into v_admin from public.platform_admins where lower(email) = v_email;
  if v_admin is null then
    raise exception 'Esse link não altera a senha do administrador.';
  end if;

  update public.platform_admins
  set password_hash = crypt(p_password, gen_salt('bf'))
  where id = v_admin;
  delete from public.platform_admin_sessions where admin_id = v_admin;
end;
$$;

revoke all on function public.admin_set_recovered_password(text) from public;
grant execute on function public.admin_set_recovered_password(text) to authenticated;

create or replace function public.admin_change_email(p_token text, p_email text)
returns void
language plpgsql
security definer
set search_path = public, auth
as $$
declare
  v_admin uuid;
  v_email text;
  v_old text;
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

  select lower(email) into v_old from public.platform_admins where id = v_admin;
  update public.platform_admins set email = v_email where id = v_admin;
  update auth.users
  set email = v_email, updated_at = now()
  where lower(email) = v_old
    and not exists (select 1 from public.salons where owner_id = auth.users.id);
  update auth.identities
  set identity_data = identity_data || jsonb_build_object('email', v_email),
      updated_at = now()
  where provider = 'email'
    and user_id in (select id from auth.users where lower(email) = v_email)
    and not exists (select 1 from public.salons where owner_id = auth.identities.user_id);
end;
$$;

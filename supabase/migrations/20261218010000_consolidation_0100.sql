-- Vincular apenas a identidade dedicada criada pela recuperação da plataforma.
create table private.admin_recovery_use(session_id uuid primary key, used_at timestamptz default now());
revoke all on private.admin_recovery_use from public,anon,authenticated;
CREATE OR REPLACE FUNCTION public.admin_set_recovered_password(p_password text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions', 'auth'
AS $function$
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

  select lower(u.email) into v_email
  from auth.users u join auth.sessions s on s.user_id=u.id
  where u.id=auth.uid() and u.email_confirmed_at is not null
    and u.raw_app_meta_data->>'platform_admin'='true'
    and s.id = (auth.jwt()->>'session_id')::uuid
    and u.recovery_sent_at between now()-interval '15 minutes' and s.created_at
    and exists(select 1 from jsonb_array_elements(auth.jwt()->'amr') a where a->>'method'='otp');
  if v_email is null then raise exception 'Solicite um novo link de recuperação administrativa.'; end if;
  insert into private.admin_recovery_use(session_id) values ((auth.jwt()->>'session_id')::uuid);
  select id into v_admin from public.platform_admins where lower(email) = v_email;
  if v_admin is null then
    raise exception 'Esse link não altera a senha do administrador.';
  end if;

  update public.platform_admins
  set password_hash = crypt(p_password, gen_salt('bf'))
  where id = v_admin;
  perform private.record_security_event('admin',v_admin::text,null,'admin_password_recovery','ok',null);
end;
$function$
;

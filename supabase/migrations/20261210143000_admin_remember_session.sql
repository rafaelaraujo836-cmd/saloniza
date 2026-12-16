drop function if exists public.admin_sign_in(text, text);

create function public.admin_sign_in(p_email text, p_password text, p_remember boolean default false)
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
  values (v_token, v_id, now() + case when p_remember then interval '30 days' else interval '12 hours' end);
  return v_token;
end;
$$;

revoke all on function public.admin_sign_in(text, text, boolean) from public;
grant execute on function public.admin_sign_in(text, text, boolean) to anon, authenticated;

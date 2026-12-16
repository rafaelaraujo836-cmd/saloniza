alter table public.platform_settings
  add column if not exists logo_url text not null default '';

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

revoke all on function public.admin_set_logo(text, text) from public;
grant execute on function public.admin_set_logo(text, text) to anon, authenticated;

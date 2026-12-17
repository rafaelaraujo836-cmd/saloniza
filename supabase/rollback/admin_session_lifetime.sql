-- Restaurar com a versão anterior do servidor. Não apagar colunas ou sessões.
begin;
do $restore$
declare item record;
begin
  if (select count(*) from private.admin_before_lifetime) <> 10 then
    raise exception 'Cópia incompleta';
  end if;
  for item in select definition from private.admin_before_lifetime loop
    execute item.definition;
  end loop;
end;
$restore$;
revoke execute on function public.admin_mfa_arm(text,text), public.admin_security_feed(text) from public, anon, authenticated;
commit;

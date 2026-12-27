-- O painel financeiro do Admin deve somar só o que permanece pago.
-- Estorno e contestação continuam no histórico, mas saem dos totais.

do $edit$
declare src text;
begin
  select pg_get_functiondef(oid) into strict src
  from pg_proc
  where pronamespace = 'public'::regnamespace
    and proname = 'admin_dashboard';
  if strpos(src, 'pay.paid_at between p_start and p_end') = 0
     or strpos(src, 'where paid_at between p_start and p_end;') = 0
     or strpos(src, 'from public.subscription_payments;') = 0 then
    raise exception 'Versão incompatível de admin_dashboard';
  end if;
  src := replace(src, 'pay.paid_at between p_start and p_end', 'pay.paid_at between p_start and p_end and pay.reversed_at is null');
  src := replace(src, 'where paid_at between p_start and p_end;', 'where paid_at between p_start and p_end and reversed_at is null;');
  src := replace(src, 'from public.subscription_payments;', 'from public.subscription_payments where reversed_at is null;');
  execute src;
end
$edit$;

do $edit$
declare src text;
begin
  select pg_get_functiondef(oid) into strict src
  from pg_proc
  where pronamespace = 'public'::regnamespace
    and proname = 'admin_platform_finance';
  if strpos(src, 'where paid_at between p_start and p_end;') = 0 then
    raise exception 'Versão incompatível de admin_platform_finance';
  end if;
  execute replace(src, 'where paid_at between p_start and p_end;', 'where paid_at between p_start and p_end and reversed_at is null;');
end
$edit$;

do $edit$
declare src text;
begin
  select pg_get_functiondef(oid) into strict src
  from pg_proc
  where pronamespace = 'public'::regnamespace
    and proname = 'admin_new_payments';
  if strpos(src, 'where pay.created_at > coalesce(p_after, now())') = 0 then
    raise exception 'Versão incompatível de admin_new_payments';
  end if;
  execute replace(
    src,
    'where pay.created_at > coalesce(p_after, now())',
    'where pay.created_at > coalesce(p_after, now()) and pay.reversed_at is null'
  );
end
$edit$;

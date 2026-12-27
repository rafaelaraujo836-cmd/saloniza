-- Um pagamento sem identificador de assinatura não pode apagar a assinatura já gravada.
-- Sem esse identificador, o cancelamento e o atraso deixam de encontrar o salão.

do $edit$
declare src text;
begin
  select pg_get_functiondef(oid) into strict src
  from pg_proc
  where pronamespace = 'public'::regnamespace
    and proname = 'asaas_apply_notice';
  if strpos(src, $old$      asaas_subscription_id = nullif(v_subscription, ''),$old$) = 0 then
    raise exception 'Versão incompatível de asaas_apply_notice';
  end if;
  execute replace(
    src,
    $old$      asaas_subscription_id = nullif(v_subscription, ''),$old$,
    $new$      asaas_subscription_id = coalesce(nullif(v_subscription, ''), asaas_subscription_id),$new$
  );
end
$edit$;

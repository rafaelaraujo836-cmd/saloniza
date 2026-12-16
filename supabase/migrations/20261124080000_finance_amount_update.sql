create or replace function public.admin_platform_finance_update(
  p_token text,
  p_id uuid,
  p_amount numeric
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_updated int;
begin
  perform public.admin_require(p_token);
  if p_amount is null or p_amount < 0 then
    raise exception 'Informe um valor válido.';
  end if;
  update public.platform_expenses set amount = p_amount where id = p_id;
  get diagnostics v_updated = row_count;
  if v_updated = 0 then
    update public.platform_incomes set amount = p_amount where id = p_id;
    get diagnostics v_updated = row_count;
  end if;
  if v_updated = 0 then
    raise exception 'Lançamento não encontrado.';
  end if;
end;
$$;

revoke all on function public.admin_platform_finance_update(text, uuid, numeric) from public;
grant execute on function public.admin_platform_finance_update(text, uuid, numeric) to anon, authenticated;

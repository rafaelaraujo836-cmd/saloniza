create or replace function public.admin_add_feature(p_token text, p_label text)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_label text;
  v_id text;
  v_sort integer;
begin
  perform public.admin_require(p_token);
  v_label := trim(coalesce(p_label, ''));
  if v_label = '' then
    raise exception 'Informe o nome da função.';
  end if;
  if length(v_label) > 80 then
    raise exception 'Use um nome de até 80 caracteres.';
  end if;
  if exists (select 1 from public.platform_features where lower(label) = lower(v_label)) then
    raise exception 'Essa função já existe.';
  end if;
  v_id := lower(translate(
    v_label,
    'áàâãäéèêëíìîïóòôõöúùûüçñÁÀÂÃÄÉÈÊËÍÌÎÏÓÒÔÕÖÚÙÛÜÇÑ',
    'aaaaaeeeeiiiiooooouuuucnAAAAAEEEEIIIIOOOOOUUUUCN'
  ));
  v_id := trim(both '_' from regexp_replace(v_id, '[^a-z0-9]+', '_', 'g'));
  if v_id = '' then
    v_id := 'funcao';
  end if;
  v_id := left(v_id, 40);
  if exists (select 1 from public.platform_features where id = v_id) then
    v_id := left(v_id, 32) || '_' || substr(replace(gen_random_uuid()::text, '-', ''), 1, 6);
  end if;
  select coalesce(max(sort_order), 0) + 10 into v_sort from public.platform_features;
  insert into public.platform_features (id, label, sort_order)
  values (v_id, v_label, v_sort);
  return v_id;
end;
$$;

create or replace function public.admin_remove_feature(p_token text, p_feature_id text)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  perform public.admin_require(p_token);
  delete from public.platform_features where id = p_feature_id;
  if not found then
    raise exception 'Função não encontrada.';
  end if;
end;
$$;

revoke all on function public.admin_add_feature(text, text) from public;
revoke all on function public.admin_remove_feature(text, text) from public;
grant execute on function public.admin_add_feature(text, text) to anon, authenticated;
grant execute on function public.admin_remove_feature(text, text) to anon, authenticated;

-- O link público precisa gravar o cliente mesmo quando o navegador ainda tem sessão de outro estabelecimento.
-- A capacidade do plano continua valendo. A checagem de dono permanece para gravações diretas.

do $edit$
declare src text;
begin
  select pg_get_functiondef(oid) into strict src
  from pg_proc
  where pronamespace = 'public'::regnamespace
    and proname = 'enforce_plan_capacity';
  if strpos(src, $old$  if auth.uid() is not null and new.owner_id is distinct from auth.uid() then
    raise exception 'Sem permissão.';
  end if;$old$) = 0 then
    raise exception 'Versão incompatível de enforce_plan_capacity';
  end if;
  execute replace(
    src,
    $old$  if auth.uid() is not null and new.owner_id is distinct from auth.uid() then
    raise exception 'Sem permissão.';
  end if;$old$,
    $new$  if coalesce(current_setting('saloniza.public_booking', true), '') is distinct from 'on'
     and auth.uid() is not null
     and new.owner_id is distinct from auth.uid() then
    raise exception 'Sem permissão.';
  end if;$new$
  );
end
$edit$;

do $edit$
declare
  src text;
  fn text;
begin
  foreach fn in array array['public_book_slot', 'public_book_chain', 'public_move_slot']
  loop
    select pg_get_functiondef(p.oid) into strict src
    from pg_proc p
    where p.pronamespace = 'public'::regnamespace
      and p.proname = fn;
    if strpos(src, 'saloniza.public_booking') > 0 then
      continue;
    end if;
    if strpos(src, $old$  from public.salons
  where booking_slug = p_slug;$old$) = 0 then
      raise exception 'Versão incompatível de %', fn;
    end if;
    execute replace(
      src,
      $old$  from public.salons
  where booking_slug = p_slug;$old$,
      $new$  from public.salons
  where booking_slug = p_slug;
  perform set_config('saloniza.public_booking', 'on', true);$new$
    );
  end loop;
end
$edit$;

alter function public.booking_phones_match(text, text) set search_path = public;

do $edit$
begin
  if exists (
    select 1
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'private'
      and p.proname = 'pro_guard'
      and pg_get_function_identity_arguments(p.oid) = ''
  ) then
    execute 'alter function private.pro_guard() set search_path = public';
  end if;
  if exists (
    select 1
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public'
      and p.proname = 'pro_guard'
      and pg_get_function_identity_arguments(p.oid) = ''
  ) then
    execute 'alter function public.pro_guard() set search_path = public';
  end if;
end
$edit$;

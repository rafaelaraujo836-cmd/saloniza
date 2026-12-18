-- O fator é opcional até o próprio usuário confirmar a configuração.
create function private.profile_verified() returns boolean language sql stable security definer set search_path=public as $$
 select auth.uid() is not null and (auth.jwt()->>'aal'='aal2' or not exists(
  select from auth.mfa_factors where user_id=auth.uid() and status='verified'))
$$;
revoke all on function private.profile_verified() from public,anon,authenticated;
do $edit$
declare src text;
begin
  select pg_get_functiondef(oid) into strict src from pg_proc where pronamespace='public'::regnamespace and proname='staff_portal_board';
  if strpos(src,$old$  if auth.uid() is null then$old$)=0 then raise exception 'Versão incompatível de staff_portal_board'; end if;
  execute replace(src,$old$  if auth.uid() is null then$old$,$new$  if not private.profile_verified() then$new$);
end $edit$;

create function private.protect_active_feature() returns trigger language plpgsql security definer set search_path=public as $$
begin
 if exists(select from platform_plans p where old.id=any(p.offer_features)) or exists(select from platform_plan_features where feature_id=old.id) then
  raise exception 'Remova o benefício das ofertas antes de excluí-lo.';
 end if;
 return old;
end $$;
create trigger protect_active_feature before delete on public.platform_features for each row execute function private.protect_active_feature();
create function private.guard_demo_attribution() returns trigger language plpgsql security definer set search_path=public as $$
begin
 if exists(select from private.demo_salons where salon_id in(new.referrer_salon_id,new.referred_salon_id) and plan is not null) then
  raise exception 'Demonstrações não participam de indicações.';
 end if;
 return new;
end $$;
create trigger guard_demo_attribution before insert or update on public.referral_attributions for each row execute function private.guard_demo_attribution();

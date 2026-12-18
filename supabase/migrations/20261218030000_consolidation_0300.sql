alter table public.employees add column portal_enabled boolean not null default true,
 add column portal_agenda boolean not null default true, add column portal_commissions boolean not null default true,
 add column portal_phone boolean not null default true;
create table private.pro_invites(employee_id uuid primary key references public.employees on delete cascade,
 email text not null, digest text not null, expires_at timestamptz not null, used_at timestamptz);
revoke all on private.pro_invites from public,anon,authenticated;

create function private.pro_guard() returns trigger language plpgsql as $$
begin
 if tg_op='INSERT' then new.auth_user_id:=null;
 elsif not new.portal_enabled or lower(new.email) is distinct from lower(old.email) then new.auth_user_id:=null;
 elsif new.auth_user_id is distinct from old.auth_user_id and new.auth_user_id is not null and current_setting('app.employee_claim',true) is distinct from '1' then
   raise exception 'Use o convite individual.';
 end if;
 return new;
end $$;
create trigger pro_guard before insert or update on public.employees for each row execute function private.pro_guard();

create function public.pro_invite(p_employee uuid,p_revoke boolean default false) returns text
language plpgsql security definer set search_path=public,extensions as $$
declare e employees; code text;
begin
 select * into strict e from employees where owner_id=auth.uid() and id=p_employee for update;
 if p_revoke then
   update employees set portal_enabled=false,auth_user_id=null where id=e.id;
   update private.pro_invites set used_at=now() where employee_id=e.id;
   return null;
 end if;
 if nullif(trim(e.email),'') is null then raise exception 'Cadastre o e-mail.'; end if;
 if e.auth_user_id is not null then raise exception 'Acesso ativo. Copie o link permanente ou revogue o acesso antes de emitir outro convite.'; end if;
 update employees set portal_enabled=true where id=e.id;
 code:=encode(gen_random_bytes(32),'hex');
 insert into private.pro_invites values(e.id,lower(e.email),encode(digest(code,'sha256'),'hex'),now()+interval '24 hours',null)
 on conflict(employee_id) do update set email=excluded.email,digest=excluded.digest,expires_at=excluded.expires_at,used_at=null;
 perform private.record_security_event('owner',auth.uid()::text,null,'pro_invite','ok',null);
 return code;
end $$;
create function public.accept_pro_invite(p_slug text,p_code text) returns boolean
language plpgsql security definer set search_path=public,extensions as $$
declare e employees;
begin
 select * into e from employees where portal_slug=p_slug and portal_enabled and owner_id<>auth.uid() for update;
 if e.id is null or not exists(select from auth.users where id=auth.uid() and email_confirmed_at is not null and lower(email)=lower(e.email)) then return false; end if;
 if e.auth_user_id is not null then return e.auth_user_id=auth.uid(); end if;
 perform pg_advisory_xact_lock(hashtextextended(auth.uid()::text,0));
 if exists(select from employees where auth_user_id=auth.uid()) then return false; end if;
 update private.pro_invites set used_at=now() where employee_id=e.id and email=lower(e.email) and used_at is null
  and expires_at>now() and digest=encode(digest(p_code,'sha256'),'hex');
 if not found then return false; end if;
 perform set_config('app.employee_claim','1',true);
 update employees set auth_user_id=auth.uid() where id=e.id;
 return true;
end $$;
create or replace function public.staff_portal_claim(p_slug text) returns boolean language sql security definer set search_path=public as $$
 select public.accept_pro_invite(p_slug,null)
$$;
revoke all on function public.pro_invite(uuid,boolean),public.accept_pro_invite(text,text) from public,anon;
grant execute on function public.pro_invite(uuid,boolean),public.accept_pro_invite(text,text) to authenticated;
do $edit$
declare src text;
begin
  select pg_get_functiondef(oid) into strict src from pg_proc where pronamespace='public'::regnamespace and proname='staff_portal_board';
  if strpos(src,$old$where auth_user_id = (select auth.uid())$old$)=0 then raise exception 'Versão incompatível de staff_portal_board'; end if;
  execute replace(src,$old$where auth_user_id = (select auth.uid())$old$,$new$where auth_user_id = (select auth.uid()) and portal_enabled and exists(select from salons s where s.owner_id=employees.owner_id and s.account_active is not false)$new$);
end $edit$;
do $edit$
declare src text;
begin
  select pg_get_functiondef(oid) into strict src from pg_proc where pronamespace='public'::regnamespace and proname='staff_portal_board';
  if strpos(src,$old$'phone', c.phone$old$)=0 then raise exception 'Versão incompatível de staff_portal_board'; end if;
  execute replace(src,$old$'phone', c.phone$old$,$new$'phone', case when v_employee.portal_phone then c.phone end$new$);
end $edit$;
do $edit$
declare src text;
begin
  select pg_get_functiondef(oid) into strict src from pg_proc where pronamespace='public'::regnamespace and proname='staff_portal_board';
  if strpos(src,$old$where a.employee_id = v_employee.id$old$)=0 then raise exception 'Versão incompatível de staff_portal_board'; end if;
  execute replace(src,$old$where a.employee_id = v_employee.id$old$,$new$where v_employee.portal_agenda and a.employee_id = v_employee.id$new$);
end $edit$;
do $edit$
declare src text;
begin
  select pg_get_functiondef(oid) into strict src from pg_proc where pronamespace='public'::regnamespace and proname='staff_portal_board';
  if strpos(src,$old$when coalesce(v_employee.role$old$)=0 then raise exception 'Versão incompatível de staff_portal_board'; end if;
  execute replace(src,$old$when coalesce(v_employee.role$old$,$new$when not v_employee.portal_commissions or coalesce(v_employee.role$new$);
end $edit$;

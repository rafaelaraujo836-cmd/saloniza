-- All three require the server gate and a valid admin session via admin_require.
grant execute on function public.admin_mfa_begin(text,text),
 public.admin_mfa_pending(text), public.admin_mfa_commit(text,text[]) to anon;

create table private.admin_session_check_before as
select pg_get_functiondef('public.admin_session_ok(text)'::regprocedure) as definition;
revoke all on private.admin_session_check_before from public, anon, authenticated;

-- An exception would roll back the expiry event. Return false after logging.
create or replace function public.admin_session_ok(p_token text)
returns boolean language plpgsql security definer set search_path = public, extensions as $$
declare expired uuid;
begin
  if not private.admin_gate_ok(true) then return false; end if;
  delete from public.platform_admin_sessions
    where token_hash = encode(digest(convert_to(p_token,'UTF8'),'sha256'),'hex')
    and (expires_at <= now() or created_at <= now()-interval '8 hours' or last_seen_at <= now()-interval '15 minutes')
    returning admin_id into expired;
  if expired is not null then
    perform private.record_security_event('admin',expired::text,null,'admin_session_expired','alert',null);
    return false;
  end if;
  begin
    perform public.admin_require(p_token);
    return true;
  exception when raise_exception then
    return false;
  end;
end;
$$;

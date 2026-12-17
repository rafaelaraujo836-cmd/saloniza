begin;
revoke execute on function public.admin_mfa_begin(text,text), public.admin_mfa_pending(text), public.admin_mfa_commit(text,text[]) from anon;
do $$ begin execute (select definition from private.admin_session_check_before); end; $$;
commit;

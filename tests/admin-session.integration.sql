-- Apenas no banco isolado. Tudo é revertido.
begin;
do $test$
declare
  uid uuid; tok text; secret text:=encode(extensions.gen_random_bytes(32),'hex'); gate text:=encode(extensions.gen_random_bytes(32),'hex');
  mail text:=gen_random_uuid()::text||'@example.invalid';
  chal uuid; before_touch timestamptz;
begin
  insert into private.admin_gate(id,gate_hash) values (1,encode(extensions.digest(gate,'sha256'),'hex')) on conflict(id) do update set gate_hash=excluded.gate_hash;
  perform set_config('request.headers',json_build_object('x-admin-gate',gate,'x-admin-touch','0')::text,true);
  insert into public.platform_admins(email,password_hash) values(mail,extensions.crypt(secret,extensions.gen_salt('bf'))) returning id into uid;
  tok:=public.admin_sign_in(mail,secret,false);
  if not public.admin_session_ok(tok) then raise exception 'login'; end if;
  update platform_admin_sessions set last_seen_at=now()-interval '10 min' where admin_id=uid returning last_seen_at into before_touch;
  perform public.admin_session_ok(tok);
  if exists(select from platform_admin_sessions where admin_id=uid and last_seen_at<>before_touch) then raise exception 'idle'; end if;
  update platform_admin_sessions set last_seen_at=now()-interval '15 min' where admin_id=uid;
  if public.admin_session_ok(tok) then raise exception 'idle failed'; end if;
  tok:=public.admin_sign_in(mail,secret,false);
  update platform_admin_sessions set last_seen_at=now(),created_at=now()-interval '8 hours' where admin_id=uid;
  if public.admin_session_ok(tok) then raise exception 'absolute failed'; end if;
  tok:=public.admin_sign_in(mail,secret,false);
  perform public.admin_sign_out(tok);
  if public.admin_session_ok(tok) then raise exception 'logout failed'; end if;
  tok:=public.admin_sign_in(mail,secret,false);
  set local role anon;
  perform public.admin_mfa_begin(tok,repeat('x',32));
  perform public.admin_mfa_commit(tok,array(select encode(extensions.digest(i::text,'sha256'),'hex') from generate_series(1,8)i));
  perform public.admin_mfa_arm(tok,encode(extensions.digest('1','sha256'),'hex'));
  chal:=substring(public.admin_sign_in(mail,secret,false) from 5)::uuid;
  perform public.admin_mfa_open(chal);
  tok:=public.admin_mfa_finish(chal,123);
  if tok is null then raise exception 'mfa'; end if;
  chal:=substring(public.admin_sign_in(mail,secret,false) from 5)::uuid;
  tok:=public.admin_mfa_recover(chal,encode(extensions.digest('1','sha256'),'hex'));
  if tok is null then raise exception 'recovery'; end if;
  reset role;
  update platform_admins set password_hash=extensions.crypt(secret,extensions.gen_salt('bf')) where id=uid;
  if exists(select from platform_admin_sessions where admin_id=uid) then raise exception 'password'; end if;
  for i in 1..5 loop tok:=public.admin_sign_in(mail,'wrong',false); end loop;
  if tok <> 'rate-limited' then raise exception 'rate'; end if;
end;
$test$;
rollback;

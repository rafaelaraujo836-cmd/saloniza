begin;
do $test$
declare
 own uuid:=gen_random_uuid(); other_id uuid:=gen_random_uuid(); pro uuid:=gen_random_uuid(); sid uuid;
 emp uuid; cust uuid; svc uuid; apt uuid; com uuid; slug text; invite text; mail text:=pro::text||'@example.invalid';
begin
 insert into auth.users(id,email,email_confirmed_at,raw_user_meta_data) values
 (own,own::text||'@example.invalid',now(),'{}'),(other_id,other_id::text||'@example.invalid',now(),'{}'),(pro,mail,now(),'{"portal_slug":"test"}');
 select id into strict sid from salons where owner_id=own;
 insert into private.demo_salons values(sid,'business');
 if (salon_entitlement(own)->>'plan')<>'business' then raise exception 'demo'; end if;
 update platform_plans set available=false where id='starter';
 if exists(select from jsonb_array_elements(platform_catalog()) t where t->>'id'='starter') then raise exception 'hidden offer'; end if;
 update platform_plans set available=true where id='starter';
 perform set_config('request.jwt.claims',json_build_object('sub',own,'role','authenticated','aal','aal2')::text,true);
 set local role authenticated;
 if my_demo() is distinct from 'business' then raise exception 'gate'; end if;
 insert into employees(owner_id,name,cpf,phone,email,pay_type,commission_percent,portal_phone) values(own,'Teste','00000000000','00000000000',mail,'commission',25,false) returning id,portal_slug into emp,slug;
 invite:=pro_invite(emp,false);
 insert into clients(owner_id,name) values(own,'Fictícia') returning id into cust;
 insert into services(owner_id,name,price,duration_minutes) values(own,'Teste',100,30) returning id into svc;
 insert into service_appointments(owner_id,client_id,employee_id,service_id,service_name,scheduled_at,starts_at) values(own,cust,emp,svc,'Teste',current_date,'10:00') returning id into apt;
 perform confirm_appointment(apt,true);
 perform confirm_appointment(apt,true);
 select id into strict com from employee_commissions where appointment_id=apt and amount=25;
 if settle_commissions(array[com])<>1 then raise exception 'settlement'; end if;
 if settle_commissions(array[com])<>0 then raise exception 'duplicate'; end if;
 perform set_config('request.jwt.claims',json_build_object('sub',other_id,'role','authenticated','aal','aal2')::text,true);
 if exists(select from clients where id=cust) or exists(select from employees where id=emp) or exists(select from employee_commissions where id=com) then raise exception 'isolation'; end if;
 if accept_pro_invite(slug,invite) then raise exception 'wrong user'; end if;
 perform set_config('request.jwt.claims',json_build_object('sub',pro,'role','authenticated','aal','aal2')::text,true);
 if staff_portal_claim(slug) then raise exception 'slug'; end if;
 if not accept_pro_invite(slug,invite) then raise exception 'invite'; end if;
 if staff_portal_board() is null then raise exception 'board'; end if;
 perform set_config('request.jwt.claims',json_build_object('sub',own,'role','authenticated','aal','aal2')::text,true);
 perform pro_invite(emp,true);
 delete from client_payments where appointment_id=apt and owner_id=own;
 if not exists(select from employee_commissions where id=com and reversed_at is not null) then raise exception 'reversal'; end if;
 perform set_config('request.jwt.claims',json_build_object('sub',pro,'role','authenticated','aal','aal2')::text,true);
 if accept_pro_invite(slug,invite) or staff_portal_board() is not null then raise exception 'revocation'; end if;
 reset role;
end $test$;
rollback;

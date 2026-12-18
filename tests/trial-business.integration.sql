-- Execute somente em saloniza-testes. Este ensaio não altera configurações.
begin;
do $check$
declare u uuid:=gen_random_uuid(); initial timestamptz; anchor timestamptz; result jsonb;
begin
 insert into auth.users(id,email,email_confirmed_at,raw_user_meta_data) values(u,u::text||'@example.invalid',now(),'{}');
 select started_at into strict anchor from public.owner_trial_anchors where owner_id=u;
 result:=public.salon_entitlement(u);
 initial:=(result->>'trial_ends_at')::timestamptz;
 if initial is distinct from anchor+interval '7 days' or result->>'plan'<>'business' then raise exception 'Início do teste divergente'; end if;
 delete from public.salons where owner_id=u;
 insert into public.salons(owner_id,name,created_at) values(u,'Fictício',now()+interval '1 day');
 if (public.salon_entitlement(u)->>'trial_ends_at')::timestamptz is distinct from initial then raise exception 'Reinício indevido'; end if;
 if exists(select from subscription_payments where owner_id=u) then raise exception 'Cobrança inesperada'; end if;
end $check$;
rollback;

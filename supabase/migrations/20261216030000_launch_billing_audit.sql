-- Correções da auditoria da migração 20261216020000.
-- Não liga require_subscription. O bloqueio fica pronto e só vale quando essa
-- configuração for ligada, depois da homologação do Asaas.

alter table public.salons
  alter column subscription_active set default false;

alter table public.subscription_payments
  add column if not exists period_start date,
  add column if not exists period_end date;

update public.subscription_payments
set
  period_start = coalesce(period_start, paid_at),
  period_end = coalesce(period_end, (paid_at + interval '1 month')::date)
where period_end is null
  and paid_at is not null;

create or replace function public.salon_entitlement(p_owner uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_salon public.salons%rowtype;
  v_settings public.platform_settings%rowtype;
  v_plan text;
  v_entitled boolean := false;
  v_trial_end timestamptz;
  v_trial_start timestamptz;
  v_features jsonb;
  v_today date := (timezone('America/Sao_Paulo', now()))::date;
begin
  select * into v_settings from public.platform_settings where id = 1;
  select * into v_salon from public.salons where owner_id = p_owner limit 1;
  if v_salon.id is null then
    return jsonb_build_object('plan', 'starter', 'entitled', false, 'feature_ids', '[]'::jsonb, 'trial_ends_at', null);
  end if;

  select p.plan_id into v_plan
  from public.subscription_payments p
  where p.salon_id = v_salon.id
    and p.reversed_at is null
    and p.period_end > v_today
  order by p.period_end desc
  limit 1;

  v_trial_end := null;
  select a.started_at into v_trial_start
  from public.owner_trial_anchors a
  where a.owner_id = v_salon.owner_id;
  v_trial_start := coalesce(v_trial_start, v_salon.created_at);

  if v_plan is not null then
    v_entitled := true;
  elsif v_salon.trial_ends_at is not null and v_salon.trial_ends_at > now() then
    v_plan := coalesce(nullif(v_salon.trial_plan, ''), nullif(v_settings.global_trial_plan, ''), 'business');
    v_entitled := true;
    v_trial_end := v_salon.trial_ends_at;
  elsif coalesce(v_settings.global_trial_days, 0) > 0
    and v_trial_start + make_interval(days => v_settings.global_trial_days) > now()
    and not exists (select 1 from public.subscription_payments p where p.salon_id = v_salon.id and p.reversed_at is null and p.amount > 0) then
    v_plan := coalesce(nullif(v_settings.global_trial_plan, ''), 'business');
    v_entitled := true;
    v_trial_end := v_trial_start + make_interval(days => v_settings.global_trial_days);
  elsif not coalesce(v_settings.require_subscription, false) then
    v_plan := 'starter';
    v_entitled := true;
  else
    v_plan := 'starter';
    v_entitled := false;
  end if;

  if v_plan not in ('starter', 'professional', 'business') then
    v_plan := 'starter';
  end if;

  select coalesce(jsonb_agg(pf.feature_id), '[]'::jsonb) into v_features
  from public.platform_plan_features pf
  where pf.plan_id = v_plan;

  return jsonb_build_object(
    'plan', v_plan,
    'entitled', v_entitled,
    'feature_ids', coalesce(v_features, '[]'::jsonb),
    'trial_ends_at', v_trial_end
  );
end;
$$;

revoke all on function public.salon_entitlement(uuid) from public, anon, authenticated;

create or replace function public.protect_salon_billing()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if tg_op = 'INSERT' then
    if current_user in ('authenticated', 'anon') then
      if auth.uid() is null or new.owner_id is distinct from auth.uid() then
        raise exception 'A conta só pode ser criada pelo próprio usuário.';
      end if;
      new.created_at := now();
      new.updated_at := now();
      new.subscription_plan := 'starter';
      new.subscription_active := false;
      new.account_active := true;
      new.trial_ends_at := null;
      new.trial_plan := null;
      new.asaas_customer_id := null;
      new.asaas_subscription_id := null;
      new.asaas_pending_plan := null;
      new.asaas_pending_subscription_id := null;
      new.subscription_cancelled_at := null;
      new.referral_code := null;
    end if;
    return new;
  end if;

  if current_user in ('authenticated', 'anon') then
    if new.owner_id is distinct from old.owner_id
      or new.created_at is distinct from old.created_at
      or new.subscription_plan is distinct from old.subscription_plan
      or new.subscription_active is distinct from old.subscription_active
      or new.account_active is distinct from old.account_active
      or new.trial_ends_at is distinct from old.trial_ends_at
      or new.trial_plan is distinct from old.trial_plan
      or new.asaas_customer_id is distinct from old.asaas_customer_id
      or new.asaas_subscription_id is distinct from old.asaas_subscription_id
      or new.asaas_pending_plan is distinct from old.asaas_pending_plan
      or new.asaas_pending_subscription_id is distinct from old.asaas_pending_subscription_id
      or new.subscription_cancelled_at is distinct from old.subscription_cancelled_at
      or new.referral_code is distinct from old.referral_code
    then
      raise exception 'A assinatura só muda quando o pagamento é confirmado.';
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists salons_protect_billing_insert on public.salons;
create trigger salons_protect_billing_insert
  before insert on public.salons
  for each row
  execute function public.protect_salon_billing();

create or replace function public.block_when_unpaid()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if coalesce((select require_subscription from public.platform_settings where id = 1), false)
    and coalesce((public.salon_entitlement(new.owner_id)->>'entitled')::boolean, false) = false then
    raise exception 'A assinatura precisa estar em dia para continuar.';
  end if;
  return new;
end;
$$;

revoke all on function public.block_when_unpaid() from public, anon, authenticated;

do $$
declare
  t text;
begin
  foreach t in array array[
    'clients', 'employees', 'services', 'service_appointments', 'products',
    'product_stock_entries', 'product_sales', 'before_after_cases', 'expenses',
    'incomes', 'client_payments', 'employee_commissions', 'recurring_expenses',
    'recurring_incomes', 'team_tasks', 'team_documents', 'team_gallery'
  ]
  loop
    if to_regclass('public.' || t) is not null then
      execute format('drop trigger if exists block_when_unpaid on public.%I', t);
      execute format(
        'create trigger block_when_unpaid before insert or update on public.%I for each row execute function public.block_when_unpaid()',
        t
      );
    end if;
  end loop;
end $$;

create or replace function public.asaas_apply_notice(
  p_token text,
  p_kind text,
  p_payment_id text,
  p_subscription_id text,
  p_customer_id text,
  p_external_reference text,
  p_amount numeric,
  p_paid_on date
)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_salon uuid;
  v_plan text;
  v_price numeric;
  v_amount numeric;
  v_subscription text := coalesce(p_subscription_id, '');
  v_customer text := coalesce(p_customer_id, '');
  v_ref text := coalesce(p_external_reference, '');
  v_old text;
  v_matches integer;
  v_reward uuid;
  v_start date;
  v_end date;
  v_today date := (timezone('America/Sao_Paulo', now()))::date;
  v_kept boolean;
begin
  perform public.asaas_require(p_token);

  if p_kind not in ('paid', 'overdue', 'reversed', 'cancelled') then
    raise exception 'Aviso inválido.';
  end if;

  if v_ref ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}:(starter|professional|business)$' then
    v_salon := split_part(v_ref, ':', 1)::uuid;
    v_plan := split_part(v_ref, ':', 2);
  elsif v_subscription <> '' then
    select s.id, coalesce(s.asaas_pending_plan, s.subscription_plan)
      into v_salon, v_plan
    from public.salons s
    where s.asaas_subscription_id = v_subscription or s.asaas_pending_subscription_id = v_subscription
    limit 1;
  elsif v_customer <> '' then
    select count(*) into v_matches from public.salons s where s.asaas_customer_id = v_customer;
    if v_matches = 1 then
      select s.id, coalesce(s.asaas_pending_plan, s.subscription_plan)
        into v_salon, v_plan
      from public.salons s
      where s.asaas_customer_id = v_customer;
    end if;
  end if;

  if v_salon is null
    or v_plan not in ('starter', 'professional', 'business')
    or not exists (select 1 from public.salons where id = v_salon) then
    raise exception 'Salão não encontrado.';
  end if;

  v_kept := exists (
    select 1 from public.subscription_payments p
    where p.salon_id = v_salon
      and p.reversed_at is null
      and p.period_end > v_today
  );

  if p_kind = 'cancelled' then
    update public.salons
    set subscription_cancelled_at = now(),
        subscription_active = v_kept,
        updated_at = now()
    where id = v_salon
      and asaas_subscription_id = v_subscription;
    return 'cancelled';
  end if;

  if p_kind = 'overdue' then
    update public.salons
    set subscription_active = v_kept,
        updated_at = now()
    where id = v_salon
      and asaas_subscription_id = v_subscription;
    return 'overdue';
  end if;

  if p_kind = 'reversed' then
    if coalesce(p_payment_id, '') = '' then
      return 'skip';
    end if;
    update public.subscription_payments
    set reversed_at = now(), reverse_reason = 'reversed'
    where asaas_payment_id = p_payment_id
      and reversed_at is null;
    if not found and not exists (
      select 1 from public.subscription_payments where asaas_payment_id = p_payment_id
    ) then
      insert into public.subscription_payments (
        salon_id, owner_id, plan_id, amount, paid_at, asaas_payment_id,
        reversed_at, reverse_reason, period_start, period_end
      )
      select s.id, s.owner_id, v_plan, 0, v_today, p_payment_id,
             now(), 'reversed-first', v_today, v_today
      from public.salons s
      where s.id = v_salon;
    end if;
    update public.salons
    set subscription_active = exists (
          select 1 from public.subscription_payments p
          where p.salon_id = v_salon
            and p.reversed_at is null
            and p.period_end > v_today
        ),
        updated_at = now()
    where id = v_salon;
    return 'reversed';
  end if;

  if coalesce(p_payment_id, '') = '' then
    raise exception 'Cobrança inválida.';
  end if;
  if exists (
    select 1 from public.subscription_payments
    where asaas_payment_id = p_payment_id and reversed_at is not null
  ) then
    return 'skip';
  end if;
  if exists (select 1 from public.subscription_payments where asaas_payment_id = p_payment_id) then
    return 'skip';
  end if;
  if p_paid_on is not null and p_paid_on < v_today - 45 then
    return 'skip';
  end if;

  select price into v_price from public.platform_plans where id = v_plan;
  v_amount := round(coalesce(p_amount, 0), 2);
  if v_price is null or v_amount + 0.009 < v_price then
    if v_amount = 0 then
      select r.id into v_reward
      from public.referral_rewards r
      where r.salon_id = v_salon
        and r.applied_at is null
      order by r.milestone, r.earned_at
      limit 1;
    end if;
    if v_reward is null then
      return 'skip';
    end if;
  end if;

  v_start := coalesce(p_paid_on, v_today);
  select max(p.period_end) into v_end
  from public.subscription_payments p
  where p.salon_id = v_salon
    and p.reversed_at is null
    and p.period_end > v_start;
  if v_end is not null then
    v_start := v_end;
  end if;
  v_end := (v_start + interval '1 month')::date;

  select asaas_subscription_id into v_old from public.salons where id = v_salon;

  if v_reward is null then
    update public.salons
    set
      subscription_plan = v_plan,
      subscription_active = true,
      subscription_cancelled_at = null,
      asaas_customer_id = coalesce(nullif(v_customer, ''), asaas_customer_id),
      asaas_subscription_id = nullif(v_subscription, ''),
      asaas_pending_subscription_id = case
        when asaas_pending_subscription_id = v_subscription then null
        else asaas_pending_subscription_id
      end,
      asaas_pending_plan = case
        when asaas_pending_subscription_id = v_subscription then null
        else asaas_pending_plan
      end,
      updated_at = now()
    where id = v_salon;

    insert into public.subscription_payments (
      salon_id, owner_id, plan_id, amount, paid_at, asaas_payment_id, period_start, period_end
    )
    select s.id, s.owner_id, v_plan, v_amount, coalesce(p_paid_on, v_today), p_payment_id, v_start, v_end
    from public.salons s
    where s.id = v_salon
    on conflict (asaas_payment_id) where asaas_payment_id is not null do nothing;

    perform public.referral_on_paid(v_salon, p_payment_id);
  else
    update public.salons
    set
      subscription_active = true,
      subscription_cancelled_at = null,
      asaas_customer_id = coalesce(nullif(v_customer, ''), asaas_customer_id),
      asaas_subscription_id = coalesce(nullif(v_subscription, ''), asaas_subscription_id),
      updated_at = now()
    where id = v_salon;

    insert into public.subscription_payments (
      salon_id, owner_id, plan_id, amount, paid_at, asaas_payment_id, period_start, period_end
    )
    select s.id, s.owner_id, s.subscription_plan, 0, coalesce(p_paid_on, v_today), p_payment_id, v_start, v_end
    from public.salons s
    where s.id = v_salon
    on conflict (asaas_payment_id) where asaas_payment_id is not null do nothing;

    update public.referral_rewards
    set applied_at = now(), asaas_payment_id = p_payment_id
    where id = v_reward
      and applied_at is null;
  end if;

  if v_reward is null and v_old is not null and v_old <> v_subscription then
    return v_old;
  end if;
  return 'applied';
end;
$$;

create or replace function public.admin_sign_out(p_token text)
returns void
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_hash text;
begin
  if coalesce(p_token, '') = '' then
    return;
  end if;
  v_hash := encode(digest(convert_to(p_token, 'UTF8'), 'sha256'), 'hex');
  delete from public.platform_admin_sessions
  where token_hash = v_hash
     or (token_hash is null and token = p_token);
end;
$$;

create or replace function public.dispatch_whatsapp_due()
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  msg record;
  v_enabled boolean;
  v_phone_id text;
  v_token text;
  v_template text;
  v_body jsonb;
  v_request bigint;
begin
  update public.whatsapp_messages m
  set error = left(coalesce(r.error_msg, r.content, 'Falha ao enviar no WhatsApp'), 400)
  from net._http_response r
  where m.request_id = r.id
    and m.sent_at is not null
    and (r.status_code is null or r.status_code >= 400 or r.timed_out);

  for msg in
    select *
    from public.whatsapp_messages
    where sent_at is null and send_at <= now()
    order by send_at
    limit 30
    for update skip locked
  loop
    if exists (
      select 1
      from public.clients c
      where c.owner_id = msg.owner_id
        and c.message_opt_out is true
        and right(regexp_replace(coalesce(c.phone, ''), '[^0-9]', '', 'g'), 11) = right(msg.client_phone, 11)
    ) then
      update public.whatsapp_messages
      set sent_at = now(), error = 'A cliente recusou mensagens automáticas.'
      where id = msg.id;
      continue;
    end if;

    if not exists (
      select 1
      from jsonb_array_elements_text(coalesce(public.salon_entitlement(msg.owner_id)->'feature_ids', '[]'::jsonb)) feature
      where feature = 'whatsapp'
    ) then
      update public.whatsapp_messages
      set sent_at = now(), error = 'O plano atual não inclui o WhatsApp automático.'
      where id = msg.id;
      continue;
    end if;

    select s.whatsapp_notify_enabled, s.whatsapp_phone_number_id, s.whatsapp_access_token,
           case
             when msg.kind = 'reminder' then s.whatsapp_reminder_template
             when msg.kind = 'reminder_24h' then s.whatsapp_reminder_24h_template
             when msg.kind = 'at_time' then s.whatsapp_at_time_template
             else s.whatsapp_confirm_template
           end
      into v_enabled, v_phone_id, v_token, v_template
    from public.salons s
    where s.owner_id = msg.owner_id;

    if not coalesce(v_enabled, false) or nullif(trim(coalesce(v_phone_id, '')), '') is null or nullif(trim(coalesce(v_token, '')), '') is null then
      update public.whatsapp_messages
      set sent_at = now(), error = 'Conecte o WhatsApp Business em Configurações.'
      where id = msg.id;
      continue;
    end if;

    if nullif(trim(coalesce(v_template, '')), '') is not null then
      v_body := jsonb_build_object(
        'messaging_product', 'whatsapp',
        'to', msg.client_phone,
        'type', 'template',
        'template', jsonb_build_object(
          'name', trim(v_template),
          'language', jsonb_build_object('code', 'pt_BR'),
          'components', jsonb_build_array(jsonb_build_object(
            'type', 'body',
            'parameters', msg.template_params
          ))
        )
      );
    else
      v_body := jsonb_build_object(
        'messaging_product', 'whatsapp',
        'to', msg.client_phone,
        'type', 'text',
        'text', jsonb_build_object('preview_url', false, 'body', msg.body)
      );
    end if;

    select net.http_post(
      url := 'https://graph.facebook.com/v21.0/' || trim(v_phone_id) || '/messages',
      body := v_body,
      params := '{}'::jsonb,
      headers := jsonb_build_object(
        'Authorization', 'Bearer ' || trim(v_token),
        'Content-Type', 'application/json'
      ),
      timeout_milliseconds := 8000
    ) into v_request;

    update public.whatsapp_messages
    set sent_at = now(), request_id = v_request, error = null
    where id = msg.id;
  end loop;
end;
$$;

revoke all on function public.dispatch_whatsapp_due() from public, anon, authenticated;

create or replace function public.staff_portal_board()
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_employee public.employees%rowtype;
  v_salon text;
  v_message text;
begin
  if auth.uid() is null then
    return null;
  end if;

  select * into v_employee
  from public.employees
  where auth_user_id = (select auth.uid())
  limit 1;

  if not found then
    return null;
  end if;

  select s.name, s.whatsapp_booking_message
  into v_salon, v_message
  from public.salons s
  where s.owner_id = v_employee.owner_id
  limit 1;

  if coalesce((select require_subscription from public.platform_settings where id = 1), false)
    and coalesce((public.salon_entitlement(v_employee.owner_id)->>'entitled')::boolean, false) = false then
    return jsonb_build_object(
      'name', v_employee.name,
      'salon', coalesce(v_salon, ''),
      'message', v_message,
      'role', coalesce(v_employee.role, 'employee'),
      'character_id', coalesce(v_employee.character_id, '01'),
      'blocked', 'subscription',
      'appointments', '[]'::jsonb,
      'commissions', '[]'::jsonb
    );
  end if;

  return jsonb_build_object(
    'name', v_employee.name,
    'salon', coalesce(v_salon, ''),
    'message', v_message,
    'role', coalesce(v_employee.role, 'employee'),
    'character_id', coalesce(v_employee.character_id, '01'),
    'appointments', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', a.id,
        'service', a.service_name,
        'date', a.scheduled_at,
        'time', to_char(a.starts_at, 'HH24:MI'),
        'duration', a.duration_minutes,
        'client', c.name,
        'phone', c.phone,
        'price', sv.price,
        'upcoming', a.scheduled_at >= (timezone('America/Sao_Paulo', now()))::date
      ) order by a.scheduled_at, a.starts_at)
      from public.service_appointments a
      join public.clients c on c.id = a.client_id and c.owner_id = v_employee.owner_id
      left join public.services sv on sv.id = a.service_id and sv.owner_id = v_employee.owner_id
      where a.employee_id = v_employee.id
        and a.owner_id = v_employee.owner_id
        and a.scheduled_at >= (timezone('America/Sao_Paulo', now()))::date - 14
    ), '[]'::jsonb),
    'commissions', case
      when coalesce(v_employee.role, 'employee') = 'apprentice' then '[]'::jsonb
      else coalesce((
        select jsonb_agg(jsonb_build_object(
          'id', m.id,
          'service', m.service_name,
          'date', m.earned_at,
          'amount', m.amount
        ) order by m.earned_at desc)
        from public.employee_commissions m
        where m.employee_id = v_employee.id
          and m.owner_id = v_employee.owner_id
          and m.earned_at >= (timezone('America/Sao_Paulo', now()))::date - 365
      ), '[]'::jsonb)
    end
  );
end;
$$;

revoke all on function public.staff_portal_board() from public, anon;
grant execute on function public.staff_portal_board() to authenticated;

create or replace function public.publish_owned_photo(p_url text, p_public boolean)
returns text
language plpgsql
security definer
set search_path = public, storage
as $$
declare
  v_path text;
  v_from text;
  v_to text;
  v_public_now boolean;
begin
  if auth.uid() is null or coalesce(p_url, '') = '' then
    return p_url;
  end if;
  v_path := (regexp_match(p_url, '/(?:salon-media|salon-private)/([^?]+)'))[1];
  if v_path is null or split_part(v_path, '/', 1) <> auth.uid()::text then
    raise exception 'Arquivo fora da conta.';
  end if;
  v_public_now := position('/salon-media/' in p_url) > 0 and position('/salon-private/' in p_url) = 0;
  if p_public = v_public_now then
    return p_url;
  end if;
  v_from := case when p_public then 'salon-private' else 'salon-media' end;
  v_to := case when p_public then 'salon-media' else 'salon-private' end;
  update storage.objects
  set bucket_id = v_to
  where bucket_id = v_from
    and name = v_path;
  if not found and not exists (
    select 1 from storage.objects where bucket_id = v_to and name = v_path
  ) then
    raise exception 'Arquivo não encontrado.';
  end if;
  return replace(p_url, '/' || v_from || '/', '/' || v_to || '/');
end;
$$;

revoke all on function public.publish_owned_photo(text, boolean) from public, anon;
grant execute on function public.publish_owned_photo(text, boolean) to authenticated;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'salon-private',
  'salon-private',
  false,
  5242880,
  array['image/jpeg', 'image/png', 'image/webp', 'image/gif']
)
on conflict (id) do update
set public = false,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

create or replace function public.separate_private_media()
returns void
language plpgsql
security definer
set search_path = public, storage
as $$
begin
  update storage.objects
  set bucket_id = 'salon-private'
  where bucket_id = 'salon-media'
    and coalesce((storage.foldername(name))[2], '') in ('clients', 'internal');

  update storage.objects o
  set bucket_id = 'salon-private'
  where o.bucket_id = 'salon-media'
    and coalesce((storage.foldername(o.name))[2], '') = 'before-after'
    and not exists (
      select 1
      from public.before_after_cases b
      where b.show_public is true
        and (
          position(o.name in coalesce(b.before_photo_url, '')) > 0
          or position(o.name in coalesce(b.after_photo_url, '')) > 0
        )
    );

  update storage.objects o
  set bucket_id = 'salon-private'
  where o.bucket_id = 'salon-media'
    and coalesce((storage.foldername(o.name))[2], '') = 'products'
    and not exists (
      select 1
      from public.products p
      where p.show_public is true
        and position(o.name in coalesce(p.photo_url, '')) > 0
    );

  update public.clients c
  set photo_url = replace(c.photo_url, '/salon-media/', '/salon-private/')
  where exists (
    select 1 from storage.objects o
    where o.bucket_id = 'salon-private'
      and position(o.name in coalesce(c.photo_url, '')) > 0
  );

  update public.before_after_cases b
  set
    before_photo_url = case
      when exists (
        select 1 from storage.objects o
        where o.bucket_id = 'salon-private' and position(o.name in coalesce(b.before_photo_url, '')) > 0
      ) then replace(b.before_photo_url, '/salon-media/', '/salon-private/')
      else b.before_photo_url
    end,
    after_photo_url = case
      when exists (
        select 1 from storage.objects o
        where o.bucket_id = 'salon-private' and position(o.name in coalesce(b.after_photo_url, '')) > 0
      ) then replace(b.after_photo_url, '/salon-media/', '/salon-private/')
      else b.after_photo_url
    end
  where exists (
    select 1 from storage.objects o
    where o.bucket_id = 'salon-private'
      and (
        position(o.name in coalesce(b.before_photo_url, '')) > 0
        or position(o.name in coalesce(b.after_photo_url, '')) > 0
      )
  );

  update public.products p
  set photo_url = replace(p.photo_url, '/salon-media/', '/salon-private/')
  where exists (
    select 1 from storage.objects o
    where o.bucket_id = 'salon-private'
      and position(o.name in coalesce(p.photo_url, '')) > 0
  );

  update public.team_gallery g
  set image_url = replace(g.image_url, '/salon-media/', '/salon-private/')
  where exists (
    select 1 from storage.objects o
    where o.bucket_id = 'salon-private'
      and position(o.name in coalesce(g.image_url, '')) > 0
  );
end;
$$;

revoke all on function public.separate_private_media() from public, anon, authenticated;

select public.separate_private_media();

alter table storage.objects enable row level security;

drop policy if exists "salon media public read" on storage.objects;
create policy "salon media public read" on storage.objects
  for select to public
  using (bucket_id = 'salon-media');

drop policy if exists "salon media private read" on storage.objects;

drop policy if exists "salon media insert own" on storage.objects;
create policy "salon media insert own" on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'salon-media'
    and (storage.foldername(name))[1] = (select auth.uid()::text)
    and coalesce((storage.foldername(name))[2], '') not in ('clients', 'internal', 'before-after', 'products')
  );

drop policy if exists "salon media update own" on storage.objects;
create policy "salon media update own" on storage.objects
  for update to authenticated
  using (
    bucket_id = 'salon-media'
    and (storage.foldername(name))[1] = (select auth.uid()::text)
  )
  with check (
    bucket_id = 'salon-media'
    and (storage.foldername(name))[1] = (select auth.uid()::text)
    and coalesce((storage.foldername(name))[2], '') not in ('clients', 'internal', 'before-after', 'products')
  );

drop policy if exists "salon private read" on storage.objects;
create policy "salon private read" on storage.objects
  for select to authenticated
  using (
    bucket_id = 'salon-private'
    and (
      (storage.foldername(name))[1] = (select auth.uid()::text)
      or (storage.foldername(name))[1] = (
        select e.owner_id::text
        from public.employees e
        where e.auth_user_id = (select auth.uid())
        limit 1
      )
    )
  );

drop policy if exists "salon private insert own" on storage.objects;
create policy "salon private insert own" on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'salon-private'
    and (storage.foldername(name))[1] = (select auth.uid()::text)
  );

drop policy if exists "salon private update own" on storage.objects;
create policy "salon private update own" on storage.objects
  for update to authenticated
  using (
    bucket_id = 'salon-private'
    and (storage.foldername(name))[1] = (select auth.uid()::text)
  )
  with check (
    bucket_id = 'salon-private'
    and (storage.foldername(name))[1] = (select auth.uid()::text)
  );

drop policy if exists "salon private delete own" on storage.objects;
create policy "salon private delete own" on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'salon-private'
    and (storage.foldername(name))[1] = (select auth.uid()::text)
  );

grant select on storage.objects to anon, authenticated;
grant insert, update, delete on storage.objects to authenticated;

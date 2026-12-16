alter table public.employees
  add column if not exists pay_type text not null default 'salary',
  add column if not exists commission_scope text,
  add column if not exists commission_percent numeric(5, 2);

alter table public.employees
  drop constraint if exists employees_pay_type_check,
  drop constraint if exists employees_commission_scope_check,
  drop constraint if exists employees_commission_percent_check;

alter table public.employees
  add constraint employees_pay_type_check check (pay_type in ('salary', 'commission', 'both')),
  add constraint employees_commission_scope_check check (commission_scope is null or commission_scope in ('general', 'per_service')),
  add constraint employees_commission_percent_check check (commission_percent is null or (commission_percent >= 0 and commission_percent <= 100));

alter table public.services
  add column if not exists commission_percent numeric(5, 2);

alter table public.services
  drop constraint if exists services_commission_percent_check;

alter table public.services
  add constraint services_commission_percent_check
  check (commission_percent is null or (commission_percent >= 0 and commission_percent <= 100));

alter table public.salons
  add column if not exists whatsapp_notify_enabled boolean not null default false,
  add column if not exists whatsapp_phone_number_id text,
  add column if not exists whatsapp_access_token text,
  add column if not exists whatsapp_confirm_template text,
  add column if not exists whatsapp_reminder_template text;

create table if not exists public.whatsapp_messages (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users (id) on delete cascade,
  appointment_id uuid references public.service_appointments (id) on delete cascade,
  client_phone text not null,
  kind text not null check (kind in ('confirmation', 'reminder')),
  body text not null,
  template_params jsonb not null default '[]'::jsonb,
  send_at timestamptz not null,
  sent_at timestamptz,
  error text,
  request_id bigint,
  created_at timestamptz not null default now()
);

create index if not exists whatsapp_messages_due_idx
  on public.whatsapp_messages (send_at)
  where sent_at is null;

alter table public.whatsapp_messages enable row level security;

drop policy if exists "owner reads whatsapp messages" on public.whatsapp_messages;
create policy "owner reads whatsapp messages" on public.whatsapp_messages
  for select to authenticated
  using (owner_id = (select auth.uid()));

revoke all on public.whatsapp_messages from public, anon;
grant select on public.whatsapp_messages to authenticated;

create or replace function public.queue_appointment_whatsapp()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_enabled boolean;
  v_phone text;
  v_salon text;
  v_employee text;
  v_when text;
  v_start timestamptz;
  v_params jsonb;
  v_confirm text;
  v_reminder text;
begin
  if tg_op = 'UPDATE'
     and new.scheduled_at is not distinct from old.scheduled_at
     and new.starts_at is not distinct from old.starts_at
     and new.service_name is not distinct from old.service_name
     and new.employee_id is not distinct from old.employee_id
     and new.client_id is not distinct from old.client_id then
    return new;
  end if;

  select s.whatsapp_notify_enabled, s.name
    into v_enabled, v_salon
  from public.salons s
  where s.owner_id = new.owner_id;

  if not coalesce(v_enabled, false) then
    return new;
  end if;

  select regexp_replace(coalesce(c.phone, ''), '[^0-9]', '', 'g')
    into v_phone
  from public.clients c
  where c.id = new.client_id;

  if v_phone is null or length(v_phone) < 10 then
    return new;
  end if;
  if length(v_phone) in (10, 11) then
    v_phone := '55' || v_phone;
  end if;

  select coalesce(e.name, 'A definir')
    into v_employee
  from public.employees e
  where e.id = new.employee_id;
  v_employee := coalesce(v_employee, 'A definir');

  v_when := to_char(new.scheduled_at, 'DD/MM/YYYY') || ' às ' || to_char(new.starts_at, 'HH24:MI');
  v_params := jsonb_build_array(
    jsonb_build_object('type', 'text', 'text', coalesce(v_salon, 'Salão')),
    jsonb_build_object('type', 'text', 'text', new.service_name),
    jsonb_build_object('type', 'text', 'text', v_employee),
    jsonb_build_object('type', 'text', 'text', v_when)
  );
  v_start := (new.scheduled_at + new.starts_at) at time zone 'America/Sao_Paulo';

  delete from public.whatsapp_messages
  where appointment_id = new.id and sent_at is null;

  v_confirm := case
    when tg_op = 'UPDATE' then
      'Horário atualizado no ' || coalesce(v_salon, 'salão') || E'\nServiço: ' || new.service_name || E'\nProfissional: ' || v_employee || E'\nHorário: ' || v_when
    else
      'Agendamento confirmado no ' || coalesce(v_salon, 'salão') || E'\nServiço: ' || new.service_name || E'\nProfissional: ' || v_employee || E'\nHorário: ' || v_when
  end;

  insert into public.whatsapp_messages (owner_id, appointment_id, client_phone, kind, body, template_params, send_at)
  values (new.owner_id, new.id, v_phone, 'confirmation', v_confirm, v_params, now());

  v_reminder := 'Lembrete: seu horário é daqui a 1 hora.' || E'\nSalão: ' || coalesce(v_salon, 'Salão') || E'\nServiço: ' || new.service_name || E'\nProfissional: ' || v_employee || E'\nHorário: ' || v_when;

  if v_start - interval '1 hour' > now() then
    insert into public.whatsapp_messages (owner_id, appointment_id, client_phone, kind, body, template_params, send_at)
    values (new.owner_id, new.id, v_phone, 'reminder', v_reminder, v_params, v_start - interval '1 hour');
  end if;

  perform public.dispatch_whatsapp_due();
  return new;
end;
$$;

drop trigger if exists queue_appointment_whatsapp on public.service_appointments;
create trigger queue_appointment_whatsapp
  after insert or update on public.service_appointments
  for each row execute function public.queue_appointment_whatsapp();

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
    select s.whatsapp_notify_enabled, s.whatsapp_phone_number_id, s.whatsapp_access_token,
           case when msg.kind = 'reminder' then s.whatsapp_reminder_template else s.whatsapp_confirm_template end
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

revoke all on function public.queue_appointment_whatsapp() from public, anon, authenticated;
revoke all on function public.dispatch_whatsapp_due() from public, anon;
grant execute on function public.dispatch_whatsapp_due() to authenticated;

do $$
begin
  perform cron.unschedule('whatsapp-appointment-notices');
exception when others then
  null;
end $$;

select cron.schedule(
  'whatsapp-appointment-notices',
  '* * * * *',
  'select public.dispatch_whatsapp_due()'
);

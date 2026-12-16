-- Additive portal modules. Existing columns, routes and message kinds stay valid.

alter table public.salons
  add column if not exists address text not null default '',
  add column if not exists showcase_highlights text not null default '',
  add column if not exists completion_rule text not null default 'payment',
  add column if not exists owner_character_id text not null default '01',
  add column if not exists notice_confirm text,
  add column if not exists notice_reminder_1h text,
  add column if not exists notice_reminder_24h text,
  add column if not exists notice_at_time text,
  add column if not exists whatsapp_reminder_24h_template text,
  add column if not exists whatsapp_at_time_template text;

alter table public.salons drop constraint if exists salons_completion_rule_check;
alter table public.salons
  add constraint salons_completion_rule_check check (completion_rule in ('payment', 'manual'));

alter table public.salons drop constraint if exists salons_owner_character_check;
alter table public.salons
  add constraint salons_owner_character_check check (owner_character_id ~ '^(0[1-9]|1[0-2])$');

alter table public.clients
  add column if not exists notes text not null default '',
  add column if not exists message_channel text not null default 'whatsapp',
  add column if not exists tags jsonb not null default '[]'::jsonb,
  add column if not exists message_opt_out boolean not null default false;

alter table public.clients drop constraint if exists clients_message_channel_check;
alter table public.clients
  add constraint clients_message_channel_check check (message_channel in ('whatsapp', 'phone', 'email'));

alter table public.employees
  add column if not exists role text not null default 'employee',
  add column if not exists character_id text not null default '01',
  add column if not exists showcase_highlight boolean not null default false,
  add column if not exists showcase_tags jsonb not null default '[]'::jsonb;

alter table public.employees drop constraint if exists employees_role_check;
alter table public.employees
  add constraint employees_role_check
  check (role in ('manager', 'sub_manager', 'moderator', 'employee', 'apprentice'));

alter table public.employees drop constraint if exists employees_character_check;
alter table public.employees
  add constraint employees_character_check check (character_id ~ '^(0[1-9]|1[0-2])$');

alter table public.products
  add column if not exists show_public boolean not null default false;

alter table public.before_after_cases
  add column if not exists show_public boolean not null default false;

alter table public.service_appointments
  add column if not exists visit_status text not null default 'scheduled';

alter table public.service_appointments drop constraint if exists service_appointments_visit_status_check;
alter table public.service_appointments
  add constraint service_appointments_visit_status_check
  check (visit_status in ('scheduled', 'cancelled', 'completed'));

do $$
declare
  r record;
begin
  for r in
    select con.conname
    from pg_constraint con
    join pg_class rel on rel.oid = con.conrelid
    join pg_namespace nsp on nsp.oid = rel.relnamespace
    where nsp.nspname = 'public'
      and rel.relname = 'whatsapp_messages'
      and con.contype = 'c'
      and pg_get_constraintdef(con.oid) ilike '%kind%'
  loop
    execute format('alter table public.whatsapp_messages drop constraint %I', r.conname);
  end loop;
end $$;

alter table public.whatsapp_messages
  add constraint whatsapp_messages_kind_check
  check (kind in ('confirmation', 'reminder', 'reminder_24h', 'at_time'));

create table if not exists public.staff_presence (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users (id) on delete cascade,
  employee_id uuid not null references public.employees (id) on delete cascade,
  day date not null,
  checked_in_at timestamptz not null default now(),
  constraint staff_presence_once unique (employee_id, day)
);

create index if not exists staff_presence_owner_day_idx on public.staff_presence (owner_id, day);

create table if not exists public.team_tasks (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users (id) on delete cascade,
  title text not null,
  details text not null default '',
  column_name text not null default 'todo',
  position integer not null default 0,
  assignee_id uuid references public.employees (id) on delete set null,
  created_at timestamptz not null default now(),
  constraint team_tasks_column_check check (column_name in ('todo', 'doing', 'done'))
);

create index if not exists team_tasks_owner_idx on public.team_tasks (owner_id, position);
create index if not exists team_tasks_assignee_idx on public.team_tasks (assignee_id);

create table if not exists public.team_documents (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users (id) on delete cascade,
  title text not null,
  body text not null default '',
  created_at timestamptz not null default now()
);

create index if not exists team_documents_owner_idx on public.team_documents (owner_id, created_at desc);

create table if not exists public.team_gallery (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users (id) on delete cascade,
  image_url text not null,
  caption text not null default '',
  created_at timestamptz not null default now()
);

create index if not exists team_gallery_owner_idx on public.team_gallery (owner_id, created_at desc);

create table if not exists public.room_presence (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users (id) on delete cascade,
  actor text not null,
  display_name text not null,
  character_id text not null default '01',
  x integer not null default 0,
  y integer not null default 0,
  updated_at timestamptz not null default now(),
  constraint room_presence_actor unique (owner_id, actor),
  constraint room_presence_character_check check (character_id ~ '^(0[1-9]|1[0-2])$'),
  constraint room_presence_xy_check check (x between 0 and 7 and y between 0 and 7)
);

create table if not exists public.room_messages (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users (id) on delete cascade,
  actor text not null,
  author_name text not null,
  body text not null,
  recipient_actor text,
  created_at timestamptz not null default now(),
  constraint room_messages_body_check check (char_length(body) between 1 and 280)
);

create index if not exists room_messages_owner_idx on public.room_messages (owner_id, created_at desc);

create table if not exists public.marketing_links (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users (id) on delete cascade,
  code text not null,
  kind text not null,
  target text not null,
  hits integer not null default 0,
  created_at timestamptz not null default now(),
  constraint marketing_links_kind_check check (kind in ('r', 'f')),
  constraint marketing_links_code_unique unique (kind, code),
  constraint marketing_links_target_check check (target ~ '^https://' or target ~ '^/[^/]')
);

create index if not exists marketing_links_owner_idx on public.marketing_links (owner_id);

alter table public.staff_presence enable row level security;
alter table public.team_tasks enable row level security;
alter table public.team_documents enable row level security;
alter table public.team_gallery enable row level security;
alter table public.room_presence enable row level security;
alter table public.room_messages enable row level security;
alter table public.marketing_links enable row level security;

drop policy if exists staff_presence_owner on public.staff_presence;
create policy staff_presence_owner on public.staff_presence
  for all to authenticated
  using (owner_id = (select auth.uid()))
  with check (owner_id = (select auth.uid()));

drop policy if exists team_tasks_owner on public.team_tasks;
create policy team_tasks_owner on public.team_tasks
  for all to authenticated
  using (owner_id = (select auth.uid()))
  with check (owner_id = (select auth.uid()));

drop policy if exists team_documents_owner on public.team_documents;
create policy team_documents_owner on public.team_documents
  for all to authenticated
  using (owner_id = (select auth.uid()))
  with check (owner_id = (select auth.uid()));

drop policy if exists team_gallery_owner on public.team_gallery;
create policy team_gallery_owner on public.team_gallery
  for all to authenticated
  using (owner_id = (select auth.uid()))
  with check (owner_id = (select auth.uid()));

drop policy if exists room_presence_owner on public.room_presence;
create policy room_presence_owner on public.room_presence
  for all to authenticated
  using (owner_id = (select auth.uid()))
  with check (owner_id = (select auth.uid()));

drop policy if exists room_messages_owner on public.room_messages;
create policy room_messages_owner on public.room_messages
  for all to authenticated
  using (owner_id = (select auth.uid()))
  with check (owner_id = (select auth.uid()));

drop policy if exists marketing_links_owner on public.marketing_links;
create policy marketing_links_owner on public.marketing_links
  for all to authenticated
  using (owner_id = (select auth.uid()))
  with check (owner_id = (select auth.uid()));

grant select, insert, update, delete on public.staff_presence to authenticated;
grant select, insert, update, delete on public.team_tasks to authenticated;
grant select, insert, update, delete on public.team_documents to authenticated;
grant select, insert, update, delete on public.team_gallery to authenticated;
grant select, insert, update, delete on public.room_presence to authenticated;
grant select, insert, update, delete on public.room_messages to authenticated;
grant select, insert, update, delete on public.marketing_links to authenticated;

create or replace function public.fill_salon_notice(
  p_template text,
  p_nome text,
  p_salao text,
  p_servico text,
  p_data text,
  p_hora text,
  p_endereco text,
  p_valor text,
  p_profissional text
)
returns text
language sql
immutable
set search_path = public
as $$
  select
    replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(
      p_template,
      '{NOME_DO_CLIENTE}', p_nome),
      '{nome}', p_nome),
      '{NOME_DO_ESTABELECIMENTO}', p_salao),
      '{salao}', p_salao),
      '{SERVICO}', p_servico),
      '{servico}', p_servico),
      '{DATA}', p_data),
      '{data}', p_data),
      '{HORA}', p_hora),
      '{horario}', p_hora),
      '{ENDERECO}', p_endereco),
      '{endereco}', p_endereco),
      '{VALOR}', p_valor),
      '{profissional}', p_profissional);
$$;

revoke all on function public.fill_salon_notice(text, text, text, text, text, text, text, text, text) from public, anon, authenticated;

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
  v_message text;
  v_reminder_template text;
  v_employee text;
  v_nome text;
  v_valor text;
  v_price numeric;
  v_data text;
  v_horario text;
  v_start timestamptz;
  v_body text;
  v_params jsonb;
  v_opt boolean;
  v_address text;
  v_notice_24 text;
  v_notice_at text;
  v_default_24 text := E'Olá, {NOME_DO_CLIENTE}! Amanhã você tem horário em {NOME_DO_ESTABELECIMENTO}.\n\nServiço: {SERVICO}\nData: {DATA}\nHora: {HORA}\nEndereço: {ENDERECO}';
  v_default_at text := E'Olá, {NOME_DO_CLIENTE}! Chegou o horário do seu agendamento em {NOME_DO_ESTABELECIMENTO}.\n\nServiço: {SERVICO}\nEndereço: {ENDERECO}';
begin
  if tg_op = 'UPDATE'
     and new.scheduled_at is not distinct from old.scheduled_at
     and new.starts_at is not distinct from old.starts_at
     and new.service_name is not distinct from old.service_name
     and new.employee_id is not distinct from old.employee_id
     and new.client_id is not distinct from old.client_id then
    return new;
  end if;

  select s.whatsapp_notify_enabled, s.name, s.whatsapp_booking_message, s.whatsapp_reminder_template,
         coalesce(s.address, ''), s.notice_reminder_24h, s.notice_at_time
    into v_enabled, v_salon, v_message, v_reminder_template, v_address, v_notice_24, v_notice_at
  from public.salons s
  where s.owner_id = new.owner_id;

  if not coalesce(v_enabled, false) then
    return new;
  end if;

  select c.name, regexp_replace(coalesce(c.phone, ''), '[^0-9]', '', 'g'), coalesce(c.message_opt_out, false)
    into v_nome, v_phone, v_opt
  from public.clients c
  where c.id = new.client_id;

  if coalesce(v_opt, false) then
    return new;
  end if;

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

  select sv.price into v_price
  from public.services sv
  where sv.id = new.service_id;
  v_valor := 'R$ ' || replace(to_char(coalesce(v_price, 0), 'FM999990.00'), '.', ',');
  v_data := to_char(new.scheduled_at, 'DD/MM/YYYY');
  v_horario := to_char(new.starts_at, 'HH24:MI');
  v_start := (new.scheduled_at + new.starts_at) at time zone 'America/Sao_Paulo';
  v_address := coalesce(nullif(trim(v_address), ''), 'Endereço não informado');

  select part.body, part.params
    into v_body, v_params
  from public.whatsapp_message_parts(
    v_message,
    coalesce(nullif(trim(v_nome), ''), 'Cliente'),
    coalesce(v_salon, 'Salão'),
    v_phone,
    coalesce(new.service_name, ''),
    v_data,
    v_horario,
    v_valor,
    v_employee
  ) as part;

  delete from public.whatsapp_messages
  where appointment_id = new.id and sent_at is null;

  insert into public.whatsapp_messages (owner_id, appointment_id, client_phone, kind, body, template_params, send_at)
  values (new.owner_id, new.id, v_phone, 'confirmation', v_body, coalesce(v_params, '[]'::jsonb), now());

  if nullif(trim(coalesce(v_reminder_template, '')), '') is not null and v_start - interval '1 hour' > now() then
    insert into public.whatsapp_messages (owner_id, appointment_id, client_phone, kind, body, template_params, send_at)
    values (
      new.owner_id,
      new.id,
      v_phone,
      'reminder',
      'Lembrete: seu horário é daqui a 1 hora.' || E'\n' || v_body,
      coalesce(v_params, '[]'::jsonb),
      v_start - interval '1 hour'
    );
  end if;

  if v_start - interval '24 hours' > now() then
    insert into public.whatsapp_messages (owner_id, appointment_id, client_phone, kind, body, template_params, send_at)
    values (
      new.owner_id,
      new.id,
      v_phone,
      'reminder_24h',
      public.fill_salon_notice(
        coalesce(nullif(trim(v_notice_24), ''), v_default_24),
        coalesce(nullif(trim(v_nome), ''), 'Cliente'),
        coalesce(v_salon, 'Salão'),
        coalesce(new.service_name, ''),
        v_data,
        v_horario,
        v_address,
        v_valor,
        v_employee
      ),
      coalesce(v_params, '[]'::jsonb),
      v_start - interval '24 hours'
    );
  end if;

  if v_start > now() then
    insert into public.whatsapp_messages (owner_id, appointment_id, client_phone, kind, body, template_params, send_at)
    values (
      new.owner_id,
      new.id,
      v_phone,
      'at_time',
      public.fill_salon_notice(
        coalesce(nullif(trim(v_notice_at), ''), v_default_at),
        coalesce(nullif(trim(v_nome), ''), 'Cliente'),
        coalesce(v_salon, 'Salão'),
        coalesce(new.service_name, ''),
        v_data,
        v_horario,
        v_address,
        v_valor,
        v_employee
      ),
      coalesce(v_params, '[]'::jsonb),
      v_start
    );
  end if;

  perform public.dispatch_whatsapp_due();
  return new;
end;
$$;

revoke all on function public.queue_appointment_whatsapp() from public, anon, authenticated;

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

revoke all on function public.dispatch_whatsapp_due() from public, anon;
grant execute on function public.dispatch_whatsapp_due() to authenticated;

create or replace function public.public_booking_catalog(p_slug text)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  result jsonb;
begin
  select jsonb_build_object(
    'name', s.name,
    'logo_url', s.logo_url,
    'cover_url', s.cover_url,
    'enabled', s.booking_enabled,
    'opens_at', to_char(s.opens_at, 'HH24:MI'),
    'closes_at', to_char(s.closes_at, 'HH24:MI'),
    'open_days', s.open_days,
    'day_hours', coalesce(s.day_hours, '[]'::jsonb),
    'address', coalesce(s.address, ''),
    'highlights', coalesce(s.showcase_highlights, ''),
    'whatsapp', s.whatsapp,
    'services', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', sv.id,
        'name', sv.name,
        'price', sv.price,
        'duration_minutes', sv.duration_minutes,
        'employee_ids', coalesce(to_jsonb(staff.ids), '[]'::jsonb),
        'employee_id', case when coalesce(cardinality(staff.ids), 0) = 1 then staff.ids[1] else null end,
        'employee_name', case when coalesce(cardinality(staff.ids), 0) = 1 then (
          select e.name from public.employees e where e.id = staff.ids[1]
        ) else null end
      ) order by sv.name)
      from public.services sv
      left join lateral (
        select array_agg(se.employee_id order by e.name) as ids
        from public.service_employees se
        join public.employees e on e.id = se.employee_id
        where se.service_id = sv.id
      ) staff on true
      where sv.owner_id = s.owner_id
    ), '[]'::jsonb),
    'employees', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', e.id,
        'name', e.name,
        'highlight', e.showcase_highlight,
        'tags', coalesce(e.showcase_tags, '[]'::jsonb)
      ) order by e.showcase_highlight desc, e.name)
      from public.employees e
      where e.owner_id = s.owner_id
    ), '[]'::jsonb),
    'products', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', p.id,
        'name', p.name,
        'description', coalesce(p.description, ''),
        'price', p.sale_price,
        'photo_url', p.photo_url
      ) order by p.name)
      from public.products p
      where p.owner_id = s.owner_id
        and p.show_public is true
    ), '[]'::jsonb),
    'portfolio', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', b.id,
        'service', b.service_name,
        'before_url', b.before_photo_url,
        'after_url', b.after_photo_url
      ) order by b.captured_at desc)
      from public.before_after_cases b
      where b.owner_id = s.owner_id
        and b.show_public is true
    ), '[]'::jsonb)
  )
  into result
  from public.salons s
  where s.booking_slug = p_slug;

  return result;
end;
$$;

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
      join public.clients c on c.id = a.client_id
      left join public.services sv on sv.id = a.service_id and sv.owner_id = v_employee.owner_id
      where a.employee_id = v_employee.id
        and a.owner_id = v_employee.owner_id
        and a.scheduled_at >= (timezone('America/Sao_Paulo', now()))::date - 14
    ), '[]'::jsonb),
    'commissions', coalesce((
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
  );
end;
$$;

revoke all on function public.staff_portal_board() from public, anon;
grant execute on function public.staff_portal_board() to authenticated;

create or replace function public.staff_check_in()
returns timestamptz
language plpgsql
security definer
set search_path = public
as $$
declare
  v_employee_id uuid;
  v_owner uuid;
  v_day date := (timezone('America/Sao_Paulo', now()))::date;
  v_at timestamptz;
begin
  if auth.uid() is null then
    return null;
  end if;
  select id, owner_id into v_employee_id, v_owner
  from public.employees
  where auth_user_id = (select auth.uid())
  limit 1;
  if v_employee_id is null then
    return null;
  end if;
  insert into public.staff_presence (owner_id, employee_id, day)
  values (v_owner, v_employee_id, v_day)
  on conflict (employee_id, day) do update set checked_in_at = now()
  returning checked_in_at into v_at;
  return v_at;
end;
$$;

revoke all on function public.staff_check_in() from public, anon;
grant execute on function public.staff_check_in() to authenticated;

create or replace function public.staff_room_state()
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_employee public.employees%rowtype;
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
  return jsonb_build_object(
    'actor', v_employee.id::text,
    'presence', coalesce((
      select jsonb_agg(jsonb_build_object(
        'actor', p.actor,
        'name', p.display_name,
        'character_id', p.character_id,
        'x', p.x,
        'y', p.y
      ))
      from public.room_presence p
      where p.owner_id = v_employee.owner_id
    ), '[]'::jsonb),
    'messages', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', m.id,
        'actor', m.actor,
        'name', m.author_name,
        'body', m.body,
        'recipient', m.recipient_actor,
        'at', m.created_at
      ) order by m.created_at)
      from (
        select *
        from public.room_messages
        where owner_id = v_employee.owner_id
          and (
            recipient_actor is null
            or recipient_actor = v_employee.id::text
            or actor = v_employee.id::text
          )
        order by created_at desc
        limit 40
      ) m
    ), '[]'::jsonb)
  );
end;
$$;

revoke all on function public.staff_room_state() from public, anon;
grant execute on function public.staff_room_state() to authenticated;

create or replace function public.staff_room_move(p_x integer, p_y integer)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_employee public.employees%rowtype;
begin
  if auth.uid() is null or p_x < 0 or p_x > 7 or p_y < 0 or p_y > 7 then
    return;
  end if;
  select * into v_employee
  from public.employees
  where auth_user_id = (select auth.uid())
  limit 1;
  if not found then
    return;
  end if;
  insert into public.room_presence (owner_id, actor, display_name, character_id, x, y)
  values (v_employee.owner_id, v_employee.id::text, v_employee.name, coalesce(v_employee.character_id, '01'), p_x, p_y)
  on conflict (owner_id, actor) do update
    set x = excluded.x, y = excluded.y, display_name = excluded.display_name, character_id = excluded.character_id, updated_at = now();
end;
$$;

revoke all on function public.staff_room_move(integer, integer) from public, anon;
grant execute on function public.staff_room_move(integer, integer) to authenticated;

create or replace function public.staff_room_say(p_body text, p_recipient text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_employee public.employees%rowtype;
  v_body text := left(trim(coalesce(p_body, '')), 280);
  v_recipient text := nullif(trim(coalesce(p_recipient, '')), '');
begin
  if auth.uid() is null or v_body = '' then
    return;
  end if;
  select * into v_employee
  from public.employees
  where auth_user_id = (select auth.uid())
  limit 1;
  if not found then
    return;
  end if;
  if v_recipient is not null and v_recipient <> 'owner' and not exists (
    select 1 from public.employees e
    where e.owner_id = v_employee.owner_id and e.id::text = v_recipient
  ) then
    return;
  end if;
  insert into public.room_messages (owner_id, actor, author_name, body, recipient_actor)
  values (v_employee.owner_id, v_employee.id::text, v_employee.name, v_body, v_recipient);
end;
$$;

revoke all on function public.staff_room_say(text, text) from public, anon;
grant execute on function public.staff_room_say(text, text) to authenticated;

create or replace function public.marketing_open(p_kind text, p_key text)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_target text;
  v_id uuid;
begin
  if p_kind = 'f' then
    begin
      v_id := p_key::uuid;
    exception when invalid_text_representation then
      return null;
    end;
    update public.marketing_links
    set hits = hits + 1
    where id = v_id and kind = 'f'
    returning target into v_target;
  elsif p_kind = 'r' then
    update public.marketing_links
    set hits = hits + 1
    where kind = 'r' and code = lower(trim(p_key))
    returning target into v_target;
  end if;
  if v_target is null then
    return null;
  end if;
  if v_target !~ '^https://' and v_target !~ '^/' then
    return null;
  end if;
  return v_target;
end;
$$;

revoke all on function public.marketing_open(text, text) from public;
grant execute on function public.marketing_open(text, text) to anon, authenticated;

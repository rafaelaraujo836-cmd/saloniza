alter table public.salons
  add column if not exists booking_slug text,
  add column if not exists booking_enabled boolean not null default true,
  add column if not exists opens_at time not null default '09:00',
  add column if not exists closes_at time not null default '19:00',
  add column if not exists slot_minutes integer not null default 30;

alter table public.salons
  drop constraint if exists salons_slot_minutes_check;

alter table public.salons
  add constraint salons_slot_minutes_check check (slot_minutes in (15, 30, 60));

update public.salons
set booking_slug = substr(replace(gen_random_uuid()::text, '-', ''), 1, 12)
where booking_slug is null;

create unique index if not exists salons_booking_slug_idx on public.salons (booking_slug);

alter table public.service_appointments
  add column if not exists starts_at time not null default '09:00',
  add column if not exists duration_minutes integer not null default 60,
  add column if not exists employee_id uuid references public.employees (id) on delete set null;

alter table public.service_appointments
  drop constraint if exists service_appointments_duration_check;

alter table public.service_appointments
  add constraint service_appointments_duration_check check (duration_minutes > 0);

create index if not exists service_appointments_employee_day_idx
  on public.service_appointments (owner_id, scheduled_at, employee_id);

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
    'enabled', s.booking_enabled,
    'opens_at', to_char(s.opens_at, 'HH24:MI'),
    'closes_at', to_char(s.closes_at, 'HH24:MI'),
    'slot_minutes', s.slot_minutes,
    'services', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', sv.id,
        'name', sv.name,
        'price', sv.price,
        'duration_minutes', sv.duration_minutes,
        'employee_id', sv.employee_id,
        'employee_name', e.name
      ) order by sv.name)
      from public.services sv
      left join public.employees e on e.id = sv.employee_id
      where sv.owner_id = s.owner_id
    ), '[]'::jsonb),
    'employees', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', e.id,
        'name', e.name
      ) order by e.name)
      from public.employees e
      where e.owner_id = s.owner_id
    ), '[]'::jsonb)
  )
  into result
  from public.salons s
  where s.booking_slug = p_slug;

  return result;
end;
$$;

create or replace function public.public_booking_busy(p_slug text, p_date date)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  result jsonb;
  v_owner uuid;
begin
  select owner_id into v_owner from public.salons where booking_slug = p_slug and booking_enabled;
  if v_owner is null then
    return '[]'::jsonb;
  end if;

  select coalesce(jsonb_agg(jsonb_build_object(
    'employee_id', a.employee_id,
    'starts_at', to_char(a.starts_at, 'HH24:MI'),
    'duration_minutes', a.duration_minutes
  )), '[]'::jsonb)
  into result
  from public.service_appointments a
  where a.owner_id = v_owner
    and a.scheduled_at = p_date;

  return result;
end;
$$;

create or replace function public.public_book_slot(
  p_slug text,
  p_service_id uuid,
  p_employee_id uuid,
  p_date date,
  p_time time,
  p_name text,
  p_phone text
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_owner uuid;
  v_opens time;
  v_closes time;
  v_enabled boolean;
  v_service public.services%rowtype;
  v_employee uuid;
  v_duration integer;
  v_phone text;
  v_client uuid;
  v_end time;
begin
  select owner_id, opens_at, closes_at, booking_enabled
    into v_owner, v_opens, v_closes, v_enabled
  from public.salons
  where booking_slug = p_slug;

  if v_owner is null or not v_enabled then
    return jsonb_build_object('ok', false, 'error', 'Este link de agendamento não está disponível.');
  end if;

  if p_date < current_date then
    return jsonb_build_object('ok', false, 'error', 'Escolha uma data de hoje em diante.');
  end if;

  if length(trim(coalesce(p_name, ''))) < 2 then
    return jsonb_build_object('ok', false, 'error', 'Informe o nome.');
  end if;

  v_phone := regexp_replace(coalesce(p_phone, ''), '\D', '', 'g');
  if length(v_phone) < 10 then
    return jsonb_build_object('ok', false, 'error', 'Informe um telefone com DDD.');
  end if;

  select * into v_service
  from public.services
  where id = p_service_id and owner_id = v_owner;

  if not found then
    return jsonb_build_object('ok', false, 'error', 'Serviço não encontrado.');
  end if;

  v_duration := v_service.duration_minutes;
  v_employee := coalesce(v_service.employee_id, p_employee_id);

  if v_service.employee_id is not null and p_employee_id is distinct from v_service.employee_id then
    return jsonb_build_object('ok', false, 'error', 'Este serviço é de outra profissional.');
  end if;

  if v_employee is not null and not exists (
    select 1 from public.employees where id = v_employee and owner_id = v_owner
  ) then
    return jsonb_build_object('ok', false, 'error', 'Profissional não encontrada.');
  end if;

  if exists (select 1 from public.employees where owner_id = v_owner) and v_employee is null then
    return jsonb_build_object('ok', false, 'error', 'Escolha a profissional.');
  end if;

  v_end := (p_time + (v_duration || ' minutes')::interval)::time;
  if p_time < v_opens or v_end > v_closes then
    return jsonb_build_object('ok', false, 'error', 'Esse horário fica fora do expediente.');
  end if;

  perform pg_advisory_xact_lock(hashtext(v_owner::text || p_date::text));

  if exists (
    select 1
    from public.service_appointments a
    where a.owner_id = v_owner
      and a.scheduled_at = p_date
      and (
        a.employee_id is null
        or v_employee is null
        or a.employee_id = v_employee
      )
      and a.starts_at < v_end
      and (a.starts_at + (a.duration_minutes || ' minutes')::interval) > p_time
  ) then
    return jsonb_build_object('ok', false, 'error', 'Esse horário acabou de ser ocupado. Escolha outro.');
  end if;

  select c.id into v_client
  from public.clients c
  where c.owner_id = v_owner
    and regexp_replace(coalesce(c.phone, ''), '\D', '', 'g') = v_phone
  limit 1;

  if v_client is null then
    insert into public.clients (owner_id, name, phone)
    values (v_owner, trim(p_name), trim(p_phone))
    returning id into v_client;
  else
    update public.clients
    set name = trim(p_name)
    where id = v_client and name is distinct from trim(p_name);
  end if;

  insert into public.service_appointments (
    owner_id, client_id, service_id, service_name, scheduled_at, starts_at, duration_minutes, employee_id, notes
  ) values (
    v_owner, v_client, v_service.id, v_service.name, p_date, p_time, v_duration, v_employee, 'Agendado pelo link da cliente'
  );

  return jsonb_build_object('ok', true);
end;
$$;

revoke all on function public.public_booking_catalog(text) from public;
revoke all on function public.public_booking_busy(text, date) from public;
revoke all on function public.public_book_slot(text, uuid, uuid, date, time, text, text) from public;

grant execute on function public.public_booking_catalog(text) to anon, authenticated;
grant execute on function public.public_booking_busy(text, date) to anon, authenticated;
grant execute on function public.public_book_slot(text, uuid, uuid, date, time, text, text) to anon, authenticated;
alter table public.salons
  add column if not exists day_hours jsonb;

update public.salons
set day_hours = (
  select jsonb_agg(
    jsonb_build_object(
      'day', d,
      'open', d = any (coalesce(open_days, array[0,1,2,3,4,5,6]::smallint[])),
      'opens_at', to_char(opens_at, 'HH24:MI'),
      'closes_at', to_char(closes_at, 'HH24:MI')
    )
    order by d
  )
  from generate_series(0, 6) as d
)
where day_hours is null;

alter table public.service_appointments
  add column if not exists public_token text;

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
    'open_days', s.open_days,
    'day_hours', coalesce(s.day_hours, '[]'::jsonb),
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
  v_days smallint[];
  v_hours jsonb;
  v_day_open boolean;
  v_service public.services%rowtype;
  v_employee uuid;
  v_duration integer;
  v_phone text;
  v_client uuid;
  v_end time;
  v_id uuid;
  v_token text;
begin
  select owner_id, opens_at, closes_at, booking_enabled, open_days, day_hours
    into v_owner, v_opens, v_closes, v_enabled, v_days, v_hours
  from public.salons
  where booking_slug = p_slug;

  if v_owner is null or not v_enabled then
    return jsonb_build_object('ok', false, 'error', 'Este link de agendamento não está disponível.');
  end if;

  if p_date < current_date then
    return jsonb_build_object('ok', false, 'error', 'Escolha uma data de hoje em diante.');
  end if;

  if v_hours is not null and jsonb_typeof(v_hours) = 'array' and jsonb_array_length(v_hours) > 0 then
    select coalesce((elem->>'open')::boolean, false),
           coalesce((elem->>'opens_at')::time, v_opens),
           coalesce((elem->>'closes_at')::time, v_closes)
      into v_day_open, v_opens, v_closes
    from jsonb_array_elements(v_hours) elem
    where (elem->>'day')::int = extract(dow from p_date)::int
    limit 1;
    if not coalesce(v_day_open, false) then
      return jsonb_build_object('ok', false, 'error', 'O salão não funciona neste dia.');
    end if;
  elsif not (extract(dow from p_date)::int = any (coalesce(v_days, array[0,1,2,3,4,5,6]::smallint[]))) then
    return jsonb_build_object('ok', false, 'error', 'O salão não funciona neste dia.');
  end if;

  if length(trim(coalesce(p_name, ''))) < 2 then
    return jsonb_build_object('ok', false, 'error', 'Informe o nome.');
  end if;

  v_phone := regexp_replace(coalesce(p_phone, ''), '[^0-9]', '', 'g');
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
  if p_time < v_opens or v_end > v_closes or v_end <= p_time then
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
    and regexp_replace(coalesce(c.phone, ''), '[^0-9]', '', 'g') = v_phone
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

  v_token := gen_random_uuid()::text;
  insert into public.service_appointments (
    owner_id, client_id, service_id, service_name, scheduled_at, starts_at, duration_minutes, employee_id, notes, public_token
  ) values (
    v_owner, v_client, v_service.id, v_service.name, p_date, p_time, v_duration, v_employee, 'Agendado pelo link da cliente', v_token
  )
  returning id into v_id;

  return jsonb_build_object('ok', true, 'id', v_id, 'token', v_token);
end;
$$;

create or replace function public.public_move_slot(
  p_slug text,
  p_appointment_id uuid,
  p_token text,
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
  v_days smallint[];
  v_hours jsonb;
  v_day_open boolean;
  v_service public.services%rowtype;
  v_employee uuid;
  v_duration integer;
  v_phone text;
  v_client uuid;
  v_end time;
  v_current public.service_appointments%rowtype;
begin
  select owner_id, opens_at, closes_at, booking_enabled, open_days, day_hours
    into v_owner, v_opens, v_closes, v_enabled, v_days, v_hours
  from public.salons
  where booking_slug = p_slug;

  if v_owner is null or not v_enabled then
    return jsonb_build_object('ok', false, 'error', 'Este link de agendamento não está disponível.');
  end if;

  select * into v_current
  from public.service_appointments
  where id = p_appointment_id
    and owner_id = v_owner
    and public_token = p_token;

  if not found then
    return jsonb_build_object('ok', false, 'error', 'Não encontrei esse agendamento para alterar.');
  end if;

  if p_date < current_date then
    return jsonb_build_object('ok', false, 'error', 'Escolha uma data de hoje em diante.');
  end if;

  if v_hours is not null and jsonb_typeof(v_hours) = 'array' and jsonb_array_length(v_hours) > 0 then
    select coalesce((elem->>'open')::boolean, false),
           coalesce((elem->>'opens_at')::time, v_opens),
           coalesce((elem->>'closes_at')::time, v_closes)
      into v_day_open, v_opens, v_closes
    from jsonb_array_elements(v_hours) elem
    where (elem->>'day')::int = extract(dow from p_date)::int
    limit 1;
    if not coalesce(v_day_open, false) then
      return jsonb_build_object('ok', false, 'error', 'O salão não funciona neste dia.');
    end if;
  elsif not (extract(dow from p_date)::int = any (coalesce(v_days, array[0,1,2,3,4,5,6]::smallint[]))) then
    return jsonb_build_object('ok', false, 'error', 'O salão não funciona neste dia.');
  end if;

  if length(trim(coalesce(p_name, ''))) < 2 then
    return jsonb_build_object('ok', false, 'error', 'Informe o nome.');
  end if;

  v_phone := regexp_replace(coalesce(p_phone, ''), '[^0-9]', '', 'g');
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
  if p_time < v_opens or v_end > v_closes or v_end <= p_time then
    return jsonb_build_object('ok', false, 'error', 'Esse horário fica fora do expediente.');
  end if;

  perform pg_advisory_xact_lock(hashtext(v_owner::text || p_date::text));

  if exists (
    select 1
    from public.service_appointments a
    where a.owner_id = v_owner
      and a.id <> v_current.id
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
    and regexp_replace(coalesce(c.phone, ''), '[^0-9]', '', 'g') = v_phone
  limit 1;

  if v_client is null then
    insert into public.clients (owner_id, name, phone)
    values (v_owner, trim(p_name), trim(p_phone))
    returning id into v_client;
  end if;

  update public.service_appointments
  set client_id = v_client,
      service_id = v_service.id,
      service_name = v_service.name,
      scheduled_at = p_date,
      starts_at = p_time,
      duration_minutes = v_duration,
      employee_id = v_employee
  where id = v_current.id;

  return jsonb_build_object('ok', true, 'id', v_current.id, 'token', v_current.public_token);
end;
$$;

revoke all on function public.public_booking_catalog(text) from public;
revoke all on function public.public_book_slot(text, uuid, uuid, date, time, text, text) from public;
revoke all on function public.public_move_slot(text, uuid, text, uuid, uuid, date, time, text, text) from public;
grant execute on function public.public_booking_catalog(text) to anon, authenticated;
grant execute on function public.public_book_slot(text, uuid, uuid, date, time, text, text) to anon, authenticated;
grant execute on function public.public_move_slot(text, uuid, text, uuid, uuid, date, time, text, text) to anon, authenticated;

create table if not exists public.incomes (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users (id) on delete cascade,
  name text not null,
  amount numeric(12, 2) not null check (amount >= 0),
  received_at date not null default current_date,
  created_at timestamptz not null default now()
);

create index if not exists incomes_owner_received_idx on public.incomes (owner_id, received_at desc);

alter table public.incomes enable row level security;

drop policy if exists "owner manages incomes" on public.incomes;
create policy "owner manages incomes" on public.incomes
  for all to authenticated
  using (owner_id = (select auth.uid()))
  with check (owner_id = (select auth.uid()));

revoke all on public.incomes from anon;
grant select, insert, update, delete on public.incomes to authenticated;

create table if not exists public.recurring_incomes (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users (id) on delete cascade,
  name text not null,
  amount numeric(12, 2) not null check (amount >= 0),
  due_day int not null check (due_day >= 1 and due_day <= 31),
  starts_at date not null,
  created_at timestamptz not null default now()
);

create index if not exists recurring_incomes_owner_idx on public.recurring_incomes (owner_id);

alter table public.recurring_incomes enable row level security;

drop policy if exists "owner manages recurring incomes" on public.recurring_incomes;
create policy "owner manages recurring incomes" on public.recurring_incomes
  for all to authenticated
  using (owner_id = (select auth.uid()))
  with check (owner_id = (select auth.uid()));

revoke all on public.recurring_incomes from anon;
grant select, insert, update, delete on public.recurring_incomes to authenticated;

create or replace function public.public_book_chain(
  p_slug text,
  p_date date,
  p_time time,
  p_items jsonb,
  p_name text,
  p_phone text,
  p_cpf text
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
  v_phone text;
  v_cpf text;
  v_client uuid;
  v_item jsonb;
  v_service public.services%rowtype;
  v_staff uuid[];
  v_employee uuid;
  v_duration integer;
  v_cursor time;
  v_end time;
  v_plan jsonb := '[]'::jsonb;
  v_step jsonb;
  v_id uuid;
  v_token text;
  v_bookings jsonb := '[]'::jsonb;
begin
  select owner_id, opens_at, closes_at, booking_enabled, open_days, day_hours
    into v_owner, v_opens, v_closes, v_enabled, v_days, v_hours
  from public.salons
  where booking_slug = p_slug;

  if v_owner is null or not v_enabled then
    return jsonb_build_object('ok', false, 'error', 'Este link de agendamento não está disponível.');
  end if;

  if p_date < (timezone('America/Sao_Paulo', now()))::date then
    return jsonb_build_object('ok', false, 'error', 'Escolha uma data de hoje em diante.');
  end if;

  if (p_date + p_time) < date_trunc('minute', timezone('America/Sao_Paulo', now())) then
    return jsonb_build_object('ok', false, 'error', 'Esse horário já passou.');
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
  if length(v_phone) <> 11 then
    return jsonb_build_object('ok', false, 'error', 'Informe o DDD e os 9 números do WhatsApp.');
  end if;

  v_cpf := regexp_replace(coalesce(p_cpf, ''), '[^0-9]', '', 'g');
  if length(v_cpf) = 0 then
    v_cpf := null;
  elsif length(v_cpf) <> 11 then
    return jsonb_build_object('ok', false, 'error', 'O CPF precisa ter 11 números.');
  else
    v_cpf := substr(v_cpf, 1, 3) || '.' || substr(v_cpf, 4, 3) || '.' || substr(v_cpf, 7, 3) || '-' || substr(v_cpf, 10, 2);
  end if;

  if jsonb_typeof(p_items) is distinct from 'array' or jsonb_array_length(p_items) < 1 then
    return jsonb_build_object('ok', false, 'error', 'Escolha pelo menos um serviço.');
  end if;

  v_cursor := p_time;
  for v_item in select value from jsonb_array_elements(p_items)
  loop
    select * into v_service
    from public.services
    where id = (v_item->>'service_id')::uuid and owner_id = v_owner;

    if not found then
      return jsonb_build_object('ok', false, 'error', 'Serviço não encontrado.');
    end if;

    v_duration := v_service.duration_minutes;
    select coalesce(array_agg(se.employee_id), '{}'::uuid[])
      into v_staff
    from public.service_employees se
    where se.service_id = v_service.id;

    if coalesce(array_length(v_staff, 1), 0) = 0 and v_service.employee_id is not null then
      v_staff := array[v_service.employee_id];
    end if;

    if coalesce(array_length(v_staff, 1), 0) = 1 then
      v_employee := v_staff[1];
      if nullif(v_item->>'employee_id', '') is not null and (v_item->>'employee_id')::uuid is distinct from v_employee then
        return jsonb_build_object('ok', false, 'error', 'Este serviço é de outra profissional.');
      end if;
    elsif coalesce(array_length(v_staff, 1), 0) > 1 then
      if nullif(v_item->>'employee_id', '') is null or not ((v_item->>'employee_id')::uuid = any (v_staff)) then
        return jsonb_build_object('ok', false, 'error', 'Escolha uma das profissionais deste serviço.');
      end if;
      v_employee := (v_item->>'employee_id')::uuid;
    else
      v_employee := nullif(v_item->>'employee_id', '')::uuid;
    end if;

    if v_employee is not null and not exists (
      select 1 from public.employees where id = v_employee and owner_id = v_owner
    ) then
      return jsonb_build_object('ok', false, 'error', 'Profissional não encontrada.');
    end if;

    if exists (select 1 from public.employees where owner_id = v_owner) and v_employee is null then
      return jsonb_build_object('ok', false, 'error', 'Escolha a profissional.');
    end if;

    v_end := (v_cursor + (v_duration || ' minutes')::interval)::time;
    if v_cursor < v_opens or v_end > v_closes or v_end <= v_cursor then
      return jsonb_build_object('ok', false, 'error', 'Esses serviços juntos passam do expediente.');
    end if;

    v_plan := v_plan || jsonb_build_array(jsonb_build_object(
      'service_id', v_service.id,
      'name', v_service.name,
      'duration', v_duration,
      'employee_id', v_employee,
      'starts_at', to_char(v_cursor, 'HH24:MI')
    ));
    v_cursor := v_end;
  end loop;

  perform pg_advisory_xact_lock(hashtext(v_owner::text || p_date::text));

  for v_step in select value from jsonb_array_elements(v_plan)
  loop
    v_end := ((v_step->>'starts_at')::time + ((v_step->>'duration') || ' minutes')::interval)::time;
    if exists (
      select 1
      from public.service_appointments a
      where a.owner_id = v_owner
        and a.scheduled_at = p_date
        and (
          a.employee_id is null
          or nullif(v_step->>'employee_id', '') is null
          or a.employee_id = (v_step->>'employee_id')::uuid
        )
        and a.starts_at < v_end
        and (a.starts_at + (a.duration_minutes || ' minutes')::interval) > (v_step->>'starts_at')::time
    ) then
      return jsonb_build_object('ok', false, 'error', 'Um dos horários acabou de ser ocupado. Escolha outro.');
    end if;
  end loop;

  select c.id into v_client
  from public.clients c
  where c.owner_id = v_owner
    and regexp_replace(coalesce(c.phone, ''), '[^0-9]', '', 'g') = v_phone
  limit 1;

  if v_client is null then
    if v_cpf is not null and exists (select 1 from public.clients where owner_id = v_owner and cpf = v_cpf) then
      return jsonb_build_object('ok', false, 'error', 'Esse CPF já está cadastrado.');
    end if;
    insert into public.clients (owner_id, name, phone, listed, cpf)
    values (v_owner, trim(p_name), trim(p_phone), false, v_cpf)
    returning id into v_client;
  else
    if v_cpf is not null and exists (select 1 from public.clients where owner_id = v_owner and cpf = v_cpf and id <> v_client) then
      return jsonb_build_object('ok', false, 'error', 'Esse CPF já está cadastrado.');
    end if;
    update public.clients
    set name = trim(p_name),
        cpf = coalesce(v_cpf, cpf)
    where id = v_client;
  end if;

  for v_step in select value from jsonb_array_elements(v_plan)
  loop
    v_token := gen_random_uuid()::text;
    insert into public.service_appointments (
      owner_id, client_id, service_id, service_name, scheduled_at, starts_at, duration_minutes, employee_id, notes, public_token
    ) values (
      v_owner,
      v_client,
      (v_step->>'service_id')::uuid,
      v_step->>'name',
      p_date,
      (v_step->>'starts_at')::time,
      (v_step->>'duration')::integer,
      nullif(v_step->>'employee_id', '')::uuid,
      'Agendado pelo link da cliente',
      v_token
    )
    returning id into v_id;
    v_bookings := v_bookings || jsonb_build_array(jsonb_build_object(
      'id', v_id,
      'token', v_token,
      'service_name', v_step->>'name',
      'starts_at', v_step->>'starts_at'
    ));
  end loop;

  return jsonb_build_object('ok', true, 'bookings', v_bookings);
end;
$$;

revoke all on function public.public_book_chain(text, date, time, jsonb, text, text, text) from public;
grant execute on function public.public_book_chain(text, date, time, jsonb, text, text, text) to anon, authenticated;

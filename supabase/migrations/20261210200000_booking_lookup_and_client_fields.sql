-- E-mail da cliente, forma de pagamento, histórico de cancelamento
-- e consulta pública pelo telefone do próprio agendamento.

alter table public.clients
  add column if not exists email text;

alter table public.client_payments
  add column if not exists payment_method text;

alter table public.client_payments
  drop constraint if exists client_payments_method_length;

alter table public.client_payments
  add constraint client_payments_method_length
  check (payment_method is null or char_length(payment_method) <= 40);

create table if not exists public.appointment_cancellations (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users (id) on delete cascade,
  client_name text not null,
  phone text,
  service_name text not null,
  scheduled_at date not null,
  starts_at time not null,
  cancelled_at timestamptz not null default now()
);

create index if not exists appointment_cancellations_owner_idx
  on public.appointment_cancellations (owner_id, cancelled_at desc);

alter table public.appointment_cancellations enable row level security;

drop policy if exists appointment_cancellations_owner_select on public.appointment_cancellations;

create policy appointment_cancellations_owner_select
  on public.appointment_cancellations
  for select
  to authenticated
  using ((select auth.uid()) = owner_id);

revoke all on table public.appointment_cancellations from public, anon, authenticated;
grant select on table public.appointment_cancellations to authenticated;

create or replace function private.log_appointment_cancellation()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_name text;
  v_phone text;
begin
  select name, phone into v_name, v_phone
  from public.clients
  where id = old.client_id;

  insert into public.appointment_cancellations (
    owner_id, client_name, phone, service_name, scheduled_at, starts_at
  ) values (
    old.owner_id,
    coalesce(v_name, 'Cliente'),
    v_phone,
    old.service_name,
    old.scheduled_at,
    old.starts_at
  );
  return old;
end;
$$;

revoke all on function private.log_appointment_cancellation() from public, anon, authenticated;

drop trigger if exists log_appointment_cancellation on public.service_appointments;

create trigger log_appointment_cancellation
  before delete on public.service_appointments
  for each row execute function private.log_appointment_cancellation();

create or replace function public.public_my_bookings(p_slug text, p_phone text)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_owner uuid;
  v_phone text;
begin
  v_phone := regexp_replace(coalesce(p_phone, ''), '\D', '', 'g');
  if length(v_phone) < 10 then
    return '[]'::jsonb;
  end if;

  select owner_id into v_owner
  from public.salons
  where booking_slug = p_slug
  limit 1;

  if v_owner is null then
    return '[]'::jsonb;
  end if;

  return coalesce((
    select jsonb_agg(item order by item->>'scheduled_at', item->>'starts_at')
    from (
      select jsonb_build_object(
        'id', a.id,
        'service', a.service_name,
        'scheduled_at', a.scheduled_at,
        'starts_at', to_char(a.starts_at, 'HH24:MI'),
        'employee', e.name
      ) as item
      from public.service_appointments a
      join public.clients c on c.id = a.client_id and c.owner_id = v_owner
      left join public.employees e on e.id = a.employee_id and e.owner_id = v_owner
      where a.owner_id = v_owner
        and length(regexp_replace(coalesce(c.phone, ''), '\D', '', 'g')) >= 8
        and right(regexp_replace(coalesce(c.phone, ''), '\D', '', 'g'), 8) = right(v_phone, 8)
        and a.scheduled_at >= (timezone('America/Sao_Paulo', now()))::date
      order by a.scheduled_at, a.starts_at
    ) rows
  ), '[]'::jsonb);
end;
$$;

create or replace function public.public_cancel_booking(p_slug text, p_phone text, p_id uuid)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_owner uuid;
  v_phone text;
  v_deleted uuid;
begin
  v_phone := regexp_replace(coalesce(p_phone, ''), '\D', '', 'g');
  if length(v_phone) < 10 or p_id is null then
    return false;
  end if;

  select owner_id into v_owner
  from public.salons
  where booking_slug = p_slug
  limit 1;

  if v_owner is null then
    return false;
  end if;

  delete from public.service_appointments a
  using public.clients c
  where a.id = p_id
    and a.owner_id = v_owner
    and c.id = a.client_id
    and c.owner_id = v_owner
    and length(regexp_replace(coalesce(c.phone, ''), '\D', '', 'g')) >= 8
    and right(regexp_replace(coalesce(c.phone, ''), '\D', '', 'g'), 8) = right(v_phone, 8)
    and a.scheduled_at >= (timezone('America/Sao_Paulo', now()))::date
  returning a.id into v_deleted;

  return v_deleted is not null;
end;
$$;

revoke all on function public.public_my_bookings(text, text) from public;
revoke all on function public.public_cancel_booking(text, text, uuid) from public;
grant execute on function public.public_my_bookings(text, text) to anon, authenticated;
grant execute on function public.public_cancel_booking(text, text, uuid) to anon, authenticated;

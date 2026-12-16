-- Agendamentos de atendimentos (datas futuras ou de hoje em diante na Agenda).

create table if not exists public.service_appointments (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users (id) on delete cascade,
  client_id uuid not null references public.clients (id) on delete cascade,
  service_id uuid references public.services (id) on delete set null,
  service_name text not null,
  scheduled_at date not null,
  notes text not null default '',
  created_at timestamptz not null default now()
);

create index if not exists service_appointments_owner_scheduled_idx on public.service_appointments (owner_id, scheduled_at);
create index if not exists service_appointments_client_idx on public.service_appointments (client_id);

alter table public.service_appointments enable row level security;

drop policy if exists "owner manages appointments" on public.service_appointments;

create policy "owner manages appointments" on public.service_appointments
  for all to authenticated
  using (owner_id = (select auth.uid()))
  with check (owner_id = (select auth.uid()));

revoke all on public.service_appointments from anon;
grant select, insert, update, delete on public.service_appointments to authenticated;
create table if not exists public.employee_commissions (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users (id) on delete cascade,
  employee_id uuid not null references public.employees (id) on delete cascade,
  appointment_id uuid references public.service_appointments (id) on delete cascade,
  service_name text not null,
  base_amount numeric not null,
  percent numeric(5, 2) not null,
  amount numeric not null,
  earned_at date not null,
  created_at timestamptz not null default now()
);

create unique index if not exists employee_commissions_appointment_unique
  on public.employee_commissions (appointment_id)
  where appointment_id is not null;

alter table public.employee_commissions enable row level security;

drop policy if exists "owner manages employee commissions" on public.employee_commissions;
create policy "owner manages employee commissions" on public.employee_commissions
  for all to authenticated
  using (owner_id = (select auth.uid()))
  with check (owner_id = (select auth.uid()));

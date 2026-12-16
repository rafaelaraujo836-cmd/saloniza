create table if not exists public.recurring_expenses (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users (id) on delete cascade,
  name text not null,
  amount numeric(12, 2) not null check (amount >= 0),
  due_day int not null check (due_day >= 1 and due_day <= 31),
  starts_at date not null,
  created_at timestamptz not null default now()
);

create index if not exists recurring_expenses_owner_idx on public.recurring_expenses (owner_id);

alter table public.recurring_expenses enable row level security;

drop policy if exists "owner manages recurring expenses" on public.recurring_expenses;

create policy "owner manages recurring expenses" on public.recurring_expenses
  for all to authenticated
  using (owner_id = (select auth.uid()))
  with check (owner_id = (select auth.uid()));

revoke all on public.recurring_expenses from anon;
grant select, insert, update, delete on public.recurring_expenses to authenticated;
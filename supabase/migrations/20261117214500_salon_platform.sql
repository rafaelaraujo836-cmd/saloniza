-- Plataforma do salão
-- Cole este arquivo no SQL Editor do Supabase e execute uma vez.

create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

create table if not exists public.salons (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null unique references auth.users (id) on delete cascade,
  name text not null default 'Meu salão',
  document_type text check (document_type in ('cpf', 'cnpj')),
  document text,
  whatsapp text,
  logo_url text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.employees (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users (id) on delete cascade,
  name text not null,
  cpf text not null,
  phone text not null,
  salary numeric(12, 2) not null default 0 check (salary >= 0),
  tag text,
  photo_url text,
  created_at timestamptz not null default now(),
  unique (owner_id, cpf)
);

create table if not exists public.clients (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users (id) on delete cascade,
  name text not null,
  cpf text,
  phone text,
  tag text,
  photo_url text,
  created_at timestamptz not null default now()
);

create unique index if not exists clients_owner_cpf_unique
  on public.clients (owner_id, cpf)
  where cpf is not null and cpf <> '';

create table if not exists public.services (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users (id) on delete cascade,
  name text not null,
  photo_url text,
  price numeric(12, 2) not null check (price >= 0),
  duration_minutes integer not null check (duration_minutes > 0),
  employee_id uuid references public.employees (id) on delete set null,
  created_at timestamptz not null default now()
);

create table if not exists public.client_payments (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users (id) on delete cascade,
  client_id uuid not null references public.clients (id) on delete cascade,
  service_id uuid references public.services (id) on delete set null,
  service_name text not null,
  amount numeric(12, 2) not null check (amount >= 0),
  paid_at date not null default current_date,
  created_at timestamptz not null default now()
);

create table if not exists public.expenses (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users (id) on delete cascade,
  name text not null,
  amount numeric(12, 2) not null check (amount >= 0),
  spent_at date not null default current_date,
  created_at timestamptz not null default now()
);

create index if not exists employees_owner_idx on public.employees (owner_id);
create index if not exists clients_owner_idx on public.clients (owner_id);
create index if not exists services_owner_idx on public.services (owner_id);
create index if not exists services_employee_idx on public.services (employee_id);
create index if not exists payments_owner_paid_idx on public.client_payments (owner_id, paid_at desc);
create index if not exists payments_client_idx on public.client_payments (client_id, created_at desc);
create index if not exists expenses_owner_spent_idx on public.expenses (owner_id, spent_at desc);

alter table public.salons enable row level security;
alter table public.employees enable row level security;
alter table public.clients enable row level security;
alter table public.services enable row level security;
alter table public.client_payments enable row level security;
alter table public.expenses enable row level security;

drop policy if exists "owner manages salon" on public.salons;
drop policy if exists "owner manages employees" on public.employees;
drop policy if exists "owner manages clients" on public.clients;
drop policy if exists "owner manages services" on public.services;
drop policy if exists "owner manages payments" on public.client_payments;
drop policy if exists "owner manages expenses" on public.expenses;

create policy "owner manages salon" on public.salons
  for all to authenticated
  using (owner_id = (select auth.uid()))
  with check (owner_id = (select auth.uid()));

create policy "owner manages employees" on public.employees
  for all to authenticated
  using (owner_id = (select auth.uid()))
  with check (owner_id = (select auth.uid()));

create policy "owner manages clients" on public.clients
  for all to authenticated
  using (owner_id = (select auth.uid()))
  with check (owner_id = (select auth.uid()));

create policy "owner manages services" on public.services
  for all to authenticated
  using (owner_id = (select auth.uid()))
  with check (owner_id = (select auth.uid()));

create policy "owner manages payments" on public.client_payments
  for all to authenticated
  using (owner_id = (select auth.uid()))
  with check (owner_id = (select auth.uid()));

create policy "owner manages expenses" on public.expenses
  for all to authenticated
  using (owner_id = (select auth.uid()))
  with check (owner_id = (select auth.uid()));

revoke all on public.salons from anon;
revoke all on public.employees from anon;
revoke all on public.clients from anon;
revoke all on public.services from anon;
revoke all on public.client_payments from anon;
revoke all on public.expenses from anon;

grant select, insert, update, delete on public.salons to authenticated;
grant select, insert, update, delete on public.employees to authenticated;
grant select, insert, update, delete on public.clients to authenticated;
grant select, insert, update, delete on public.services to authenticated;
grant select, insert, update, delete on public.client_payments to authenticated;
grant select, insert, update, delete on public.expenses to authenticated;

create or replace function private.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.salons (owner_id, name)
  values (new.id, 'Meu salão');
  return new;
end;
$$;

revoke all on function private.handle_new_user() from public, anon, authenticated;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function private.handle_new_user();

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'salon-media',
  'salon-media',
  true,
  5242880,
  array['image/jpeg', 'image/png', 'image/webp', 'image/gif']
)
on conflict (id) do update
set public = excluded.public,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "salon media public read" on storage.objects;
drop policy if exists "salon media insert own" on storage.objects;
drop policy if exists "salon media update own" on storage.objects;
drop policy if exists "salon media delete own" on storage.objects;

create policy "salon media public read" on storage.objects
  for select to public
  using (bucket_id = 'salon-media');

create policy "salon media insert own" on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'salon-media'
    and (storage.foldername(name))[1] = (select auth.uid()::text)
  );

create policy "salon media update own" on storage.objects
  for update to authenticated
  using (
    bucket_id = 'salon-media'
    and (storage.foldername(name))[1] = (select auth.uid()::text)
  )
  with check (
    bucket_id = 'salon-media'
    and (storage.foldername(name))[1] = (select auth.uid()::text)
  );

create policy "salon media delete own" on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'salon-media'
    and (storage.foldername(name))[1] = (select auth.uid()::text)
  );

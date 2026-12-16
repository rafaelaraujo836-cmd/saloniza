-- Galeria antes e depois (fotos de clientes para comparação).

create table if not exists public.before_after_cases (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users (id) on delete cascade,
  client_id uuid not null references public.clients (id) on delete cascade,
  title text not null default '',
  tag text,
  notes text not null default '',
  before_photo_url text not null,
  after_photo_url text not null,
  captured_at date not null default current_date,
  created_at timestamptz not null default now()
);

create index if not exists before_after_cases_owner_captured_idx on public.before_after_cases (owner_id, captured_at desc);
create index if not exists before_after_cases_client_idx on public.before_after_cases (client_id);

alter table public.before_after_cases enable row level security;

drop policy if exists "owner manages before after" on public.before_after_cases;

create policy "owner manages before after" on public.before_after_cases
  for all to authenticated
  using (owner_id = (select auth.uid()))
  with check (owner_id = (select auth.uid()));

revoke all on public.before_after_cases from anon;
grant select, insert, update, delete on public.before_after_cases to authenticated;
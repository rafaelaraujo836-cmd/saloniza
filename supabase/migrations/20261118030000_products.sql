-- Produtos do salão: estoque, vendas e custo de entrada.

create table if not exists public.products (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users (id) on delete cascade,
  name text not null,
  description text not null default '',
  photo_url text,
  quantity integer not null default 0 check (quantity >= 0),
  cost_price numeric(12, 2) not null check (cost_price >= 0),
  sale_price numeric(12, 2) not null check (sale_price >= 0),
  count_cost boolean not null default false,
  count_revenue boolean not null default false,
  count_profit boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists public.product_stock_entries (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users (id) on delete cascade,
  product_id uuid not null references public.products (id) on delete cascade,
  quantity integer not null check (quantity > 0),
  unit_cost numeric(12, 2) not null check (unit_cost >= 0),
  entered_at date not null default current_date,
  created_at timestamptz not null default now()
);

create table if not exists public.product_sales (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users (id) on delete cascade,
  product_id uuid not null references public.products (id) on delete cascade,
  quantity integer not null check (quantity > 0),
  unit_cost numeric(12, 2) not null check (unit_cost >= 0),
  unit_price numeric(12, 2) not null check (unit_price >= 0),
  sold_at date not null default current_date,
  created_at timestamptz not null default now()
);

create index if not exists products_owner_idx on public.products (owner_id);
create index if not exists product_stock_owner_entered_idx on public.product_stock_entries (owner_id, entered_at desc);
create index if not exists product_stock_product_idx on public.product_stock_entries (product_id);
create index if not exists product_sales_owner_sold_idx on public.product_sales (owner_id, sold_at desc);
create index if not exists product_sales_product_idx on public.product_sales (product_id);

alter table public.products enable row level security;
alter table public.product_stock_entries enable row level security;
alter table public.product_sales enable row level security;

drop policy if exists "owner manages products" on public.products;
drop policy if exists "owner manages product stock" on public.product_stock_entries;
drop policy if exists "owner manages product sales" on public.product_sales;

create policy "owner manages products" on public.products
  for all to authenticated
  using (owner_id = (select auth.uid()))
  with check (owner_id = (select auth.uid()));

create policy "owner manages product stock" on public.product_stock_entries
  for all to authenticated
  using (owner_id = (select auth.uid()))
  with check (owner_id = (select auth.uid()));

create policy "owner manages product sales" on public.product_sales
  for all to authenticated
  using (owner_id = (select auth.uid()))
  with check (owner_id = (select auth.uid()));

revoke all on public.products from anon;
revoke all on public.product_stock_entries from anon;
revoke all on public.product_sales from anon;

grant select, insert, update, delete on public.products to authenticated;
grant select, insert, update, delete on public.product_stock_entries to authenticated;
grant select, insert, update, delete on public.product_sales to authenticated;

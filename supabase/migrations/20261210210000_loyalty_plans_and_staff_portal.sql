-- Meta de fidelidade no salão, planos mensais e acesso externo da equipe.

alter table public.salons
  add column if not exists loyalty_goal integer not null default 10;

alter table public.salons
  drop constraint if exists salons_loyalty_goal_range;

alter table public.salons
  add constraint salons_loyalty_goal_range check (loyalty_goal between 2 and 50);

create table if not exists public.service_plans (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users (id) on delete cascade,
  name text not null,
  service_id uuid references public.services (id) on delete set null,
  service_name text not null,
  visits_per_month integer not null check (visits_per_month between 1 and 31),
  price numeric(12, 2) not null default 0 check (price >= 0),
  created_at timestamptz not null default now()
);

create index if not exists service_plans_owner_idx on public.service_plans (owner_id);

create table if not exists public.client_plans (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users (id) on delete cascade,
  client_id uuid not null references public.clients (id) on delete cascade,
  plan_id uuid not null references public.service_plans (id) on delete cascade,
  started_at date not null default current_date,
  created_at timestamptz not null default now(),
  unique (client_id, plan_id)
);

create index if not exists client_plans_owner_idx on public.client_plans (owner_id, client_id);

alter table public.service_plans enable row level security;
alter table public.client_plans enable row level security;

drop policy if exists service_plans_owner on public.service_plans;
create policy service_plans_owner on public.service_plans
  for all to authenticated
  using ((select auth.uid()) = owner_id)
  with check ((select auth.uid()) = owner_id);

drop policy if exists client_plans_owner on public.client_plans;
create policy client_plans_owner on public.client_plans
  for all to authenticated
  using ((select auth.uid()) = owner_id)
  with check ((select auth.uid()) = owner_id);

revoke all on table public.service_plans from public, anon;
revoke all on table public.client_plans from public, anon;
grant select, insert, update, delete on table public.service_plans to authenticated;
grant select, insert, update, delete on table public.client_plans to authenticated;

alter table public.employees
  add column if not exists email text,
  add column if not exists portal_slug text,
  add column if not exists auth_user_id uuid references auth.users (id) on delete set null;

update public.employees
set portal_slug = substr(replace(gen_random_uuid()::text, '-', ''), 1, 16)
where portal_slug is null or portal_slug = '';

alter table public.employees
  alter column portal_slug set not null;

create unique index if not exists employees_portal_slug_unique on public.employees (portal_slug);
create unique index if not exists employees_auth_user_unique on public.employees (auth_user_id) where auth_user_id is not null;
create unique index if not exists employees_email_unique on public.employees (lower(email)) where email is not null and email <> '';

create or replace function private.set_employee_portal_slug()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.portal_slug is null or new.portal_slug = '' then
    new.portal_slug := substr(replace(gen_random_uuid()::text, '-', ''), 1, 16);
  end if;
  if new.email is not null then
    new.email := lower(trim(new.email));
    if new.email = '' then
      new.email := null;
    end if;
  end if;
  return new;
end;
$$;

revoke all on function private.set_employee_portal_slug() from public, anon, authenticated;

drop trigger if exists set_employee_portal_slug on public.employees;
create trigger set_employee_portal_slug
  before insert on public.employees
  for each row execute function private.set_employee_portal_slug();

create or replace function private.protect_employee_portal()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if old.portal_slug is not null then
    new.portal_slug := old.portal_slug;
  end if;
  if new.email is not null then
    new.email := lower(trim(new.email));
    if new.email = '' then
      new.email := null;
    end if;
  end if;
  if new.email is distinct from old.email and current_setting('app.employee_claim', true) is distinct from '1' then
    new.auth_user_id := null;
  elsif current_setting('app.employee_claim', true) is distinct from '1' then
    new.auth_user_id := old.auth_user_id;
  end if;
  return new;
end;
$$;

revoke all on function private.protect_employee_portal() from public, anon, authenticated;

drop trigger if exists protect_employee_portal on public.employees;
create trigger protect_employee_portal
  before update on public.employees
  for each row execute function private.protect_employee_portal();

create or replace function private.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if exists (
    select 1 from public.platform_admins
    where lower(email) = lower(new.email)
  ) then
    return new;
  end if;

  if coalesce(new.raw_user_meta_data->>'portal_slug', '') <> ''
     and exists (
       select 1 from public.employees
       where portal_slug = new.raw_user_meta_data->>'portal_slug'
         and lower(email) = lower(new.email)
     ) then
    return new;
  end if;

  insert into public.salons (owner_id, name)
  values (new.id, 'Meu salão');
  return new;
end;
$$;

revoke all on function private.handle_new_user() from public, anon, authenticated;

create or replace function public.staff_portal_intro(p_slug text)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select jsonb_build_object(
    'name', e.name,
    'salon', s.name,
    'has_email', e.email is not null
  )
  from public.employees e
  join public.salons s on s.owner_id = e.owner_id
  where e.portal_slug = p_slug
  limit 1;
$$;

create or replace function public.staff_portal_claim(p_slug text)
returns boolean
language plpgsql
security definer
set search_path = public, auth
as $$
declare
  v_email text;
  v_id uuid;
  v_auth uuid;
begin
  if auth.uid() is null then
    return false;
  end if;

  select email into v_email from auth.users where id = auth.uid();
  select id, auth_user_id into v_id, v_auth
  from public.employees
  where portal_slug = p_slug
    and lower(email) = lower(coalesce(v_email, ''))
  limit 1;

  if v_id is null then
    return false;
  end if;
  if v_auth is not null and v_auth <> auth.uid() then
    return false;
  end if;

  perform set_config('app.employee_claim', '1', true);
  update public.employees
  set auth_user_id = auth.uid()
  where id = v_id;

  delete from public.salons s
  where s.owner_id = auth.uid()
    and s.name = 'Meu salão'
    and not exists (select 1 from public.employees e where e.owner_id = s.owner_id)
    and not exists (select 1 from public.clients c where c.owner_id = s.owner_id)
    and not exists (select 1 from public.services sv where sv.owner_id = s.owner_id)
    and not exists (select 1 from public.service_appointments a where a.owner_id = s.owner_id);

  return true;
end;
$$;

create or replace function public.staff_portal_home()
returns text
language sql
stable
security definer
set search_path = public
as $$
  select case
    when exists (select 1 from public.salons where owner_id = (select auth.uid())) then null
    else (select portal_slug from public.employees where auth_user_id = (select auth.uid()) limit 1)
  end;
$$;

create or replace function public.staff_portal_board()
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_employee public.employees%rowtype;
  v_salon text;
begin
  if auth.uid() is null then
    return null;
  end if;

  select * into v_employee
  from public.employees
  where auth_user_id = (select auth.uid())
  limit 1;

  if not found then
    return null;
  end if;

  select name into v_salon from public.salons where owner_id = v_employee.owner_id limit 1;

  return jsonb_build_object(
    'name', v_employee.name,
    'salon', coalesce(v_salon, ''),
    'appointments', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', a.id,
        'service', a.service_name,
        'date', a.scheduled_at,
        'time', to_char(a.starts_at, 'HH24:MI'),
        'duration', a.duration_minutes,
        'client', c.name,
        'phone', c.phone
      ) order by a.scheduled_at, a.starts_at)
      from public.service_appointments a
      join public.clients c on c.id = a.client_id
      where a.employee_id = v_employee.id
        and a.owner_id = v_employee.owner_id
        and a.scheduled_at >= (timezone('America/Sao_Paulo', now()))::date - 14
    ), '[]'::jsonb),
    'commissions', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', m.id,
        'service', m.service_name,
        'date', m.earned_at,
        'amount', m.amount
      ) order by m.earned_at desc)
      from public.employee_commissions m
      where m.employee_id = v_employee.id
        and m.owner_id = v_employee.owner_id
        and m.earned_at >= (timezone('America/Sao_Paulo', now()))::date - 365
    ), '[]'::jsonb)
  );
end;
$$;

revoke all on function public.staff_portal_intro(text) from public;
revoke all on function public.staff_portal_claim(text) from public;
revoke all on function public.staff_portal_home() from public;
revoke all on function public.staff_portal_board() from public;
grant execute on function public.staff_portal_intro(text) to anon, authenticated;
grant execute on function public.staff_portal_claim(text) to authenticated;
grant execute on function public.staff_portal_home() to authenticated;
grant execute on function public.staff_portal_board() to authenticated;

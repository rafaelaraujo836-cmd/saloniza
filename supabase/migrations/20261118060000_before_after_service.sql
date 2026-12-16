-- Serviço feito (catálogo) na galeria antes/depois.

alter table public.before_after_cases
  add column if not exists service_id uuid references public.services (id) on delete set null;

alter table public.before_after_cases
  add column if not exists service_name text not null default '';

update public.before_after_cases
set service_name = coalesce(nullif(tag, ''), nullif(title, ''), service_name)
where service_name = '' and (coalesce(tag, '') <> '' or coalesce(title, '') <> '');

create index if not exists before_after_cases_service_idx on public.before_after_cases (service_id);
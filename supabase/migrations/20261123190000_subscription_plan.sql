alter table public.salons
  add column if not exists subscription_plan text not null default 'starter';

alter table public.salons
  drop constraint if exists salons_subscription_plan_check;

alter table public.salons
  add constraint salons_subscription_plan_check
  check (subscription_plan in ('starter', 'professional', 'business'));

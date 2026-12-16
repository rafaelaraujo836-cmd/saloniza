alter table public.salons
  add column if not exists theme text not null default 'light';

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'salons_theme_check'
      and conrelid = 'public.salons'::regclass
  ) then
    alter table public.salons
      add constraint salons_theme_check check (theme in ('light', 'dark'));
  end if;
end $$;

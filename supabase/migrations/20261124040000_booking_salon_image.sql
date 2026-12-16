create or replace function public.public_booking_catalog(p_slug text)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  result jsonb;
begin
  select jsonb_build_object(
    'name', s.name,
    'logo_url', s.logo_url,
    'cover_url', s.cover_url,
    'enabled', s.booking_enabled,
    'opens_at', to_char(s.opens_at, 'HH24:MI'),
    'closes_at', to_char(s.closes_at, 'HH24:MI'),
    'open_days', s.open_days,
    'day_hours', coalesce(s.day_hours, '[]'::jsonb),
    'services', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', sv.id,
        'name', sv.name,
        'price', sv.price,
        'duration_minutes', sv.duration_minutes,
        'employee_ids', coalesce(to_jsonb(staff.ids), '[]'::jsonb),
        'employee_id', case when coalesce(cardinality(staff.ids), 0) = 1 then staff.ids[1] else null end,
        'employee_name', case when coalesce(cardinality(staff.ids), 0) = 1 then (
          select e.name from public.employees e where e.id = staff.ids[1]
        ) else null end
      ) order by sv.name)
      from public.services sv
      left join lateral (
        select array_agg(se.employee_id order by e.name) as ids
        from public.service_employees se
        join public.employees e on e.id = se.employee_id
        where se.service_id = sv.id
      ) staff on true
      where sv.owner_id = s.owner_id
    ), '[]'::jsonb),
    'employees', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', e.id,
        'name', e.name
      ) order by e.name)
      from public.employees e
      where e.owner_id = s.owner_id
    ), '[]'::jsonb)
  )
  into result
  from public.salons s
  where s.booking_slug = p_slug;

  return result;
end;
$$;

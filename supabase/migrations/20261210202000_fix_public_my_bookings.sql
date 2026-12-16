create or replace function public.public_my_bookings(p_slug text, p_phone text)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_owner uuid;
  v_phone text;
begin
  v_phone := regexp_replace(coalesce(p_phone, ''), '\D', '', 'g');
  if length(v_phone) < 10 then
    return '[]'::jsonb;
  end if;

  select owner_id into v_owner
  from public.salons
  where booking_slug = p_slug
  limit 1;

  if v_owner is null then
    return '[]'::jsonb;
  end if;

  return coalesce((
    select jsonb_agg(item order by item->>'scheduled_at', item->>'starts_at')
    from (
      select jsonb_build_object(
        'id', a.id,
        'service', a.service_name,
        'scheduled_at', a.scheduled_at,
        'starts_at', to_char(a.starts_at, 'HH24:MI'),
        'employee', e.name
      ) as item
      from public.service_appointments a
      join public.clients c on c.id = a.client_id and c.owner_id = v_owner
      left join public.employees e on e.id = a.employee_id and e.owner_id = v_owner
      where a.owner_id = v_owner
        and length(regexp_replace(coalesce(c.phone, ''), '\D', '', 'g')) >= 8
        and right(regexp_replace(coalesce(c.phone, ''), '\D', '', 'g'), 8) = right(v_phone, 8)
        and a.scheduled_at >= (timezone('America/Sao_Paulo', now()))::date
      order by a.scheduled_at, a.starts_at
    ) rows
  ), '[]'::jsonb);
end;
$$;

notify pgrst, 'reload schema';

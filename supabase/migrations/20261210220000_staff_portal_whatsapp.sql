create or replace function public.staff_portal_board()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_employee public.employees%rowtype;
  v_salon text;
  v_message text;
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

  select s.name, s.whatsapp_booking_message
  into v_salon, v_message
  from public.salons s
  where s.owner_id = v_employee.owner_id
  limit 1;

  return jsonb_build_object(
    'name', v_employee.name,
    'salon', coalesce(v_salon, ''),
    'message', v_message,
    'appointments', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', a.id,
        'service', a.service_name,
        'date', a.scheduled_at,
        'time', to_char(a.starts_at, 'HH24:MI'),
        'duration', a.duration_minutes,
        'client', c.name,
        'phone', c.phone,
        'price', sv.price,
        'upcoming', a.scheduled_at >= (timezone('America/Sao_Paulo', now()))::date
      ) order by a.scheduled_at, a.starts_at)
      from public.service_appointments a
      join public.clients c on c.id = a.client_id
      left join public.services sv on sv.id = a.service_id and sv.owner_id = v_employee.owner_id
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

revoke all on function public.staff_portal_board() from public, anon;
grant execute on function public.staff_portal_board() to authenticated;

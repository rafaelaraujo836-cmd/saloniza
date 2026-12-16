create or replace function public.whatsapp_message_parts(
  p_template text,
  p_nome text,
  p_salao text,
  p_telefone text,
  p_servico text,
  p_data text,
  p_horario text,
  p_valor text,
  p_profissional text
)
returns table(body text, params jsonb)
language plpgsql
stable
set search_path = public
as $$
declare
  v_default text := E'Olá {nome}! 😊\n\nSeu agendamento no {salao} está confirmado!\n\n📅 Data: {data}\n🕐 Horário: {horario}\n✂️ Serviço: {servico}\n💰 Valor: {valor}\n📱 WhatsApp: {telefone}\n👩‍💼 Profissional: {profissional}';
  v_old text := E'Olá, {cliente}!\nSeu agendamento está confirmado.\nServiço: {servico}\nData: {data}\nValor: {valor}\nTelefone: {telefone}';
  v_text text;
  v_body text;
  v_keys text[] := array[]::text[];
  v_key text;
  v_token text;
  v_index int;
  v_params jsonb := '[]'::jsonb;
  v_value text;
begin
  v_text := nullif(trim(coalesce(p_template, '')), '');
  if v_text is null or v_text = v_old then
    v_text := v_default;
  end if;
  v_body := v_text;
  for v_token in
    select m[1]
    from regexp_matches(v_text, '\{(nome|cliente|salao|telefone|servico|data|horario|valor|profissional)\}', 'g') as m
  loop
    v_key := case when v_token = 'cliente' then 'nome' else v_token end;
    v_index := array_position(v_keys, v_key);
    if v_index is null then
      v_keys := array_append(v_keys, v_key);
    end if;
  end loop;
  v_body := replace(v_body, '{nome}', coalesce(p_nome, ''));
  v_body := replace(v_body, '{cliente}', coalesce(p_nome, ''));
  v_body := replace(v_body, '{salao}', coalesce(p_salao, ''));
  v_body := replace(v_body, '{telefone}', coalesce(p_telefone, ''));
  v_body := replace(v_body, '{servico}', coalesce(p_servico, ''));
  v_body := replace(v_body, '{data}', coalesce(p_data, ''));
  v_body := replace(v_body, '{horario}', coalesce(p_horario, ''));
  v_body := replace(v_body, '{valor}', coalesce(p_valor, ''));
  v_body := replace(v_body, '{profissional}', coalesce(p_profissional, ''));
  foreach v_key in array v_keys loop
    v_value := case v_key
      when 'nome' then coalesce(p_nome, '')
      when 'salao' then coalesce(p_salao, '')
      when 'telefone' then coalesce(p_telefone, '')
      when 'servico' then coalesce(p_servico, '')
      when 'data' then coalesce(p_data, '')
      when 'horario' then coalesce(p_horario, '')
      when 'valor' then coalesce(p_valor, '')
      when 'profissional' then coalesce(p_profissional, '')
      else ''
    end;
    v_params := v_params || jsonb_build_array(jsonb_build_object('type', 'text', 'text', v_value));
  end loop;
  body := v_body;
  params := v_params;
  return next;
end;
$$;

revoke all on function public.whatsapp_message_parts(text, text, text, text, text, text, text, text, text) from public, anon, authenticated;

create or replace function public.queue_appointment_whatsapp()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_enabled boolean;
  v_phone text;
  v_salon text;
  v_message text;
  v_reminder_template text;
  v_employee text;
  v_nome text;
  v_valor text;
  v_price numeric;
  v_data text;
  v_horario text;
  v_start timestamptz;
  v_body text;
  v_params jsonb;
begin
  if tg_op = 'UPDATE'
     and new.scheduled_at is not distinct from old.scheduled_at
     and new.starts_at is not distinct from old.starts_at
     and new.service_name is not distinct from old.service_name
     and new.employee_id is not distinct from old.employee_id
     and new.client_id is not distinct from old.client_id then
    return new;
  end if;

  select s.whatsapp_notify_enabled, s.name, s.whatsapp_booking_message, s.whatsapp_reminder_template
    into v_enabled, v_salon, v_message, v_reminder_template
  from public.salons s
  where s.owner_id = new.owner_id;

  if not coalesce(v_enabled, false) then
    return new;
  end if;

  select c.name, regexp_replace(coalesce(c.phone, ''), '[^0-9]', '', 'g')
    into v_nome, v_phone
  from public.clients c
  where c.id = new.client_id;

  if v_phone is null or length(v_phone) < 10 then
    return new;
  end if;
  if length(v_phone) in (10, 11) then
    v_phone := '55' || v_phone;
  end if;

  select coalesce(e.name, 'A definir')
    into v_employee
  from public.employees e
  where e.id = new.employee_id;
  v_employee := coalesce(v_employee, 'A definir');

  select sv.price into v_price
  from public.services sv
  where sv.id = new.service_id;
  v_valor := 'R$ ' || replace(to_char(coalesce(v_price, 0), 'FM999990.00'), '.', ',');
  v_data := to_char(new.scheduled_at, 'DD/MM/YYYY');
  v_horario := to_char(new.starts_at, 'HH24:MI');
  v_start := (new.scheduled_at + new.starts_at) at time zone 'America/Sao_Paulo';

  select part.body, part.params
    into v_body, v_params
  from public.whatsapp_message_parts(
    v_message,
    coalesce(nullif(trim(v_nome), ''), 'Cliente'),
    coalesce(v_salon, 'Salão'),
    v_phone,
    coalesce(new.service_name, ''),
    v_data,
    v_horario,
    v_valor,
    v_employee
  ) as part;

  delete from public.whatsapp_messages
  where appointment_id = new.id and sent_at is null;

  insert into public.whatsapp_messages (owner_id, appointment_id, client_phone, kind, body, template_params, send_at)
  values (new.owner_id, new.id, v_phone, 'confirmation', v_body, coalesce(v_params, '[]'::jsonb), now());

  if nullif(trim(coalesce(v_reminder_template, '')), '') is not null and v_start - interval '1 hour' > now() then
    insert into public.whatsapp_messages (owner_id, appointment_id, client_phone, kind, body, template_params, send_at)
    values (
      new.owner_id,
      new.id,
      v_phone,
      'reminder',
      'Lembrete: seu horário é daqui a 1 hora.' || E'\n' || v_body,
      coalesce(v_params, '[]'::jsonb),
      v_start - interval '1 hour'
    );
  end if;

  perform public.dispatch_whatsapp_due();
  return new;
end;
$$;

revoke all on function public.queue_appointment_whatsapp() from public, anon, authenticated;

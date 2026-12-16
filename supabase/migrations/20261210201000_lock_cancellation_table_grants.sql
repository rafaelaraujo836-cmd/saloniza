revoke truncate, trigger, references on table public.appointment_cancellations from authenticated, anon, public;

select public.public_my_bookings('no-such-slug', '11999999999') as bookings;

select column_name, is_nullable
from information_schema.columns
where table_schema = 'public'
  and (
    (table_name = 'clients' and column_name = 'email')
    or (table_name = 'client_payments' and column_name = 'payment_method')
    or (table_name = 'service_appointments' and column_name = 'starts_at')
  );

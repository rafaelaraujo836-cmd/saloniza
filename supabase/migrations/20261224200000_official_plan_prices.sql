-- Preços oficiais confirmados para o lançamento. Não altera histórico de pagamentos.
update public.platform_plans set price = 59.90 where id = 'starter';
update public.platform_plans set price = 79.90 where id = 'professional';
update public.platform_plans set price = 129.90 where id = 'business';

-- Funções de cobrança e indicação paga deixam de ser executáveis pela chave anônima.
-- O servidor usa a chave de serviço. O titular autenticado continua podendo gravar a assinatura pendente da própria conta.

revoke all on function public.asaas_apply_notice(text, text, text, text, text, text, numeric, date) from public, anon, authenticated;
revoke all on function public.referral_pending_rewards(text) from public, anon, authenticated;
revoke all on function public.referral_mark_reward(text, uuid, text) from public, anon, authenticated;
revoke all on function public.asaas_save_pending(text, uuid, text, text, text) from public, anon;

grant execute on function public.asaas_apply_notice(text, text, text, text, text, text, numeric, date) to service_role;
grant execute on function public.referral_pending_rewards(text) to service_role;
grant execute on function public.referral_mark_reward(text, uuid, text) to service_role;
grant execute on function public.asaas_save_pending(text, uuid, text, text, text) to authenticated, service_role;

-- A gratuidade fica vinculada à cobrança, mas só conta quando essa cobrança é confirmada.

create or replace function public.referral_pending_rewards(p_token text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
begin
  perform public.asaas_require(p_token);
  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'reward_id', r.id,
      'subscription_id', s.asaas_subscription_id
    ) order by r.earned_at)
    from public.referral_rewards r
    join public.salons s on s.id = r.salon_id
    where r.applied_at is null
      and r.asaas_payment_id is null
      and coalesce(s.asaas_subscription_id, '') <> ''
  ), '[]'::jsonb);
end;
$$;

create or replace function public.referral_mark_reward(p_token text, p_reward_id uuid, p_payment_id text)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  perform public.asaas_require(p_token);
  if coalesce(p_payment_id, '') = '' then
    return;
  end if;
  update public.referral_rewards
  set asaas_payment_id = p_payment_id
  where id = p_reward_id
    and applied_at is null
    and (asaas_payment_id is null or asaas_payment_id = p_payment_id);
end;
$$;

revoke all on function public.referral_pending_rewards(text) from public;
revoke all on function public.referral_mark_reward(text, uuid, text) from public;
grant execute on function public.referral_pending_rewards(text) to anon, authenticated;
grant execute on function public.referral_mark_reward(text, uuid, text) to anon, authenticated;

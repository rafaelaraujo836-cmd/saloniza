export function checkoutDestination(plan: string | null) {
  return plan === "starter" || plan === "business" || plan === "professional"
    ? "/app?secao=subscription&plano=" + plan
    : "/app"
}

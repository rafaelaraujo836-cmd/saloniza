export function checkoutDestination(plan: string | null) {
  return plan === "starter" || plan === "business" || plan === "professional"
    ? "/app?secao=subscription&plano=" + plan
    : "/app"
}

export function hasBillingDocument(value?: string | null) {
  const digits = value?.replace(/\D/g, "") ?? ""
  return digits.length === 11 || digits.length === 14
}

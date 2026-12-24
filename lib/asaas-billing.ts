import { hasBillingDocument } from "@/lib/checkout-intent"
import type { SupabaseClient } from "@supabase/supabase-js"
import { AsaasRequestError, asaasConfig, asaasReadyMessage, asaasRequest, isPaidStatus, paymentRows, type AsaasPayment } from "@/lib/asaas"
import { classifyBillingNotice, type BillingNoticeKind } from "@/lib/billing-guard"
import { PREVIEW_PRODUCTION_DATABASE_MESSAGE, previewPointsAtProduction } from "@/lib/preview-database"
import type { SubscriptionPlanId } from "@/lib/subscription-plans"

type BillingSalon = {
  id: string
  name: string
  document: string | null
  whatsapp: string | null
  trial_ends_at: string | null
  subscription_plan: string
  subscription_active: boolean | null
  asaas_customer_id: string | null
  asaas_subscription_id: string | null
  asaas_pending_subscription_id: string | null
  asaas_pending_plan: string | null
}

export type CheckoutResult = { url: string } | { already: true } | { paid: true }

const PLANS = new Set<SubscriptionPlanId>(["starter", "professional", "business"])

function saoPauloDate(value: string | Date = new Date()) {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(new Date(value))
}

function digits(value: string | null) {
  return (value || "").replace(/\D/g, "")
}

function phoneForAsaas(value: string | null) {
  let phone = digits(value)
  if (phone.startsWith("55") && phone.length > 11) phone = phone.slice(2)
  return phone.length >= 10 && phone.length <= 11 ? phone : ""
}

function planPrice(catalog: unknown, plan: SubscriptionPlanId) {
  const rows = Array.isArray(catalog) ? catalog : []
  const found = rows.find((item) => item && typeof item === "object" && (item as { id?: unknown }).id === plan) as { price?: unknown } | undefined
  const listed = Number(found?.price)
  if (Number.isFinite(listed) && listed > 0) return Math.round(listed * 100) / 100
  throw new Error("Oferta indisponível. Atualize a página.")
}

function planName(catalog: unknown, plan: SubscriptionPlanId) {
  const rows = Array.isArray(catalog) ? catalog : []
  const found = rows.find((item) => item && typeof item === "object" && (item as { id?: unknown }).id === plan) as { name?: unknown } | undefined
  if (typeof found?.name === "string" && found.name.trim()) return found.name.trim()
  throw new Error("Plano indisponível.")
}

async function loadVerifiedPayment(id: string) {
  try {
    const payload = await asaasRequest<Record<string, unknown>>("GET", `/payments/${id}`)
    const [payment] = paymentRows({ data: [payload] })
    if (!payment || payment.id !== id) return null
    return payment
  } catch (error) {
    if (error instanceof AsaasRequestError && (error.status === 404 || error.status === 400)) return null
    throw error
  }
}

async function callNotice(supabase: SupabaseClient, payment: AsaasPayment, kind: Exclude<BillingNoticeKind, "ignore">) {
  const { webhookToken } = asaasConfig()
  const paidOn = payment.clientPaymentDate || payment.paymentDate || payment.dueDate
  const { data, error } = await supabase.rpc("asaas_apply_notice", {
    p_token: webhookToken,
    p_kind: kind,
    p_payment_id: payment.id,
    p_subscription_id: payment.subscription || "",
    p_customer_id: payment.customer || "",
    p_external_reference: payment.externalReference || "",
    p_amount: Number.isFinite(payment.value) ? payment.value : 0,
    p_paid_on: paidOn,
  })
  if (error) throw new Error(error.message.replace(/^ERROR:\s*/i, ""))
  const previous = typeof data === "string" ? data : ""
  if (!previous || previous === "skip") return false
  if (previous.startsWith("sub_")) {
    await asaasRequest("DELETE", `/subscriptions/${previous}`).catch(() => undefined)
  }
  return true
}

async function waiveNextCharge(subscriptionId: string) {
  const payments = await listPayments(subscriptionId)
  const next = payments
    .filter((payment) => payment.status === "PENDING" || payment.status === "OVERDUE")
    .sort((left, right) => (left.dueDate || "").localeCompare(right.dueDate || ""))[0]
  if (!next || next.value <= 0) return null
  await asaasRequest("PUT", `/payments/${next.id}`, {
    discount: { value: 100, dueDateLimitDays: 0, type: "PERCENTAGE" },
  })
  return next.id
}

async function applyPendingReferralRewards(supabase: SupabaseClient) {
  const { webhookToken, key } = asaasConfig()
  if (!webhookToken || !key) return
  const { data, error } = await supabase.rpc("referral_pending_rewards", { p_token: webhookToken })
  if (error || !Array.isArray(data)) return
  for (const item of data.slice(0, 10)) {
    if (!item || typeof item !== "object") continue
    const rewardId = "reward_id" in item ? item.reward_id : null
    const subscriptionId = "subscription_id" in item ? item.subscription_id : null
    if (typeof rewardId !== "string" || typeof subscriptionId !== "string" || !subscriptionId) continue
    const paymentId = await waiveNextCharge(subscriptionId).catch(() => null)
    if (!paymentId) continue
    await supabase.rpc("referral_mark_reward", {
      p_token: webhookToken,
      p_reward_id: rewardId,
      p_payment_id: paymentId,
    })
  }
}

async function listPayments(subscriptionId: string) {
  const payload = await asaasRequest<unknown>("GET", `/subscriptions/${subscriptionId}/payments?limit=20`)
  return paymentRows(payload)
}

async function settlePayments(supabase: SupabaseClient, payments: AsaasPayment[]) {
  let changed = false
  for (const payment of payments) {
    if (!isPaidStatus(payment.status)) continue
    const applied = await callNotice(supabase, payment, "paid")
    changed = changed || applied
  }
  await applyPendingReferralRewards(supabase).catch(() => undefined)
  return changed
}

async function openInvoice(payments: AsaasPayment[]) {
  return payments.find((payment) => payment.invoiceUrl && !isPaidStatus(payment.status) && payment.status !== "OVERDUE")
    || payments.find((payment) => payment.invoiceUrl && !isPaidStatus(payment.status))
    || null
}

async function ensureCustomer(salon: BillingSalon, email: string, reference: string) {
  const document = digits(salon.document)
  const phone = phoneForAsaas(salon.whatsapp)
  const body: Record<string, string> = {
    name: salon.name.trim() || "Meu salão",
    email,
    externalReference: salon.id,
  }
  if (document.length === 11 || document.length === 14) body.cpfCnpj = document
  if (phone) body.mobilePhone = phone

  if (salon.asaas_customer_id) {
    try {
      const updated = await asaasRequest<{ id: string }>("PUT", `/customers/${salon.asaas_customer_id}`, body)
      if (updated.id) return updated.id
    } catch {
      // The saved customer may no longer exist in this Asaas account.
    }
  }
  const created = await asaasRequest<{ id: string }>("POST", "/customers", { ...body, externalReference: reference })
  if (!created.id) throw new Error("O Asaas não devolveu o cliente.")
  return created.id
}

function assertPaymentDatabase() {
  if (previewPointsAtProduction(process.env)) throw new Error(PREVIEW_PRODUCTION_DATABASE_MESSAGE)
}

async function isDemo(client: SupabaseClient) {
  const { data, error } = await client.rpc("my_demo")
  if (error) throw new Error("Não foi possível validar a modalidade da conta.")
  return Boolean(data)
}

export async function createSubscriptionCheckout(supabase: SupabaseClient, plan: string, expectedPrice?: number): Promise<CheckoutResult> {
  if (await isDemo(supabase)) throw new Error("Demonstração sem cobrança ou assinatura real.")
  assertPaymentDatabase()
  const missing = asaasReadyMessage()
  if (missing) throw new Error(missing)
  if (!PLANS.has(plan as SubscriptionPlanId)) throw new Error("Plano inválido.")
  const selected = plan as SubscriptionPlanId

  const { data: userData, error: userError } = await supabase.auth.getUser()
  if (userError || !userData.user) throw new Error("Sessão expirada. Entre novamente.")
  const email = userData.user.email?.trim() || ""
  if (!email) throw new Error("A conta precisa de um e-mail para gerar a cobrança.")

  const { data: salonRow, error: salonError } = await supabase
    .from("salons")
    .select("id, name, document, whatsapp, trial_ends_at, subscription_plan, subscription_active, asaas_customer_id, asaas_subscription_id, asaas_pending_subscription_id, asaas_pending_plan")
    .eq("owner_id", userData.user.id)
    .maybeSingle()
  if (salonError) throw new Error(salonError.message)
  if (!salonRow) throw new Error("Salão não encontrado.")
  const salon = salonRow as BillingSalon

  if (salon.subscription_active !== false && salon.subscription_plan === selected && salon.asaas_subscription_id && !salon.asaas_pending_plan) {
    return { already: true }
  }

  const { data: gate, error: gateError } = await supabase.rpc("current_salon_gate")
  if (gateError) throw new Error(gateError.message)
  const catalog = gate && typeof gate === "object" && "catalog" in gate ? (gate as { catalog?: unknown }).catalog : []
  const price = planPrice(catalog, selected)
  if (expectedPrice !== price) throw new Error("O preço mudou. Atualize a página e confirme novamente.")
  if (price <= 0) throw new Error("Esse plano está sem valor.")

  if (salon.asaas_pending_subscription_id && salon.asaas_pending_plan === selected) {
    try {
      const payments = await listPayments(salon.asaas_pending_subscription_id)
      if (payments.some((payment) => isPaidStatus(payment.status))) {
        await settlePayments(supabase, payments)
        return { paid: true }
      }
      const invoice = await openInvoice(payments)
      if (invoice?.invoiceUrl && Number(invoice.value) === price) return { url: invoice.invoiceUrl }
      throw new Error("Confira a fatura pendente.")
    } catch {
      throw new Error("A fatura anterior não pôde ser validada. Atualize a página antes de tentar novamente.")
    }
  } else if (salon.asaas_pending_subscription_id) {
    throw new Error("Há uma assinatura pendente de outro plano. Cancele a anterior antes de continuar.")
  }

  const trialEnd = gate && typeof gate === "object" && "trial_ends_at" in gate ? (gate as { trial_ends_at?: unknown }).trial_ends_at : salon.trial_ends_at
  const today = saoPauloDate()
  const trialDate = typeof trialEnd === "string" ? saoPauloDate(trialEnd) : ""
  const nextDueDate = trialDate > today ? trialDate : today
  const reference = `${salon.id}:${selected}`
  if (!salon.asaas_customer_id && !hasBillingDocument(salon.document)) {
    throw new Error("Informe o CPF ou CNPJ em Configurações antes de gerar a fatura.")
  }
  const customer = await ensureCustomer(salon, email, salon.id)
  const subscription = await asaasRequest<{ id: string }>("POST", "/subscriptions", {
    customer,
    billingType: "UNDEFINED",
    value: price,
    nextDueDate,
    cycle: "MONTHLY",
    description: `Plano ${planName(catalog, selected)} — ${salon.name.trim() || "Meu salão"}`.slice(0, 500),
    externalReference: reference,
  })
  if (!subscription.id) throw new Error("O Asaas não devolveu a assinatura.")

  const { error: saveError } = await supabase.rpc("asaas_save_pending", {
    p_token: asaasConfig().webhookToken,
    p_salon_id: salon.id,
    p_customer_id: customer,
    p_subscription_id: subscription.id,
    p_plan: selected,
  })
  if (saveError) throw new Error(saveError.message.replace(/^ERROR:\s*/i, ""))

  const payments = await listPayments(subscription.id)
  let invoice = await openInvoice(payments)
  if (!invoice?.invoiceUrl) {
    await new Promise((resolve) => setTimeout(resolve, 1200))
    invoice = await openInvoice(await listPayments(subscription.id))
  }
  if (!invoice?.invoiceUrl) throw new Error("A fatura ainda não ficou pronta. Tente de novo em alguns segundos.")
  return { url: invoice.invoiceUrl }
}

async function removeRemoteSubscription(id: string) {
  try {
    const payments = await listPayments(id)
    for (const payment of payments) {
      if (isPaidStatus(payment.status)) continue
      await asaasRequest("DELETE", `/payments/${payment.id}`).catch(() => undefined)
    }
  } catch {
    // The subscription may already be gone.
  }
  try {
    await asaasRequest("DELETE", `/subscriptions/${id}`)
  } catch (error) {
    const message = error instanceof Error ? error.message : ""
    if (/n[aã]o encontrad|not found|inexistente|removid/i.test(message)) return
    throw error
  }
}

export async function cancelOwnSubscription(supabase: SupabaseClient) {
  if (await isDemo(supabase)) throw new Error("Demonstração sem cobrança ou assinatura real.")
  assertPaymentDatabase()
  const { data: userData, error: userError } = await supabase.auth.getUser()
  if (userError || !userData.user) throw new Error("Sessão expirada. Entre novamente.")
  const { data: salonRow, error: salonError } = await supabase
    .from("salons")
    .select("asaas_subscription_id, asaas_pending_subscription_id")
    .eq("owner_id", userData.user.id)
    .maybeSingle()
  if (salonError) throw new Error(salonError.message)
  if (!salonRow) throw new Error("Salão não encontrado.")

  const ids = [salonRow.asaas_pending_subscription_id, salonRow.asaas_subscription_id].filter((id): id is string => Boolean(id))
  if (ids.length) {
    const missing = asaasReadyMessage()
    if (missing) throw new Error(missing)
    for (const id of [...new Set(ids)]) {
      await removeRemoteSubscription(id)
    }
  }

  const { error } = await supabase.rpc("cancel_own_subscription")
  if (error) throw new Error(error.message.replace(/^ERROR:\s*/i, ""))
}

export async function syncSubscriptionPayments(supabase: SupabaseClient) {
  if (await isDemo(supabase)) return false
  assertPaymentDatabase()
  const missing = asaasReadyMessage()
  if (missing) throw new Error(missing)
  const { data: userData, error: userError } = await supabase.auth.getUser()
  if (userError || !userData.user) throw new Error("Sessão expirada. Entre novamente.")
  const { data: salonRow, error: salonError } = await supabase
    .from("salons")
    .select("asaas_subscription_id, asaas_pending_subscription_id")
    .eq("owner_id", userData.user.id)
    .maybeSingle()
  if (salonError) throw new Error(salonError.message)
  const ids = [salonRow?.asaas_pending_subscription_id, salonRow?.asaas_subscription_id].filter((id): id is string => Boolean(id))
  let changed = false
  for (const id of [...new Set(ids)]) {
    const payments = await listPayments(id)
    if (await settlePayments(supabase, payments)) changed = true
  }
  return { changed }
}

export async function applyAsaasNotice(supabase: SupabaseClient, body: unknown) {
  assertPaymentDatabase()
  if (!body || typeof body !== "object") return
  const event = typeof (body as { event?: unknown }).event === "string" ? (body as { event: string }).event : ""
  const subscription = (body as { subscription?: unknown }).subscription
  if (event === "SUBSCRIPTION_DELETED" || event === "SUBSCRIPTION_INACTIVATED") {
    if (!subscription || typeof subscription !== "object") return
    const row = subscription as Record<string, unknown>
    if (typeof row.id !== "string") return
    await callNotice(supabase, {
      id: "",
      status: "",
      value: 0,
      dueDate: null,
      paymentDate: null,
      clientPaymentDate: null,
      invoiceUrl: null,
      subscription: row.id,
      customer: typeof row.customer === "string" ? row.customer : "",
      externalReference: typeof row.externalReference === "string" ? row.externalReference : "",
    }, "cancelled")
    return
  }

  const payment = (body as { payment?: unknown }).payment
  if (!payment || typeof payment !== "object") return
  const [claimed] = paymentRows({ data: [payment] })
  if (!claimed) return
  const verified = await loadVerifiedPayment(claimed.id)
  if (!verified) return
  const kind = classifyBillingNotice(event, verified.status)
  if (kind === "ignore") return
  await callNotice(supabase, verified, kind)
  if (kind === "paid") await applyPendingReferralRewards(supabase).catch(() => undefined)
}

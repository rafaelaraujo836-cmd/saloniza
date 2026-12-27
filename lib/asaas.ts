const PAID = new Set(["RECEIVED", "CONFIRMED", "RECEIVED_IN_CASH"])

export type AsaasPayment = {
  id: string
  status: string
  value: number
  dueDate: string | null
  paymentDate: string | null
  clientPaymentDate: string | null
  invoiceUrl: string | null
  subscription: string | null
  customer: string | null
  externalReference: string | null
}

export function normalizeAsaasKey(raw: string) {
  let key = raw.trim()
  if ((key.startsWith('"') && key.endsWith('"')) || (key.startsWith("'") && key.endsWith("'"))) {
    key = key.slice(1, -1).trim()
  }
  if (key.startsWith("\\$")) key = key.slice(1)
  if (key.startsWith("aact_")) key = "$" + key
  return key
}

export function asaasConfig() {
  const key = normalizeAsaasKey(process.env.ASAAS_API_KEY || "")
  const webhookToken = process.env.ASAAS_WEBHOOK_TOKEN?.trim() || ""
  const base = (process.env.ASAAS_API_URL || "https://api-sandbox.asaas.com/v3").replace(/\/$/, "")
  return { key, webhookToken, base }
}

export function asaasChargesEnabled() {
  return process.env.ASAAS_CHARGES_ENABLED === "1"
}

export function asaasReadyMessage() {
  const { key, webhookToken } = asaasConfig()
  if (!key || !webhookToken) return "Os pagamentos ainda não estão disponíveis. Nenhuma cobrança foi criada."
  if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.SUPABASE_SERVICE_ROLE_KEY) {
    return "Os pagamentos ainda não estão disponíveis. Nenhuma cobrança foi criada."
  }
  if (!asaasChargesEnabled()) return "Os pagamentos ainda não estão disponíveis. Nenhuma cobrança foi criada."
  return null
}

export class AsaasRequestError extends Error {
  status: number
  constructor(status: number) {
    super("O Asaas recusou a solicitação. Confira os dados de cobrança e tente novamente.")
    this.status = status
  }
}

export async function asaasRequest<T>(method: string, path: string, body?: unknown): Promise<T> {
  const { key, base } = asaasConfig()
  if (base !== "https://api-sandbox.asaas.com/v3" && (process.env.VERCEL_ENV !== "production" || base !== "https://api.asaas.com/v3")) {
    throw new Error("Destino de pagamento indisponível neste ambiente.")
  }
  if (method !== "GET" && !asaasChargesEnabled()) {
    throw new Error("Os pagamentos ainda não estão disponíveis. Nenhuma cobrança foi criada.")
  }
  const response = await fetch(`${base}${path}`, {
    method,
    headers: {
      access_token: key,
      "Content-Type": "application/json",
      "User-Agent": "SalaoPlataforma/1.0",
    },
    body: body === undefined ? undefined : JSON.stringify(body),
    cache: "no-store",
  })
  const payload = (await response.json().catch(() => null)) as { errors?: { description?: string }[] } | null
  if (!response.ok) {
    throw new AsaasRequestError(response.status)
  }
  return payload as T
}

export function isPaidStatus(status: string) {
  return PAID.has(status)
}

export function paymentRows(payload: unknown): AsaasPayment[] {
  const data = payload && typeof payload === "object" && "data" in payload ? (payload as { data?: unknown }).data : null
  if (!Array.isArray(data)) return []
  return data.flatMap((item) => {
    if (!item || typeof item !== "object") return []
    const row = item as Record<string, unknown>
    if (typeof row.id !== "string") return []
    return [{
      id: row.id,
      status: typeof row.status === "string" ? row.status : "",
      value: Number(row.value || 0),
      dueDate: typeof row.dueDate === "string" ? row.dueDate : null,
      paymentDate: typeof row.paymentDate === "string" ? row.paymentDate : null,
      clientPaymentDate: typeof row.clientPaymentDate === "string" ? row.clientPaymentDate : null,
      invoiceUrl: typeof row.invoiceUrl === "string" ? row.invoiceUrl : null,
      subscription: typeof row.subscription === "string" ? row.subscription : null,
      customer: typeof row.customer === "string" ? row.customer : null,
      externalReference: typeof row.externalReference === "string" ? row.externalReference : null,
    }]
  })
}

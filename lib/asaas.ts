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

export function asaasConfig() {
  const key = process.env.ASAAS_API_KEY?.trim() || ""
  const webhookToken = process.env.ASAAS_WEBHOOK_TOKEN?.trim() || ""
  const base = (process.env.ASAAS_API_URL || "https://api-sandbox.asaas.com/v3").replace(/\/$/, "")
  return { key, webhookToken, base }
}

export function asaasReadyMessage() {
  const { key, webhookToken } = asaasConfig()
  if (!key) return "Falta a chave do Asaas no servidor. Cole ela em ASAAS_API_KEY, no arquivo .env.local, e reinicie o servidor."
  if (!webhookToken) return "Falta o token do webhook no servidor."
  return null
}

export async function asaasRequest<T>(method: string, path: string, body?: unknown): Promise<T> {
  const { key, base } = asaasConfig()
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
    const description = payload?.errors?.map((item) => item.description).filter(Boolean).join(" ")
    throw new Error(description || "O Asaas recusou essa cobrança.")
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

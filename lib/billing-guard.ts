export type BillingNoticeKind = "paid" | "overdue" | "reversed" | "cancelled" | "ignore"

const PAID_STATUS = new Set(["RECEIVED", "CONFIRMED", "RECEIVED_IN_CASH"])

export function classifyBillingNotice(event: string, status: string): BillingNoticeKind {
  const name = event.toUpperCase()
  const state = status.toUpperCase()
  if (name === "PAYMENT_PARTIALLY_REFUNDED" || name === "PAYMENT_REFUND_DENIED" || name === "PAYMENT_REFUND_IN_PROGRESS") return "ignore"
  if (name === "SUBSCRIPTION_DELETED" || name === "SUBSCRIPTION_INACTIVATED") return "cancelled"
  if (name === "PAYMENT_REFUNDED" || name === "PAYMENT_RECEIVED_IN_CASH_UNDONE" || name === "PAYMENT_DELETED") return "reversed"
  if (name.includes("CHARGEBACK") || state === "REFUNDED" || state.includes("CHARGEBACK")) return "reversed"
  if (name === "PAYMENT_DELETED") return "reversed"
  if (name === "PAYMENT_OVERDUE" || state === "OVERDUE") return "overdue"
  if (PAID_STATUS.has(state)) return "paid"
  return "ignore"
}

export function paymentCoversPlan(amount: number, price: number) {
  if (!Number.isFinite(amount) || !Number.isFinite(price) || price <= 0) return false
  return amount + 0.009 >= price
}

export function paymentIsFresh(paidOn: string | null, today: string) {
  if (!paidOn) return true
  const paid = Date.parse(`${paidOn}T00:00:00Z`)
  const current = Date.parse(`${today}T00:00:00Z`)
  if (!Number.isFinite(paid) || !Number.isFinite(current)) return false
  return current - paid <= 45 * 24 * 60 * 60 * 1000
}

export function phonesMatch(stored: string | null, input: string | null) {
  const left = (stored || "").replace(/\D/g, "")
  const right = (input || "").replace(/\D/g, "")
  if (left.length < 10 || right.length < 10) return false
  return left === right || left === `55${right}` || right === `55${left}`
}

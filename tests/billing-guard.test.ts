import assert from "node:assert/strict"
import test from "node:test"
import { classifyBillingNotice, paymentCoversPlan, paymentIsFresh, phonesMatch } from "../lib/billing-guard.ts"

test("pagamento confirmado libera e estorno não vira pago", () => {
  assert.equal(classifyBillingNotice("PAYMENT_CONFIRMED", "CONFIRMED"), "paid")
  assert.equal(classifyBillingNotice("PAYMENT_RECEIVED", "RECEIVED"), "paid")
  assert.equal(classifyBillingNotice("PAYMENT_OVERDUE", "OVERDUE"), "overdue")
  assert.equal(classifyBillingNotice("PAYMENT_REFUNDED", "REFUNDED"), "reversed")
  assert.equal(classifyBillingNotice("PAYMENT_CHARGEBACK_REQUESTED", "CONFIRMED"), "reversed")
  assert.equal(classifyBillingNotice("PAYMENT_PARTIALLY_REFUNDED", "RECEIVED"), "ignore")
  assert.equal(classifyBillingNotice("PAYMENT_REFUND_IN_PROGRESS", "RECEIVED"), "ignore")
  assert.equal(classifyBillingNotice("PAYMENT_REFUND_DENIED", "RECEIVED"), "ignore")
  assert.equal(classifyBillingNotice("PAYMENT_RECEIVED_IN_CASH_UNDONE", "RECEIVED"), "reversed")
  assert.equal(classifyBillingNotice("SUBSCRIPTION_DELETED", ""), "cancelled")
  assert.equal(classifyBillingNotice("PAYMENT_CREATED", "PENDING"), "ignore")
})

test("valor abaixo do plano não cobre a assinatura", () => {
  assert.equal(paymentCoversPlan(99.9, 99.9), true)
  assert.equal(paymentCoversPlan(69.9, 149.9), false)
  assert.equal(paymentCoversPlan(0, 69.9), false)
  assert.equal(paymentCoversPlan(79.9, 69.9), false)
  assert.equal(paymentCoversPlan(Number.NaN, 69.9), false)
})

test("cobrança antiga não reativa o plano", () => {
  assert.equal(paymentIsFresh("2026-12-01", "2026-12-15"), true)
  assert.equal(paymentIsFresh("2026-01-01", "2026-12-15"), false)
  assert.equal(paymentIsFresh(null, "2026-12-15"), true)
})

test("o telefone precisa coincidir inteiro, não só os últimos dígitos", () => {
  assert.equal(phonesMatch("(11) 98888-7766", "11988887766"), true)
  assert.equal(phonesMatch("5511988887766", "11988887766"), true)
  assert.equal(phonesMatch("11988887766", "11999997766"), false)
  assert.equal(phonesMatch("11988887766", "88887766"), false)
})

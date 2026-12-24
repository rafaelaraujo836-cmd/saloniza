import assert from "node:assert/strict"
import test from "node:test"
import { AsaasRequestError } from "../lib/asaas.ts"
import { classifyBillingNotice } from "../lib/billing-guard.ts"

test("pagamento inexistente no Asaas é tratado como aviso ignorável", () => {
  const missing = new AsaasRequestError(404)
  assert.equal(missing.status, 404)
  assert.equal(classifyBillingNotice("PAYMENT_RECEIVED", "PENDING"), "ignore")
})

test("evento autenticado sem cobrança conhecida não vira pagamento", () => {
  assert.equal(classifyBillingNotice("PAYMENT_CREATED", "PENDING"), "ignore")
  assert.equal(classifyBillingNotice("PAYMENT_UPDATED", ""), "ignore")
})

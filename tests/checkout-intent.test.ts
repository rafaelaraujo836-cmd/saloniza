import { test } from "node:test"
import assert from "node:assert/strict"
import { checkoutDestination, hasBillingDocument } from "../lib/checkout-intent.ts"
test("Preserva a escolha apenas para planos conhecidos", () => {
  for (const plan of ["starter", "professional", "business"]) assert.equal(checkoutDestination(plan), "/app?secao=subscription&plano=" + plan)
  for (const plan of [null, "", "//example.org", "business&valor=1"]) assert.equal(checkoutDestination(plan), "/app")
})

test("Documento de cobrança aceita CPF ou CNPJ com máscara e rejeita dados incompletos", () => {
  for (const doc of ["123.456.789-01", "12.345.678/0001-95"]) assert.ok(hasBillingDocument(doc))
  for (const doc of [null, undefined, "", "123", "123456789012"]) assert.equal(hasBillingDocument(doc), false)
})

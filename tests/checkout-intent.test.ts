import { test } from "node:test"
import assert from "node:assert/strict"
import { checkoutDestination } from "../lib/checkout-intent.ts"
test("Preserva a escolha apenas para planos conhecidos", () => {
  for (const plan of ["starter", "professional", "business"]) assert.equal(checkoutDestination(plan), "/app?secao=subscription&plano=" + plan)
  for (const plan of [null, "", "//example.org", "business&valor=1"]) assert.equal(checkoutDestination(plan), "/app")
})

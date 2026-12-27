import assert from "node:assert/strict"
import test from "node:test"
import { normalizeAsaasKey } from "../lib/asaas.ts"

test("a chave do Asaas perde só a barra de escape do cifrão", () => {
  assert.equal(normalizeAsaasKey("\\$aact_exemplo"), "$aact_exemplo")
  assert.equal(normalizeAsaasKey("\"$aact_exemplo\""), "$aact_exemplo")
  assert.equal(normalizeAsaasKey("$aact_exemplo"), "$aact_exemplo")
  assert.equal(normalizeAsaasKey("aact_exemplo"), "$aact_exemplo")
})

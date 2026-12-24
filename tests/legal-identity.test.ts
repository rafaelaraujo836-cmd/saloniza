import assert from "node:assert/strict"
import test from "node:test"
import { legalDocumentLabel, legalIdentity, legalIdentityComplete, legalIdentityPendingMessage } from "../lib/legal-identity.ts"

test("a identidade jurídica começa em CPF e não inventa dados", () => {
  assert.equal(legalIdentity.operatorKind, "cpf")
  assert.equal(legalDocumentLabel(), "CPF")
  assert.equal(legalIdentity.operatorName, "")
  assert.equal(legalIdentity.operatorDocument, "")
  assert.equal(legalIdentity.address, "")
  assert.equal(legalIdentity.officerName, "")
  assert.equal(legalIdentity.officerEmail, "")
  assert.equal(legalIdentityComplete(), false)
  assert.match(legalIdentityPendingMessage(), /CPF/)
})

test("a identidade só fica completa com os dados reais preenchidos", () => {
  assert.equal(legalIdentityComplete({
    operatorKind: "cpf",
    operatorName: "Responsável",
    operatorDocument: "00000000000",
    address: "Endereço",
    officerName: "Encarregado",
    officerEmail: "encarregado@exemplo.com",
    commercialEmail: "",
  }), true)
})

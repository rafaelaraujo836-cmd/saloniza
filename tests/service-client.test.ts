import assert from "node:assert/strict"
import test from "node:test"
import { asaasReadyMessage, asaasRequest } from "../lib/asaas.ts"
import { createServiceClient } from "../lib/supabase/service.ts"

const serviceRoleName = "SUPABASE_SERVICE_ROLE_KEY"
const asaasKeyName = "ASAAS_API_KEY"
const webhookTokenName = "ASAAS_WEBHOOK_TOKEN"
const supabaseUrlName = "NEXT_PUBLIC_SUPABASE_URL"
const chargesEnabledName = "ASAAS_CHARGES_ENABLED"

function readEnv(name: string) {
  return process.env[name]
}

function writeEnv(name: string, value: string | undefined) {
  if (value === undefined) delete process.env[name]
  else process.env[name] = value
}

test("sem chave de serviço o cliente privilegiado não cai na chave pública", () => {
  const previous = readEnv(serviceRoleName)
  writeEnv(serviceRoleName, undefined)
  try {
    assert.equal(createServiceClient(), null)
  } finally {
    writeEnv(serviceRoleName, previous)
  }
})

test("pagamento só fica disponível com chave do Asaas, token e chave de serviço", () => {
  const previous = {
    key: readEnv(asaasKeyName),
    token: readEnv(webhookTokenName),
    url: readEnv(supabaseUrlName),
    service: readEnv(serviceRoleName),
    charges: readEnv(chargesEnabledName),
  }
  writeEnv(asaasKeyName, "sandbox-key")
  writeEnv(webhookTokenName, "sandbox-token")
  writeEnv(supabaseUrlName, "https://example.supabase.co")
  writeEnv(serviceRoleName, undefined)
  writeEnv(chargesEnabledName, undefined)
  try {
    assert.match(asaasReadyMessage() || "", /não estão disponíveis/)
    writeEnv(serviceRoleName, "service-role")
    assert.match(asaasReadyMessage() || "", /não estão disponíveis/)
    writeEnv(chargesEnabledName, "1")
    assert.equal(asaasReadyMessage(), null)
  } finally {
    writeEnv(asaasKeyName, previous.key)
    writeEnv(webhookTokenName, previous.token)
    writeEnv(supabaseUrlName, previous.url)
    writeEnv(serviceRoleName, previous.service)
    writeEnv(chargesEnabledName, previous.charges)
  }
})

test("sem a trava de homologação o backend recusa criar cobrança", async () => {
  const previous = {
    charges: readEnv(chargesEnabledName),
    url: readEnv("ASAAS_API_URL"),
  }
  writeEnv(chargesEnabledName, undefined)
  writeEnv("ASAAS_API_URL", "https://api-sandbox.asaas.com/v3")
  try {
    await assert.rejects(() => asaasRequest("POST", "/subscriptions", { value: 59.9 }), /Nenhuma cobrança foi criada/)
  } finally {
    writeEnv(chargesEnabledName, previous.charges)
    writeEnv("ASAAS_API_URL", previous.url)
  }
})

import assert from "node:assert/strict"
import test from "node:test"
import { asaasReadyMessage } from "../lib/asaas.ts"
import { createServiceClient } from "../lib/supabase/service.ts"

test("sem chave de serviço o cliente privilegiado não cai na chave pública", () => {
  const previous = process.env.SUPABASE_SERVICE_ROLE_KEY
  delete process.env.SUPABASE_SERVICE_ROLE_KEY
  try {
    assert.equal(createServiceClient(), null)
  } finally {
    if (previous === undefined) delete process.env.SUPABASE_SERVICE_ROLE_KEY
    else process.env.SUPABASE_SERVICE_ROLE_KEY = previous
  }
})

test("pagamento só fica disponível com chave do Asaas, token e chave de serviço", () => {
  const previous = {
    key: process.env.ASAAS_API_KEY,
    token: process.env.ASAAS_WEBHOOK_TOKEN,
    url: process.env.NEXT_PUBLIC_SUPABASE_URL,
    service: process.env.SUPABASE_SERVICE_ROLE_KEY,
  }
  process.env.ASAAS_API_KEY = "sandbox-key"
  process.env.ASAAS_WEBHOOK_TOKEN = "sandbox-token"
  process.env.NEXT_PUBLIC_SUPABASE_URL = "https://example.supabase.co"
  delete process.env.SUPABASE_SERVICE_ROLE_KEY
  try {
    assert.match(asaasReadyMessage() || "", /não estão disponíveis/)
    process.env.SUPABASE_SERVICE_ROLE_KEY = "service-role"
    assert.equal(asaasReadyMessage(), null)
  } finally {
    if (previous.key === undefined) delete process.env.ASAAS_API_KEY
    else process.env.ASAAS_API_KEY = previous.key
    if (previous.token === undefined) delete process.env.ASAAS_WEBHOOK_TOKEN
    else process.env.ASAAS_WEBHOOK_TOKEN = previous.token
    if (previous.url === undefined) delete process.env.NEXT_PUBLIC_SUPABASE_URL
    else process.env.NEXT_PUBLIC_SUPABASE_URL = previous.url
    if (previous.service === undefined) delete process.env.SUPABASE_SERVICE_ROLE_KEY
    else process.env.SUPABASE_SERVICE_ROLE_KEY = previous.service
  }
})

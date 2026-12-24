import { NextResponse } from "next/server"
import { asaasChargesEnabled, asaasConfig, asaasRequest } from "@/lib/asaas"
import { createServiceClient } from "@/lib/supabase/service"

export const dynamic = "force-dynamic"

export async function GET() {
  const { key, webhookToken, base } = asaasConfig()
  let asaasReachable = false
  if (key) {
    try {
      await asaasRequest("GET", "/myAccount")
      asaasReachable = true
    } catch {
      asaasReachable = false
    }
  }
  return NextResponse.json({
    paymentsAvailable: asaasChargesEnabled() && Boolean(key && webhookToken && createServiceClient()),
    chargesEnabled: asaasChargesEnabled(),
    asaasConfigured: Boolean(key),
    webhookConfigured: Boolean(webhookToken),
    serviceRoleConfigured: Boolean(createServiceClient()),
    asaasReachable,
    asaasHost: (() => {
      try {
        return new URL(base).host
      } catch {
        return ""
      }
    })(),
  }, { headers: { "cache-control": "no-store" } })
}

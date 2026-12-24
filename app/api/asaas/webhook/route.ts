import { timingSafeEqual } from "crypto"
import { NextResponse } from "next/server"
import { asaasConfig } from "@/lib/asaas"
import { applyAsaasNotice } from "@/lib/asaas-billing"
import { createClient } from "@supabase/supabase-js"
import { PREVIEW_PRODUCTION_DATABASE_MESSAGE, previewPointsAtProduction } from "@/lib/preview-database"
import { getSupabaseEnv } from "@/lib/supabase/env"
import { createServiceClient } from "@/lib/supabase/service"

export const dynamic = "force-dynamic"

function sameSecret(left: string, right: string) {
  const a = Buffer.from(left)
  const b = Buffer.from(right)
  if (a.length !== b.length) return false
  return timingSafeEqual(a, b)
}

export async function POST(request: Request) {
  const env = getSupabaseEnv()
  const { webhookToken } = asaasConfig()
  const sent = request.headers.get("asaas-access-token") || ""
  if (!env || !webhookToken || !sent || !sameSecret(sent, webhookToken)) {
    return NextResponse.json({ error: "Não autorizado." }, { status: 401 })
  }
  if (previewPointsAtProduction(process.env)) {
    return NextResponse.json({ error: PREVIEW_PRODUCTION_DATABASE_MESSAGE }, { status: 409 })
  }

  let body: unknown
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ ok: true })
  }

  const supabase = createServiceClient() || createClient(env.url, env.key, { auth: { persistSession: false, autoRefreshToken: false } })
  try {
    await applyAsaasNotice(supabase, body)
  } catch (error) {
    const message = error instanceof Error ? error.message : ""
    if (message.includes("Salão não encontrado") || message.includes("Cobrança inválida") || message.includes("Aviso inválido")) {
      return NextResponse.json({ ok: true })
    }
    return NextResponse.json({ error: "Não foi possível registrar o pagamento." }, { status: 500 })
  }
  return NextResponse.json({ ok: true })
}

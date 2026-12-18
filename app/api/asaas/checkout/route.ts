import { NextResponse } from "next/server"
import { createSubscriptionCheckout } from "@/lib/asaas-billing"
import { createSupabaseServer } from "@/lib/supabase/server"

export const dynamic = "force-dynamic"

export async function POST(request: Request) {
  const supabase = await createSupabaseServer()
  if (!supabase) return NextResponse.json({ error: "Supabase não configurado." }, { status: 500 })

  let body: { plan?: string; price?: number }
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: "Pedido inválido." }, { status: 400 })
  }

  try {
    const result = await createSubscriptionCheckout(supabase, body.plan || "", body.price)
    return NextResponse.json(result)
  } catch (error) {
    const message = error instanceof Error ? error.message : "Não foi possível abrir o pagamento."
    const status = message.includes("Sessão expirada") ? 401 : 400
    return NextResponse.json({ error: message }, { status })
  }
}

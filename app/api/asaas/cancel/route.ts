import { NextResponse } from "next/server"
import { cancelOwnSubscription } from "@/lib/asaas-billing"
import { createSupabaseServer } from "@/lib/supabase/server"

export const dynamic = "force-dynamic"

export async function POST() {
  const supabase = await createSupabaseServer()
  if (!supabase) return NextResponse.json({ error: "Supabase não configurado." }, { status: 500 })

  try {
    await cancelOwnSubscription(supabase)
    return NextResponse.json({ cancelled: true })
  } catch (error) {
    const message = error instanceof Error ? error.message : "Não foi possível cancelar o plano."
    const status = message.includes("Sessão expirada") ? 401 : 400
    return NextResponse.json({ error: message }, { status })
  }
}

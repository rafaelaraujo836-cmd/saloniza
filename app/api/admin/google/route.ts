import { NextResponse } from "next/server"
import { isAdminMfaChallenge, isAdminSessionToken } from "@/lib/security/admin-token"
import { ADMIN_COOKIE, adminCookieOptions, adminServiceRpc } from "@/lib/admin/server"
import { createSupabaseServer } from "@/lib/supabase/server"

function noStore(body: unknown, status = 200) {
  return NextResponse.json(body, { status, headers: { "cache-control": "no-store" } })
}

function googleEmail(user: {
  email?: string | null
  email_confirmed_at?: string | null
  identities?: { provider?: string }[] | null
  app_metadata?: { provider?: string; providers?: string[] }
} | null) {
  if (!user?.email || !user.email_confirmed_at) return ""
  const providers = new Set([
    user.app_metadata?.provider,
    ...(user.app_metadata?.providers || []),
    ...(user.identities || []).map((item) => item.provider),
  ].filter((item): item is string => Boolean(item)))
  if (!providers.has("google")) return ""
  return user.email.trim().toLowerCase()
}

export async function POST() {
  const supabase = await createSupabaseServer("adminGoogle")
  if (!supabase) return noStore({ error: "Acesso indisponível. Aguarde e tente novamente." }, 503)

  const { data, error } = await supabase.auth.getUser()
  const email = googleEmail(data.user)
  if (error || !email) {
    await supabase.auth.signOut().catch(() => undefined)
    return noStore({ authenticated: false }, 401)
  }

  const result = await adminServiceRpc<string>("admin_sign_in_google", { p_email: email })
  await supabase.auth.signOut().catch(() => undefined)
  if (result.error) return noStore({ error: "Acesso indisponível. Aguarde e tente novamente." }, 429)

  const value = result.data || ""
  if (isAdminMfaChallenge(value)) {
    return noStore({ challenge: value.slice(4) })
  }
  if (value === "rate-limited") {
    return noStore({ error: "Muitas tentativas. Espere alguns minutos e tente de novo." }, 429)
  }
  if (!isAdminSessionToken(value)) {
    return noStore({ error: "Essa conta Google não é a do administrador." }, 401)
  }

  const response = noStore({ ok: true })
  response.cookies.set(ADMIN_COOKIE, value, adminCookieOptions())
  return response
}

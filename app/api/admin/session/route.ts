import { NextResponse } from "next/server"
import { adminSessionState } from "@/lib/admin/session-policy"
import { isAdminMfaChallenge, isAdminSessionToken } from "@/lib/security/admin-token"
import { ADMIN_COOKIE, adminCookieOptions, adminRpc, readAdminCookie } from "@/lib/admin/server"

function noStore(body: unknown, status = 200) {
  return NextResponse.json(body, { status, headers: { "cache-control": "no-store" } })
}

export async function GET() {
  const token = await readAdminCookie()
  if (!token) return noStore({ authenticated: false })
  const result = await adminRpc<boolean>("admin_session_ok", { p_token: token }, { touch: false })
    .catch(() => ({ data: null, error: "Sessão indisponível." }))
  const state = adminSessionState(result)
  if (state === "unavailable") return noStore({ error: "Não foi possível verificar a sessão. Tente novamente." }, 503)
  const response = noStore({ authenticated: state === "valid" })
  if (state === "expired") response.cookies.set(ADMIN_COOKIE, "", { ...adminCookieOptions(), maxAge: 0 })
  else response.cookies.set(ADMIN_COOKIE, token, adminCookieOptions())
  return response
}

export async function PATCH() {
  const token = await readAdminCookie()
  if (!token) return noStore({ authenticated: false }, 401)
  const result = await adminRpc<boolean>("admin_session_ok", { p_token: token }, { touch: true })
    .catch(() => ({ data: null, error: "Sessão indisponível." }))
  const state = adminSessionState(result)
  if (state === "unavailable") return noStore({ error: "Não foi possível verificar a sessão. Tente novamente." }, 503)
  return noStore({ authenticated: state === "valid" }, state === "valid" ? 200 : 401)
}

export async function POST(request: Request) {
  let body: { email?: unknown; password?: unknown }
  try {
    body = await request.json()
  } catch {
    return noStore({ error: "Pedido inválido." }, 400)
  }
  const result = await adminRpc<string>("admin_sign_in", {
    p_email: String(body.email || ""),
    p_password: String(body.password || ""),
    p_remember: false,
  })
  if (result.error) return noStore({ error: "Acesso indisponível. Aguarde e tente novamente." }, 429)
  const value = result.data || ""
  if (isAdminMfaChallenge(value)) {
    return noStore({ challenge: value.slice(4) })
  }
  if (value === "rate-limited") {
    return noStore({ error: "Muitas tentativas. Espere alguns minutos e tente de novo." }, 429)
  }
  if (!isAdminSessionToken(value)) {
    return noStore({ error: "E-mail ou senha inválidos." }, 401)
  }
  const response = noStore({ ok: true })
  response.cookies.set(ADMIN_COOKIE, value, adminCookieOptions())
  return response
}

export async function DELETE() {
  const token = await readAdminCookie()
  if (token && (await adminRpc("admin_sign_out", { p_token: token })).error) {
    return noStore({ error: "Falha ao encerrar sessão." }, 503)
  }
  const response = noStore({ ok: true })
  response.cookies.set(ADMIN_COOKIE, "", { ...adminCookieOptions(), maxAge: 0 })
  return response
}

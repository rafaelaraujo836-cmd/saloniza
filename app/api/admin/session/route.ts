import { NextResponse } from "next/server"
import { isAdminMfaChallenge, isAdminSessionToken } from "@/lib/security/admin-token"
import { ADMIN_COOKIE, adminCookieOptions, adminRpc, readAdminCookie } from "@/lib/admin/server"

function noStore(body: unknown, status = 200) {
  return NextResponse.json(body, { status, headers: { "cache-control": "no-store" } })
}

export async function GET() {
  const token = await readAdminCookie()
  if (!token) return noStore({ authenticated: false })
  const result = await adminRpc<boolean>("admin_session_ok", { p_token: token }, { touch: false })
  const response = noStore({ authenticated: result.data === true })
  if (result.data !== true) response.cookies.set(ADMIN_COOKIE, "", { ...adminCookieOptions(), maxAge: 0 })
  return response
}

export async function PATCH() {
  const token = await readAdminCookie()
  const valid = token && (await adminRpc<boolean>("admin_session_ok", { p_token: token }, { touch: true })).data
  return noStore({ authenticated: !!valid }, valid ? 200 : 401)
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

import { NextResponse } from "next/server"
import { adminSessionState } from "@/lib/admin/session-policy"
import { adminRpcAllowed } from "@/lib/admin/guard"
import { adminRpc, readAdminCookie } from "@/lib/admin/server"

export async function POST(request: Request) {
  let body: { fn?: unknown; args?: unknown }
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: "Pedido inválido." }, { status: 400, headers: { "cache-control": "no-store" } })
  }
  const fn = String(body.fn || "")
  if (!adminRpcAllowed(fn)) {
    return NextResponse.json({ error: "Pedido inválido." }, { status: 400, headers: { "cache-control": "no-store" } })
  }
  const args = body.args && typeof body.args === "object" ? { ...body.args as Record<string, unknown> } : {}
  const recovery = fn === "admin_prepare_recovery"
  if (!recovery) {
    const token = await readAdminCookie()
    if (!token) {
      return NextResponse.json({ error: "Sessão expirada." }, { status: 401, headers: { "cache-control": "no-store" } })
    }
    const session = await adminRpc<boolean>("admin_session_ok", { p_token: token })
      .catch(() => ({ data: null, error: "Sessão indisponível." }))
    const state = adminSessionState(session)
    if (state === "unavailable") {
      return NextResponse.json({ error: "Não foi possível verificar o acesso. Tente novamente." }, { status: 503, headers: { "cache-control": "no-store" } })
    }
    if (state === "expired") {
      return NextResponse.json({ error: "Sessão expirada." }, { status: 401, headers: { "cache-control": "no-store" } })
    }
    args.p_token = token
  }
  const result = await adminRpc(fn, recovery ? { p_email: String(args.p_email || "") } : args)
  if (result.error) {
    const status = /sessão/i.test(result.error) ? 401 : 400
    return NextResponse.json({ error: result.error }, { status, headers: { "cache-control": "no-store" } })
  }
  return NextResponse.json({ data: result.data }, { headers: { "cache-control": "no-store" } })
}

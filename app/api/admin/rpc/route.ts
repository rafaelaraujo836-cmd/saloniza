import { NextResponse } from "next/server"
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
    if (!token || (await adminRpc<boolean>("admin_session_ok", { p_token: token })).data !== true) {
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

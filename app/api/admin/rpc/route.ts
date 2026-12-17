import { NextResponse } from "next/server"
import { adminRpcAllowed } from "@/lib/admin/guard"
import { adminRpc, readAdminCookie } from "@/lib/admin/server"

export async function POST(request: Request) {
  let body: { fn?: unknown; args?: unknown; touch?: unknown }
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
  if ("p_token" in args) args.p_token = await readAdminCookie()
  const result = await adminRpc(fn, args, { touch: body.touch !== false })
  if (result.error) {
    const status = /sessão/i.test(result.error) ? 401 : 400
    return NextResponse.json({ error: result.error }, { status, headers: { "cache-control": "no-store" } })
  }
  return NextResponse.json({ data: result.data }, { headers: { "cache-control": "no-store" } })
}

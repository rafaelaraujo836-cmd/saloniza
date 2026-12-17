import { cookies } from "next/headers"
import { getSupabaseEnv } from "@/lib/supabase/env"

export const ADMIN_COOKIE = "saloniza-admin"

export function adminCookieOptions() {
  return {
    httpOnly: true,
    sameSite: "strict" as const,
    secure: process.env.NODE_ENV === "production",
    path: "/",
  }
}

export async function readAdminCookie() {
  const store = await cookies()
  return store.get(ADMIN_COOKIE)?.value || ""
}

export async function adminRpc<T>(
  fn: string,
  args: Record<string, unknown>,
  options?: { touch?: boolean },
): Promise<{ data: T | null; error: string | null }> {
  const env = getSupabaseEnv()
  if (!env) return { data: null, error: "Supabase não configurado" }
  const gate = process.env.ADMIN_SESSION_GATE || ""
  const headers: Record<string, string> = {
    apikey: env.key,
    authorization: `Bearer ${env.key}`,
    "content-type": "application/json",
  }
  if (!gate) return { data: null, error: "Servidor administrativo indisponível." }
  headers["x-admin-gate"] = gate
  headers["x-admin-touch"] = options?.touch ? "1" : "0"
  const response = await fetch(`${env.url}/rest/v1/rpc/${fn}`, {
    method: "POST",
    headers,
    body: JSON.stringify(args),
    cache: "no-store",
  })
  const payload = await response.json().catch(() => null)
  if (!response.ok) {
    const message = payload && typeof payload === "object" && "message" in payload
      ? String(payload.message).replace(/^.*ERROR:\s*/, "").replace(/\n.*$/, "")
      : "Não foi possível concluir."
    return { data: null, error: message }
  }
  return { data: payload as T, error: null }
}

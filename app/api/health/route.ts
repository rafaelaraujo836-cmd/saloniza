import { getSupabaseEnv } from "@/lib/supabase/env"

export async function GET() {
  const headers = { "cache-control": "no-store" }
  const env = getSupabaseEnv()
  if (!env) return Response.json({ ok: false }, { status: 503, headers })
  try {
    const response = await fetch(`${env.url}/rest/v1/rpc/health_ok`, {
      method: "POST",
      headers: {
        apikey: env.key,
        authorization: `Bearer ${env.key}`,
        "content-type": "application/json",
      },
      body: "{}",
      cache: "no-store",
    })
    if (!response.ok) return Response.json({ ok: false }, { status: 503, headers })
    return Response.json({ ok: true }, { headers })
  } catch {
    return Response.json({ ok: false }, { status: 503, headers })
  }
}

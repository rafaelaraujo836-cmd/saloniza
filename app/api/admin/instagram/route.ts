import { NextResponse } from "next/server"
import { instagramHandle } from "@/lib/instagram"
import { getSupabaseEnv } from "@/lib/supabase/env"

function followerCount(payload: unknown) {
  if (!payload || typeof payload !== "object") return null
  const user = (payload as { data?: { user?: { edge_followed_by?: { count?: unknown }; follower_count?: unknown } } }).data?.user
  const count = user?.edge_followed_by?.count ?? user?.follower_count
  return typeof count === "number" && Number.isFinite(count) && count >= 0 ? Math.round(count) : null
}

export async function POST(request: Request) {
  const env = getSupabaseEnv()
  if (!env) return NextResponse.json({ error: "Supabase não configurado." }, { status: 500 })

  let body: { token?: string; handle?: string }
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: "Pedido inválido." }, { status: 400 })
  }

  const handle = instagramHandle(body.handle || "")
  if (!handle) return NextResponse.json({ error: "Informe um @ válido." }, { status: 400 })

  const session = await fetch(`${env.url}/rest/v1/rpc/admin_session_ok`, {
    method: "POST",
    headers: {
      apikey: env.key,
      Authorization: `Bearer ${env.key}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ p_token: body.token || "" }),
    cache: "no-store",
  })
  if (!session.ok) return NextResponse.json({ error: "Sessão do painel expirada. Entre novamente." }, { status: 401 })

  try {
    const followers = await lookupFollowers(handle)
    if (followers == null) {
      return NextResponse.json({ error: "O Instagram não mostrou os seguidores deste perfil. Você pode digitar o número." }, { status: 422 })
    }
    return NextResponse.json({ handle, followers })
  } catch {
    return NextResponse.json({ error: "Não consegui consultar o Instagram agora. Você pode digitar o número." }, { status: 422 })
  }
}

async function lookupFollowers(handle: string) {
  const headers = {
    Accept: "application/json",
    "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
    "X-IG-App-ID": "936619743392459",
  }
  const profile = await fetch(`https://www.instagram.com/api/v1/users/web_profile_info/?username=${encodeURIComponent(handle)}`, {
    headers,
    cache: "no-store",
    signal: AbortSignal.timeout(8000),
  })
  if (profile.ok) {
    const count = followerCount(await profile.json())
    if (count != null) return count
  }

  const page = await fetch(`https://www.instagram.com/${encodeURIComponent(handle)}/`, {
    headers: { ...headers, Accept: "text/html" },
    cache: "no-store",
    signal: AbortSignal.timeout(8000),
  })
  if (!page.ok) return null
  const html = await page.text()
  const match = html.match(/"edge_followed_by":\{"count":(\d+)\}/) || html.match(/"follower_count":(\d+)/)
  if (!match) return null
  const count = Number(match[1])
  return Number.isFinite(count) && count >= 0 ? count : null
}

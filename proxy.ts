import { createServerClient } from "@supabase/ssr"
import { NextResponse, type NextRequest } from "next/server"
import { getSupabaseEnv } from "@/lib/supabase/env"

function copySession(from: NextResponse, to: NextResponse) {
  from.cookies.getAll().forEach((cookie) => {
    to.cookies.set(cookie)
  })
  for (const header of ["cache-control", "expires", "pragma"]) {
    const value = from.headers.get(header)
    if (value) to.headers.set(header, value)
  }
  return to
}

export async function proxy(request: NextRequest) {
  const env = getSupabaseEnv()
  if (!env) return NextResponse.next()

  let supabaseResponse = NextResponse.next({ request })

  const supabase = createServerClient(env.url, env.key, {
    cookies: {
      getAll() {
        return request.cookies.getAll()
      },
      setAll(cookiesToSet, headers) {
        cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value))
        supabaseResponse = NextResponse.next({ request })
        cookiesToSet.forEach(({ name, value, options }) => {
          supabaseResponse.cookies.set(name, value, options)
        })
        Object.entries(headers).forEach(([key, value]) => {
          supabaseResponse.headers.set(key, value)
        })
      },
    },
  })

  const { data } = await supabase.auth.getClaims()
  const isLogin = request.nextUrl.pathname.startsWith("/login")
  const isLanding = request.nextUrl.pathname === "/"
  const isPublicBooking = request.nextUrl.pathname.startsWith("/agendar")
  const isStaffPortal = request.nextUrl.pathname.startsWith("/profissional")
  const isAdmin = request.nextUrl.pathname.startsWith("/admin")
  const isHelp = request.nextUrl.pathname.startsWith("/ajuda")
  const isAuthCallback = request.nextUrl.pathname.startsWith("/auth")
  const isPasswordReset = request.nextUrl.pathname.startsWith("/redefinir-senha")
  const isPrivacy = request.nextUrl.pathname === "/privacidade"
  const isTerms = request.nextUrl.pathname === "/termos"
  const isLegacyShowcase = request.nextUrl.pathname.startsWith("/v/")
  const isCampaign = request.nextUrl.pathname.startsWith("/r/") || request.nextUrl.pathname.startsWith("/f/")
  const isAsaasWebhook = request.nextUrl.pathname === "/api/asaas/webhook"
  const isPwaFile =
    request.nextUrl.pathname === "/sw.js" || request.nextUrl.pathname === "/manifest.webmanifest"

  if (!data?.claims && !isLanding && !isLogin && !isPublicBooking && !isStaffPortal && !isAdmin && !isHelp && !isAuthCallback && !isPasswordReset && !isPrivacy && !isTerms && !isLegacyShowcase && !isCampaign && !isAsaasWebhook && !isPwaFile) {
    const url = request.nextUrl.clone()
    url.pathname = "/login"
    return copySession(supabaseResponse, NextResponse.redirect(url))
  }

  if (data?.claims && isLogin) {
    const url = request.nextUrl.clone()
    url.pathname = "/"
    return copySession(supabaseResponse, NextResponse.redirect(url))
  }

  return supabaseResponse
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)"],
}

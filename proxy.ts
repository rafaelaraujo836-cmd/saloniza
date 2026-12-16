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
  // The browser stores the PKCE verifier in a cookie before leaving for Google.
  // Refreshing the session on the way back deletes that cookie, so the callback
  // must read the original request before any session check.
  if (request.nextUrl.pathname.startsWith("/auth/callback")) {
    return NextResponse.next()
  }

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
  const isPrivacy = request.nextUrl.pathname === "/privacidade" || request.nextUrl.pathname.startsWith("/privacidade/")
  const isCookies = request.nextUrl.pathname === "/cookies"
  const isTerms = request.nextUrl.pathname === "/termos"
  const isHealth = request.nextUrl.pathname === "/api/health"
  const isAdminApi = request.nextUrl.pathname.startsWith("/api/admin")
  const isLegacyShowcase = request.nextUrl.pathname.startsWith("/v/")
  const isCampaign = request.nextUrl.pathname.startsWith("/r/") || request.nextUrl.pathname.startsWith("/f/")
  const isAsaasWebhook = request.nextUrl.pathname === "/api/asaas/webhook"
  const isPwaFile =
    request.nextUrl.pathname === "/sw.js" || request.nextUrl.pathname === "/manifest.webmanifest"

  const isOpen = isLanding || isLogin || isPublicBooking || isStaffPortal || isAdmin || isHelp || isAuthCallback || isPasswordReset || isPrivacy || isCookies || isTerms || isLegacyShowcase || isCampaign || isAsaasWebhook || isPwaFile || isHealth || isAdminApi
  if (!data?.claims && !isOpen) {
    const url = request.nextUrl.clone()
    url.pathname = "/login"
    return copySession(supabaseResponse, NextResponse.redirect(url))
  }

  const assurance = (data?.claims as { aal?: string } | undefined)?.aal
  const secondFactor = assurance === "aal1" && await requiresSecondFactor(supabase)

  if (secondFactor && !isLogin && (isLanding || !isOpen)) {
    const url = request.nextUrl.clone()
    url.pathname = "/login"
    url.search = "etapa=mfa"
    return copySession(supabaseResponse, NextResponse.redirect(url))
  }

  if (data?.claims && isLogin && !secondFactor) {
    const { data: userData } = await supabase.auth.getUser()
    if (userData.user) {
      const url = request.nextUrl.clone()
      url.pathname = "/"
      url.search = ""
      return copySession(supabaseResponse, NextResponse.redirect(url))
    }
  }

  if (secondFactor && isLogin && request.nextUrl.searchParams.get("etapa") !== "mfa") {
    const url = request.nextUrl.clone()
    url.pathname = "/login"
    url.search = "etapa=mfa"
    return copySession(supabaseResponse, NextResponse.redirect(url))
  }

  return supabaseResponse
}

async function requiresSecondFactor(supabase: {
  auth: { mfa: { getAuthenticatorAssuranceLevel: () => Promise<unknown> } }
}) {
  const result = await supabase.auth.mfa.getAuthenticatorAssuranceLevel() as {
    data: { currentLevel: string | null; nextLevel: string | null } | null
    error: unknown
  }
  if (result.error || !result.data) return false
  return result.data.currentLevel !== "aal2" && result.data.nextLevel === "aal2"
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)"],
}

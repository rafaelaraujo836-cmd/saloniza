import { checkoutDestination } from "@/lib/checkout-intent"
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

  const path = request.nextUrl.pathname
  if (path.startsWith("/api/admin/") || path === "/admin" || path.startsWith("/admin/")) {
    if (request.method !== "GET" && request.method !== "HEAD" &&
      ((request.headers.has("origin") && request.headers.get("origin") !== request.nextUrl.origin) ||
       (request.method === "POST" && !request.headers.get("content-type")?.startsWith("application/json")))) {
      return NextResponse.json({ error: "Pedido inválido." }, { status: 403, headers: { "cache-control": "no-store" } })
    }
    const response = NextResponse.next()
    response.headers.set("cache-control", "no-store, private")
    return response
  }
  const env = getSupabaseEnv()
  if (!env) return NextResponse.next()

  const profile = request.nextUrl.pathname.startsWith("/profissional") ? "staff" : "owner"
  const requestHeaders = new Headers(request.headers)
  requestHeaders.set("x-saloniza-auth", profile)

  let supabaseResponse = NextResponse.next({ request: { headers: requestHeaders } })

  const supabase = createServerClient(env.url, env.key, {
    cookieOptions: {
      name: profile === "staff" ? "saloniza-pro-auth" : "saloniza-auth",
      path: "/",
      sameSite: "lax",
      secure: request.nextUrl.protocol === "https:",
    },
    cookies: {
      getAll() {
        return request.cookies.getAll()
      },
      setAll(cookiesToSet, headers) {
        cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value))
        requestHeaders.set("cookie", request.cookies.toString())
        supabaseResponse = NextResponse.next({ request: { headers: requestHeaders } })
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
  const isSeo = request.nextUrl.pathname === "/robots.txt" || request.nextUrl.pathname === "/sitemap.xml"
  const isAdminApi = request.nextUrl.pathname.startsWith("/api/admin")
  const isLegacyShowcase = request.nextUrl.pathname.startsWith("/v/")
  const isCampaign = request.nextUrl.pathname.startsWith("/r/") || request.nextUrl.pathname.startsWith("/f/")
  const isAsaasWebhook = request.nextUrl.pathname === "/api/asaas/webhook"
  const isAsaasStatus = request.nextUrl.pathname === "/api/asaas/status"
  const isPwaFile =
    request.nextUrl.pathname === "/sw.js" ||
    request.nextUrl.pathname.endsWith("/sw.js") ||
    request.nextUrl.pathname.startsWith("/pwa/") ||
    request.nextUrl.pathname === "/manifest.webmanifest"

  const isOpen = request.nextUrl.pathname === "/app" || isLanding || isLogin || isPublicBooking || isStaffPortal || isAdmin || isHelp || isAuthCallback || isPasswordReset || isPrivacy || isCookies || isTerms || isLegacyShowcase || isCampaign || isAsaasWebhook || isAsaasStatus || isPwaFile || isHealth || isAdminApi || isSeo
  if (data?.claims || isStaffPortal) supabaseResponse.headers.set("cache-control", "private, no-store")
  if (!data?.claims && !isOpen) {
    const url = request.nextUrl.clone()
    const fromApp = request.nextUrl.pathname === "/app" || request.nextUrl.pathname.startsWith("/app/")
    url.pathname = "/login"
    url.search = fromApp ? "voltar=/app" : ""
    return copySession(supabaseResponse, NextResponse.redirect(url))
  }

  const assurance = (data?.claims as { aal?: string } | undefined)?.aal
  const secondFactor = assurance === "aal1" && await requiresSecondFactor(supabase)

  if (secondFactor && !isLogin && (request.nextUrl.pathname === "/app" || !isOpen)) {
    const url = request.nextUrl.clone()
    url.pathname = "/login"
    url.searchParams.set("etapa","mfa")
    return copySession(supabaseResponse, NextResponse.redirect(url))
  }

  if (data?.claims && isLogin && !secondFactor) {
    const { data: userData } = await supabase.auth.getUser()
    if (userData.user) {
      const url = request.nextUrl.clone()
      const target = new URL(checkoutDestination(request.nextUrl.searchParams.get("plano")), url)
      url.pathname = target.pathname
      url.search = target.search
      return copySession(supabaseResponse, NextResponse.redirect(url))
    }
  }

  if (secondFactor && isLogin && request.nextUrl.searchParams.get("etapa") !== "mfa") {
    const url = request.nextUrl.clone()
    url.pathname = "/login"
    url.searchParams.set("etapa","mfa")
    return copySession(supabaseResponse, NextResponse.redirect(url))
  }

  if (isAdmin || isAdminApi) {
    supabaseResponse.headers.set("cache-control", "no-store, private")
    supabaseResponse.headers.set("pragma", "no-cache")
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

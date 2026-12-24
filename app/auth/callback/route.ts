import { createServerClient } from "@supabase/ssr"
import { NextResponse, type NextRequest } from "next/server"
import { getSupabaseEnv } from "@/lib/supabase/env"
import { authCookieName, authProfileFromPath } from "@/lib/supabase/profile"

function failurePath(destination: string) {
  if (destination.startsWith("/redefinir-senha") || destination.startsWith("/admin/redefinir-senha")) {
    return `${destination}${destination.includes("?") ? "&" : "?"}erro=link`
  }
  if (destination.startsWith("/profissional/")) return `${destination}?erro=google`
  if (destination === "/admin" || destination.startsWith("/admin?")) return "/admin?erro=google"
  return "/login?erro=google"
}

function redirectTo(request: NextRequest, path: string) {
  const target = request.nextUrl.clone()
  const parsed = new URL(path, request.nextUrl.origin)
  target.pathname = parsed.pathname
  target.search = parsed.search
  target.hash = ""
  return NextResponse.redirect(target)
}

export async function GET(request: NextRequest) {
  const code = request.nextUrl.searchParams.get("code")
  const flowId = request.nextUrl.searchParams.get("sb_flow_id")
  const next = request.nextUrl.searchParams.get("next") ?? "/app"
  const destination = next.startsWith("/") && !next.startsWith("//") ? next : "/"
  const env = getSupabaseEnv()

  if (!code || !env) return redirectTo(request, failurePath(destination))

  const success = redirectTo(request, destination)
  const profile = authProfileFromPath(destination)
  const supabase = createServerClient(env.url, env.key, {
    cookieOptions: {
      name: authCookieName(profile),
      path: "/",
      sameSite: "lax",
      secure: request.nextUrl.protocol === "https:",
    },
    cookies: {
      getAll() {
        return request.cookies.getAll()
      },
      setAll(cookiesToSet) {
        cookiesToSet.forEach(({ name, value, options }) => {
          success.cookies.set(name, value, options)
        })
      },
    },
  })

  const { error } = await supabase.auth.exchangeCodeForSession(code, flowId ? { flowId } : undefined)
  if (error) return redirectTo(request, failurePath(destination))
  const assurance = await supabase.auth.mfa.getAuthenticatorAssuranceLevel()
  const needsFactor = assurance.data?.currentLevel === "aal1"
    && assurance.data?.nextLevel === "aal2"
    && !destination.startsWith("/redefinir-senha")
    && !destination.startsWith("/admin/redefinir-senha")
  if (!needsFactor || profile === "staff" || profile === "adminGoogle") return success
  const plan = new URL(destination, request.nextUrl.origin).searchParams.get("plano")
  const pending = redirectTo(request, "/login?etapa=mfa" + (plan ? "&plano=" + encodeURIComponent(plan) : ""))
  success.cookies.getAll().forEach((cookie) => pending.cookies.set(cookie))
  return pending
}

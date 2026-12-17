import { createBrowserClient } from "@supabase/ssr"
import { getSupabaseEnv } from "@/lib/supabase/env"
import { authCookieName, authProfileFromPath } from "@/lib/supabase/profile"

export function createClient() {
  const env = getSupabaseEnv()
  if (!env) {
    throw new Error("Supabase não configurado")
  }
  const profile = typeof window === "undefined" ? "owner" : authProfileFromPath(window.location.pathname)
  return createBrowserClient(env.url, env.key, {
    cookieOptions: {
      name: authCookieName(profile),
      path: "/",
      sameSite: "lax",
      secure: typeof window !== "undefined" && window.location.protocol === "https:",
    },
  })
}

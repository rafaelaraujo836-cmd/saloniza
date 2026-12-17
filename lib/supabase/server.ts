import { createServerClient } from "@supabase/ssr"
import { cookies, headers } from "next/headers"
import { getSupabaseEnv } from "@/lib/supabase/env"
import { authCookieName, type AuthProfile } from "@/lib/supabase/profile"

export async function createSupabaseServer(profile?: AuthProfile) {
  const env = getSupabaseEnv()
  if (!env) return null
  const store = await cookies()
  const headerStore = await headers()
  const resolved = profile || (headerStore.get("x-saloniza-auth") === "staff" ? "staff" : "owner")
  return createServerClient(env.url, env.key, {
    cookieOptions: {
      name: authCookieName(resolved),
      path: "/",
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
    },
    cookies: {
      getAll() {
        return store.getAll()
      },
      setAll(cookiesToSet) {
        try {
          cookiesToSet.forEach(({ name, value, options }) => store.set(name, value, options))
        } catch {
          // A route that only reads the session can run without rewriting cookies.
        }
      },
    },
  })
}

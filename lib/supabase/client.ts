import { createBrowserClient } from "@supabase/ssr"
import { getSupabaseEnv } from "@/lib/supabase/env"

export function createClient() {
  const env = getSupabaseEnv()
  if (!env) {
    throw new Error("Supabase não configurado")
  }
  return createBrowserClient(env.url, env.key, {
    cookieOptions: {
      path: "/",
      sameSite: "lax",
      secure: typeof window !== "undefined" && window.location.protocol === "https:",
    },
  })
}

import { createServerClient } from "@supabase/ssr"
import { cookies } from "next/headers"
import { getSupabaseEnv } from "@/lib/supabase/env"

export async function createSupabaseServer() {
  const env = getSupabaseEnv()
  if (!env) return null
  const store = await cookies()
  return createServerClient(env.url, env.key, {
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

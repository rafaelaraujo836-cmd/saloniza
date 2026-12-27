import { createBrowserClient } from "@supabase/ssr"
import { getSupabaseEnv } from "@/lib/supabase/env"
import { authCookieName, authProfileFromPath, type AuthProfile } from "@/lib/supabase/profile"

const clients = new Map<AuthProfile, ReturnType<typeof makeClient>>()

export function createClient(selected?: AuthProfile) {
  const profile = selected ?? (typeof window === "undefined" ? "owner" : authProfileFromPath(window.location.pathname + window.location.search))
  const cached = clients.get(profile)
  if (cached) return cached
  const client = makeClient(profile)
  if (typeof window !== "undefined") clients.set(profile, client)
  return client
}

function makeClient(profile: AuthProfile) {
  const env = getSupabaseEnv()
  if (!env) throw new Error("Supabase não configurado")
  return createBrowserClient(env.url, env.key, {
    isSingleton: false,
    cookieOptions: {
      name: authCookieName(profile),
      path: "/",
      sameSite: "lax",
      secure: typeof window !== "undefined" && window.location.protocol === "https:",
    },
  })
}

let publicBookingClient: ReturnType<typeof makeClient> | null = null

export function createPublicBookingClient() {
  if (publicBookingClient) return publicBookingClient
  const env = getSupabaseEnv()
  if (!env) throw new Error("Supabase não configurado")
  publicBookingClient = createBrowserClient(env.url, env.key, {
    isSingleton: false,
    cookieOptions: {
      name: "saloniza-public-booking",
      path: "/",
      sameSite: "lax",
      secure: typeof window !== "undefined" && window.location.protocol === "https:",
    },
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  })
  return publicBookingClient
}

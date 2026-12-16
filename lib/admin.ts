import { createClient } from "@/lib/supabase/client"

export const ADMIN_TOKEN_KEY = "salon-admin-token"
const ADMIN_SAVED_KEY = "salon-admin-saved-login"

export function readAdminToken() {
  if (typeof window === "undefined") return ""
  return window.localStorage.getItem(ADMIN_TOKEN_KEY) || window.sessionStorage.getItem(ADMIN_TOKEN_KEY) || ""
}

export function writeAdminToken(token: string, remember: boolean) {
  window.localStorage.removeItem(ADMIN_TOKEN_KEY)
  window.sessionStorage.removeItem(ADMIN_TOKEN_KEY)
  const store = remember ? window.localStorage : window.sessionStorage
  store.setItem(ADMIN_TOKEN_KEY, token)
}

export function clearAdminToken() {
  window.localStorage.removeItem(ADMIN_TOKEN_KEY)
  window.sessionStorage.removeItem(ADMIN_TOKEN_KEY)
}

export function readSavedAdminLogin(): { email: string } | null {
  if (typeof window === "undefined") return null
  try {
    const parsed = JSON.parse(window.localStorage.getItem(ADMIN_SAVED_KEY) || "")
    if (!parsed || typeof parsed.email !== "string" || !parsed.email.includes("@")) return null
    if (typeof parsed.password === "string") writeSavedAdminLogin(parsed.email)
    return { email: parsed.email }
  } catch {
    return null
  }
}

export function writeSavedAdminLogin(email: string) {
  window.localStorage.setItem(ADMIN_SAVED_KEY, JSON.stringify({ email }))
}

export function clearSavedAdminLogin() {
  window.localStorage.removeItem(ADMIN_SAVED_KEY)
}

export async function adminCall<T>(fn: string, args: Record<string, unknown>) {
  const supabase = createClient()
  const { data, error } = await supabase.rpc(fn, args)
  if (error) throw new Error(error.message.replace(/^.*ERROR:\s*/, "").replace(/\n.*$/, ""))
  return data as T
}

export async function adminCall<T>(fn: string, args: Record<string, unknown> = {}, options?: { touch?: boolean }) {
  const rest = { ...args }
  if ("p_token" in rest) rest.p_token = "session"
  const response = await fetch("/api/admin/rpc", {
    method: "POST",
    credentials: "same-origin",
    headers: { "content-type": "application/json" },
    cache: "no-store",
    body: JSON.stringify({ fn, args: rest, touch: options?.touch !== false }),
  })
  const payload = await response.json().catch(() => ({})) as { error?: string; data?: T }
  if (!response.ok) throw new Error(payload.error || "Não foi possível concluir.")
  return payload.data as T
}

export function clearAdminToken() {
  if (typeof window === "undefined") return
  window.localStorage.removeItem("salon-admin-token")
  window.sessionStorage.removeItem("salon-admin-token")
  window.localStorage.removeItem("salon-admin-saved-login")
}

// Cookie persistence never extends the server's absolute or idle expiry.
export const ADMIN_COOKIE_MAX_AGE_SECONDS = 8 * 60 * 60

export type AdminSessionState = "valid" | "expired" | "unavailable"

export function adminSessionState(result: { data: boolean | null; error: string | null }): AdminSessionState {
  if (result.error || result.data == null) return "unavailable"
  return result.data === true ? "valid" : "expired"
}

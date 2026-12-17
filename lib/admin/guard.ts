const BLOCKED = new Set([
  "admin_sign_in",
  "admin_mfa_open",
  "admin_mfa_finish",
  "admin_mfa_recover",
  "admin_mfa_pending",
  "admin_mfa_fail",
])

export function adminRpcAllowed(fn: string) {
  return /^admin_[a-z0-9_]+$/.test(fn) && !BLOCKED.has(fn)
}

export function isAdminSessionToken(value: string) {
  return /^[a-f0-9]{64}$/.test(value)
}

export function isAdminMfaChallenge(value: string) {
  return /^mfa:[0-9a-f-]{36}$/i.test(value || "")
}

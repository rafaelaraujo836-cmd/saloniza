export type AuthProfile = "owner" | "staff"

export function authProfileFromPath(pathname: string): AuthProfile {
  return pathname === "/profissional" || pathname.startsWith("/profissional/") ? "staff" : "owner"
}

export function authCookieName(profile: AuthProfile) {
  return profile === "staff" ? "saloniza-pro-auth" : "saloniza-auth"
}

export type AuthProfile = "owner" | "staff" | "recovery" | "adminGoogle"

export function authProfileFromPath(pathname: string): AuthProfile {
  if (pathname.startsWith("/admin/redefinir-senha")) return "recovery"
  if (pathname === "/admin" || pathname.startsWith("/admin?")) return "adminGoogle"
  if (pathname.startsWith("/redefinir-senha?") && new URLSearchParams(pathname.split("?")[1]).get("voltar")?.startsWith("/profissional/")) return "staff"
  return pathname === "/profissional" || pathname.startsWith("/profissional/") ? "staff" : "owner"
}

export function authCookieName(profile: AuthProfile) {
  if (profile === "recovery") return "saloniza-admin-reset"
  if (profile === "adminGoogle") return "saloniza-admin-google"
  return profile === "staff" ? "saloniza-pro-auth" : "saloniza-auth"
}

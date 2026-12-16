export type SalonTheme = "light" | "dark"

const ACCOUNT_KEY = "saloniza-account-theme"
const ADMIN_KEY = "saloniza-admin-theme"

export function applyTheme(theme: SalonTheme) {
  document.documentElement.classList.toggle("light", theme === "light")
  const color = theme === "light" ? "#fbf6f2" : "#171217"
  const meta = document.querySelector('meta[name="theme-color"]')
  if (meta) meta.setAttribute("content", color)
  window.dispatchEvent(new Event("salon-theme"))
}

export function rememberAccountTheme(theme: SalonTheme) {
  localStorage.setItem(ACCOUNT_KEY, theme)
}

export function clearAccountTheme() {
  localStorage.removeItem(ACCOUNT_KEY)
}

export function rememberAdminTheme(theme: SalonTheme) {
  localStorage.setItem(ADMIN_KEY, theme)
}

export function readStoredTheme(kind: "account" | "admin"): SalonTheme {
  const key = kind === "admin" ? ADMIN_KEY : ACCOUNT_KEY
  return localStorage.getItem(key) === "dark" ? "dark" : "light"
}

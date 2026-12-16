const KEY = "saloniza-pwa-home"

export function rememberPwaHome(value: "salon" | "admin" | `staff:${string}`) {
  try {
    window.localStorage.setItem(KEY, value)
  } catch {
    // O navegador pode bloquear o armazenamento. A abertura segue o login atual.
  }
}

export function readPwaHome() {
  try {
    return window.localStorage.getItem(KEY) || ""
  } catch {
    return ""
  }
}

export type SalonizaInstallPrompt = Event & {
  prompt: () => Promise<void>
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>
}

let deferred: SalonizaInstallPrompt | null = null
const listeners = new Set<() => void>()

export function setDeferredInstall(event: SalonizaInstallPrompt | null) {
  deferred = event
  listeners.forEach((listener) => listener())
}

export function getDeferredInstall() {
  return deferred
}

export function subscribeInstall(listener: () => void) {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

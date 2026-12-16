const recentIds = new Set<string>()

export function rememberLocalAppointment(id: string) {
  recentIds.add(id)
  window.setTimeout(() => recentIds.delete(id), 20000)
}

export function isLocalAppointment(id: string) {
  return recentIds.has(id)
}

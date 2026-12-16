export function normalizeBookingCode(value: string) {
  return value.trim().toLowerCase()
}

export function bookingCodeIsComplete(value: string) {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(normalizeBookingCode(value))
}

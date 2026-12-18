const SECRET = /(?:password|token|secret|authorization|cookie|apikey|api_key|service_role|bearer|otp|code|cpf|phone|email|nome|name)/i
const EMAIL = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi
const PHONE = /(?:\+?55\s?)?(?:\(?\d{2}\)?\s?)?\d{4,5}-?\d{4}/g
const JWT = /eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}/g
const LONG_HEX = /\b[a-f0-9]{32,}\b/gi

export function scrubText(value: string) {
  return value
    .replace(/(?:Bearer\s+|sb_secret_|aact_|sk_live_|sk_test_)[^\s,;]+/gi, "[redacted]")
    .replace(/(password|senha|token|api_key|secret|authorization|convite)\s*[=:]\s*[^\s,;]+/gi, "[redacted]")
    .replace(JWT, "[redacted]")
    .replace(EMAIL, "[email]")
    .replace(PHONE, "[phone]")
    .replace(LONG_HEX, "[redacted]")
    .slice(0, 180)
}

export function scrubEvent(input: { area: string; message: string; fields?: Record<string, unknown> }) {
  const fields: Record<string, string> = {}
  for (const [key, value] of Object.entries(input.fields || {})) {
    if (SECRET.test(key)) continue
    if (typeof value === "string") fields[key] = scrubText(value)
    else if (typeof value === "number" || typeof value === "boolean") fields[key] = String(value)
  }
  return {
    area: input.area.slice(0, 40),
    message: scrubText(input.message || "erro"),
    fields,
  }
}

import assert from "node:assert/strict"
import test from "node:test"
import { bookingCodeIsComplete, normalizeBookingCode } from "../lib/booking-access.ts"

test("o telefone não substitui o código do horário", () => {
  assert.equal(bookingCodeIsComplete("11988887766"), false)
  assert.equal(bookingCodeIsComplete(""), false)
  assert.equal(bookingCodeIsComplete("88887766"), false)
})

test("o código completo do horário é aceito", () => {
  const code = "A1B2C3D4-E5F6-4789-8ABC-DEF012345678"
  assert.equal(normalizeBookingCode(`  ${code}  `), code.toLowerCase())
  assert.equal(bookingCodeIsComplete(code), true)
})

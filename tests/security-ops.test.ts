import assert from "node:assert/strict"
import test from "node:test"
import { randomBytes } from "node:crypto"
import { createHash } from "node:crypto"
import { decryptBundle, encryptBundle, fictionalSalonBackup, planRetention, restoredRows } from "../lib/backup/archive.ts"
import { driveReady } from "../lib/backup/drive.ts"
import { assertIsolatedProject, assertSnapshot, hashRows, omitSecrets } from "../lib/backup/snapshot.ts"
import { scrubEvent, scrubText } from "../lib/monitor/scrub.ts"
import { sanitizeImageBytes } from "../lib/security/image.ts"
import { encryptText, decryptText, hotp, isAdminMfaChallenge, isAdminSessionToken, totpAt, verifyTotp, base32Encode } from "../lib/security/totp.ts"

test("o código TOTP de referência coincide com o RFC 6238", () => {
  const secret = Buffer.from("12345678901234567890")
  assert.equal(totpAt(secret, 1), "287082")
  assert.equal(hotp(secret, 1), "287082")
})

test("o mesmo código TOTP não vale duas vezes na mesma janela", () => {
  const key = randomBytes(32).toString("base64")
  const secret = base32Encode(Buffer.from("12345678901234567890"))
  const code = totpAt(Buffer.from("12345678901234567890"), 1)
  const now = 59_000
  const step = verifyTotp(secret, code, null, now)
  assert.equal(step, 1)
  assert.equal(verifyTotp(secret, code, step, now), null)
  const hidden = encryptText("segredo", key)
  assert.equal(hidden.includes("segredo"), false)
  assert.equal(decryptText(hidden, key), "segredo")
})

test("sessão administrativa e desafio de segundo fator não se confundem", () => {
  assert.equal(isAdminSessionToken("a".repeat(64)), true)
  assert.equal(isAdminMfaChallenge("mfa:11111111-1111-1111-1111-111111111111"), true)
  assert.equal(isAdminSessionToken("mfa:11111111-1111-1111-1111-111111111111"), false)
})

test("a imagem perde o comentário e o formato é conferido pelos bytes", () => {
  const jpeg = Uint8Array.from([
    0xff, 0xd8,
    0xff, 0xe1, 0x00, 0x08, 0x45, 0x58, 0x49, 0x46, 0x00, 0x00,
    0xff, 0xda, 0x00, 0x02, 0xff, 0xd9,
  ])
  const clean = sanitizeImageBytes(jpeg)
  assert.equal(clean.type, "image/jpeg")
  assert.equal(Buffer.from(clean.bytes).includes(Buffer.from("EXIF")), false)
  assert.throws(() => sanitizeImageBytes(Uint8Array.from([1, 2, 3, 4])), /JPG, PNG ou WebP/)
})

test("o monitoramento não leva e-mail, telefone, token nem senha", () => {
  const event = scrubEvent({
    area: "asaas",
    message: "falha para maria@salao.com token eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxIn0.abcdabcdabcd telefone 11988887766",
    fields: { password: "segredo", plan: "business" },
  })
  assert.equal(event.fields.password, undefined)
  assert.equal(event.fields.plan, "business")
  assert.equal(event.message.includes("maria@"), false)
  assert.equal(event.message.includes("eyJ"), false)
  assert.equal(scrubText("11988887766").includes("98888"), false)
})

test("backup fictício cifrado restaura vínculo, pagamento e política", () => {
  const key = randomBytes(32).toString("base64")
  const original = fictionalSalonBackup()
  const encrypted = encryptBundle(original, key)
  const restored = decryptBundle(encrypted.payload, key)
  const rows = restoredRows(restored)
  assert.equal(rows.appointments[0].client_id, rows.clients[0].id)
  assert.equal(rows.appointments[0].owner_id, rows.salons[0].owner_id)
  assert.equal(rows.payments[0].amount, 99.9)
  assert.match(restored.files.find((file) => file.name === "policies.sql")?.body || "", /salon_isolation/)
  assert.equal(encrypted.payload.toString("utf8").includes("Cliente Fictício"), false)
})

test("a cópia omite token, recusa produção e confere o arquivo", () => {
  const rows = [omitSecrets({ id: "1", name: "A", whatsapp_access_token: "segredo", whatsapp_token_configured: true })]
  assert.equal("whatsapp_access_token" in rows[0], false)
  assert.equal(rows[0].whatsapp_token_configured, true)
  const bytes = Buffer.from("arquivo-ficticio")
  const snapshot = {
    createdAt: "2026-12-16T00:00:00.000Z",
    tables: [{ name: "salons", rows, sha256: hashRows(rows) }],
    objects: [{
      bucket: "backup-lab",
      path: "lab/ficticio.txt",
      contentType: "text/plain",
      base64: bytes.toString("base64"),
      sha256: createHash("sha256").update(bytes).digest("hex"),
    }],
    excluded: ["salon_integration_secrets"],
  }
  assertSnapshot(snapshot)
  snapshot.objects[0].base64 = Buffer.from("trocado").toString("base64")
  assert.throws(() => assertSnapshot(snapshot), /Integridade do arquivo/)
  assert.throws(() => assertIsolatedProject("https://lwtmajevcszsnhirowkx.supabase.co"), /isolado/)
  assert.doesNotThrow(() => assertIsolatedProject("https://pmxinsxnkjampxotsiek.supabase.co"))
  const previous = process.env.GOOGLE_DRIVE_REFRESH_TOKEN
  delete process.env.GOOGLE_DRIVE_REFRESH_TOKEN
  assert.equal(driveReady(), false)
  if (previous) process.env.GOOGLE_DRIVE_REFRESH_TOKEN = previous
})

test("a retenção guarda diários recentes e solta o excedente", () => {
  const now = new Date("2026-12-16T12:00:00.000Z")
  const stamps = Array.from({ length: 12 }, (_, index) => new Date(now.getTime() - index * 24 * 60 * 60 * 1000).toISOString())
  const plan = planRetention(stamps, now)
  assert.equal(plan.keep.includes(stamps[0]), true)
  assert.equal(plan.drop.includes(stamps[11]), true)
  assert.equal(plan.keep.length <= 7 + 4 + 3, true)
})

test("Não inclui material de autenticação na cópia nem na mensagem de erro", () => {
  assert.deepEqual(omitSecrets({ password_hash: "x", token: "x", api_key: "x", name: "demo" }), { name: "demo" })
  assert.equal(scrubText("senha=exemplo token=exemplo Bearer exemplo").includes("exemplo"), false)
})

import { createCipheriv, createDecipheriv, createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto"

const ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567"

export function base32Encode(bytes: Buffer) {
  let bits = ""
  for (const value of bytes) bits += value.toString(2).padStart(8, "0")
  let output = ""
  for (let index = 0; index < bits.length; index += 5) {
    const chunk = bits.slice(index, index + 5).padEnd(5, "0")
    output += ALPHABET[Number.parseInt(chunk, 2)]
  }
  return output
}

export function base32Decode(value: string) {
  const cleaned = value.toUpperCase().replace(/=+$/g, "").replace(/[^A-Z2-7]/g, "")
  let bits = ""
  for (const char of cleaned) {
    const index = ALPHABET.indexOf(char)
    if (index < 0) continue
    bits += index.toString(2).padStart(5, "0")
  }
  const bytes = []
  for (let index = 0; index + 8 <= bits.length; index += 8) {
    bytes.push(Number.parseInt(bits.slice(index, index + 8), 2))
  }
  return Buffer.from(bytes)
}

export function hotp(secret: Buffer, counter: number) {
  const message = Buffer.alloc(8)
  message.writeBigUInt64BE(BigInt(counter))
  const digest = createHmac("sha1", secret).update(message).digest()
  const offset = digest[digest.length - 1] & 0xf
  const binary = digest.readUInt32BE(offset) & 0x7fffffff
  return (binary % 1_000_000).toString().padStart(6, "0")
}

export function totpAt(secret: Buffer, step: number) {
  return hotp(secret, step)
}

export function currentStep(now = Date.now()) {
  return Math.floor(now / 30_000)
}

export function verifyTotp(secret: string, code: string, lastStep: number | null, now = Date.now()) {
  const cleaned = code.replace(/\s/g, "")
  if (!/^\d{6}$/.test(cleaned)) return null
  const key = base32Decode(secret)
  const step = currentStep(now)
  for (const candidate of [step - 1, step, step + 1]) {
    if (lastStep != null && candidate <= lastStep) continue
    const expected = totpAt(key, candidate)
    const left = Buffer.from(expected)
    const right = Buffer.from(cleaned)
    if (left.length === right.length && timingSafeEqual(left, right)) return candidate
  }
  return null
}

export function createTotpSecret() {
  return base32Encode(randomBytes(20))
}

export function otpauthUrl(secret: string, account: string) {
  const label = encodeURIComponent(`Saloniza:${account}`)
  return `otpauth://totp/${label}?secret=${secret}&issuer=Saloniza&algorithm=SHA1&digits=6&period=30`
}

export function encryptionKey(raw: string) {
  const key = Buffer.from(raw, "base64")
  if (key.length !== 32) throw new Error("A chave de criptografia do segundo fator precisa ter 32 bytes.")
  return key
}

export function encryptText(plain: string, rawKey: string) {
  const iv = randomBytes(12)
  const cipher = createCipheriv("aes-256-gcm", encryptionKey(rawKey), iv)
  const data = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()])
  const tag = cipher.getAuthTag()
  return Buffer.concat([iv, tag, data]).toString("base64")
}

export function decryptText(payload: string, rawKey: string) {
  const buffer = Buffer.from(payload, "base64")
  const iv = buffer.subarray(0, 12)
  const tag = buffer.subarray(12, 28)
  const data = buffer.subarray(28)
  const decipher = createDecipheriv("aes-256-gcm", encryptionKey(rawKey), iv)
  decipher.setAuthTag(tag)
  return Buffer.concat([decipher.update(data), decipher.final()]).toString("utf8")
}

const RECOVERY_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"

export function createRecoveryCodes(count = 8) {
  return Array.from({ length: count }, () => {
    const bytes = randomBytes(8)
    let value = ""
    for (const byte of bytes) value += RECOVERY_ALPHABET[byte % RECOVERY_ALPHABET.length]
    return `${value.slice(0, 4)}-${value.slice(4)}`
  })
}

export function hashRecoveryCode(code: string, rawKey: string) {
  const normalized = code.toUpperCase().replace(/[^A-Z0-9]/g, "")
  return createHash("sha256").update(`${rawKey}:${normalized}`).digest("hex")
}

export function isAdminSessionToken(value: string) {
  return /^[a-f0-9]{64}$/.test(value)
}

export function isAdminMfaChallenge(value: string) {
  return /^mfa:[0-9a-f-]{36}$/i.test(value || "")
}

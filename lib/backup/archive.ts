import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto"

export type BackupFile = { name: string; body: string }

export type BackupBundle = {
  createdAt: string
  files: BackupFile[]
}

const RETENTION = { daily: 7, weekly: 4, monthly: 3 }

export function planRetention(stamps: string[], now = new Date()) {
  const dated = stamps
    .map((stamp) => ({ stamp, at: new Date(stamp) }))
    .filter((item) => !Number.isNaN(item.at.getTime()))
    .sort((a, b) => b.at.getTime() - a.at.getTime())
  const keep = new Set<string>()
  const daily = dated.filter((item) => now.getTime() - item.at.getTime() <= 7 * 24 * 60 * 60 * 1000)
  daily.slice(0, RETENTION.daily).forEach((item) => keep.add(item.stamp))
  const weeks = new Map<string, string>()
  const months = new Map<string, string>()
  for (const item of dated) {
    const week = `${item.at.getUTCFullYear()}-w${Math.ceil(item.at.getUTCDate() / 7)}-${item.at.getUTCMonth()}`
    const month = `${item.at.getUTCFullYear()}-${item.at.getUTCMonth()}`
    if (!weeks.has(week) && weeks.size < RETENTION.weekly) weeks.set(week, item.stamp)
    if (!months.has(month) && months.size < RETENTION.monthly) months.set(month, item.stamp)
  }
  weeks.forEach((stamp) => keep.add(stamp))
  months.forEach((stamp) => keep.add(stamp))
  return {
    keep: [...keep],
    drop: dated.map((item) => item.stamp).filter((stamp) => !keep.has(stamp)),
  }
}

export function encryptBundle(bundle: BackupBundle, rawKey: string) {
  const key = Buffer.from(rawKey, "base64")
  if (key.length !== 32) throw new Error("A chave do backup precisa ter 32 bytes.")
  const iv = randomBytes(12)
  const cipher = createCipheriv("aes-256-gcm", key, iv)
  const body = Buffer.concat([cipher.update(JSON.stringify(bundle), "utf8"), cipher.final()])
  const tag = cipher.getAuthTag()
  const payload = Buffer.concat([iv, tag, body])
  return {
    payload,
    sha256: createHash("sha256").update(payload).digest("hex"),
  }
}

export function decryptBundle(payload: Buffer, rawKey: string): BackupBundle {
  const key = Buffer.from(rawKey, "base64")
  const iv = payload.subarray(0, 12)
  const tag = payload.subarray(12, 28)
  const body = payload.subarray(28)
  const decipher = createDecipheriv("aes-256-gcm", key, iv)
  decipher.setAuthTag(tag)
  const json = Buffer.concat([decipher.update(body), decipher.final()]).toString("utf8")
  const parsed = JSON.parse(json) as BackupBundle
  if (!parsed || !Array.isArray(parsed.files)) throw new Error("O backup não tem a estrutura esperada.")
  return parsed
}

export function fictionalSalonBackup(): BackupBundle {
  return {
    createdAt: "2026-12-16T00:00:00.000Z",
    files: [
      {
        name: "rows.json",
        body: JSON.stringify({
          salons: [{ id: "salon-a", owner_id: "owner-a", name: "Salão Fictício" }],
          clients: [{ id: "client-a", owner_id: "owner-a", name: "Cliente Fictício" }],
          appointments: [{ id: "appt-a", owner_id: "owner-a", client_id: "client-a", scheduled_at: "2026-12-20T14:00:00.000Z" }],
          payments: [{ id: "pay-a", owner_id: "owner-a", amount: 99.9, status: "paid" }],
        }),
      },
      {
        name: "policies.sql",
        body: "create policy salon_isolation on public.clients using (owner_id = auth.uid());",
      },
    ],
  }
}

export function restoredRows(bundle: BackupBundle) {
  const file = bundle.files.find((item) => item.name === "rows.json")
  if (!file) throw new Error("O backup não contém as linhas.")
  return JSON.parse(file.body) as {
    salons: Array<{ id: string; owner_id: string }>
    clients: Array<{ id: string; owner_id: string }>
    appointments: Array<{ id: string; client_id: string; owner_id: string }>
    payments: Array<{ id: string; owner_id: string; amount: number }>
  }
}

import { planRetention } from "./archive"

export function driveReady() {
  return Boolean(
    process.env.GOOGLE_DRIVE_CLIENT_ID &&
      process.env.GOOGLE_DRIVE_CLIENT_SECRET &&
      process.env.GOOGLE_DRIVE_REFRESH_TOKEN &&
      process.env.GOOGLE_DRIVE_FOLDER_ID,
  )
}

export async function uploadEncrypted(name: string, body: Buffer, createdAt: string) {
  if (!driveReady()) throw new Error("Google Drive não autorizado.")
  const token = await accessToken()
  const folderId = process.env.GOOGLE_DRIVE_FOLDER_ID || ""
  const boundary = `saloniza${Date.now()}`
  const metadata = JSON.stringify({ name, parents: [folderId], appProperties: { createdAt } })
  const payload = Buffer.concat([
    Buffer.from(
      `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${metadata}\r\n--${boundary}\r\nContent-Type: application/octet-stream\r\n\r\n`,
    ),
    body,
    Buffer.from(`\r\n--${boundary}--`),
  ])
  const response = await fetch("https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": `multipart/related; boundary=${boundary}`,
    },
    body: payload,
    signal: AbortSignal.timeout(60000),
  })
  if (!response.ok) throw new Error(`Google Drive recusou o envio (${response.status}).`)
  await retainDrive(token, folderId)
}

async function accessToken() {
  const body = new URLSearchParams({
    client_id: process.env.GOOGLE_DRIVE_CLIENT_ID || "",
    client_secret: process.env.GOOGLE_DRIVE_CLIENT_SECRET || "",
    refresh_token: process.env.GOOGLE_DRIVE_REFRESH_TOKEN || "",
    grant_type: "refresh_token",
  })
  const response = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body,
    signal: AbortSignal.timeout(20000),
  })
  if (!response.ok) throw new Error(`Google Drive não autorizou o acesso (${response.status}).`)
  const json = (await response.json()) as { access_token?: string }
  if (!json.access_token) throw new Error("Google Drive não devolveu acesso.")
  return json.access_token
}

async function retainDrive(token: string, folderId: string) {
  const query = encodeURIComponent(`'${folderId}' in parents and name contains 'saloniza-' and trashed = false`)
  const response = await fetch(`https://www.googleapis.com/drive/v3/files?q=${query}&fields=files(id,name,appProperties)&pageSize=100`, {
    headers: { Authorization: `Bearer ${token}` },
    signal: AbortSignal.timeout(20000),
  })
  if (!response.ok) throw new Error(`Google Drive não listou a pasta (${response.status}).`)
  const json = (await response.json()) as { files?: Array<{ id: string; appProperties?: { createdAt?: string } }> }
  const files = json.files || []
  const stamps = files.map((file) => file.appProperties?.createdAt).filter((stamp): stamp is string => Boolean(stamp))
  const drop = new Set(planRetention(stamps).drop)
  for (const file of files) {
    const createdAt = file.appProperties?.createdAt
    if (!createdAt || !drop.has(createdAt)) continue
    const removed = await fetch(`https://www.googleapis.com/drive/v3/files/${file.id}`, {
      method: "DELETE",
      headers: { Authorization: `Bearer ${token}` },
      signal: AbortSignal.timeout(20000),
    })
    if (!removed.ok && removed.status !== 404) throw new Error(`Google Drive não aplicou a retenção (${removed.status}).`)
  }
}

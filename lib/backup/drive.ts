import { createHash } from "node:crypto"
import { planRetention } from "./archive"

export type DriveFile = {
  id: string
  name: string
  appProperties?: { createdAt?: string }
}

export type DriveSelector = {
  fileId?: string
  fileName?: string
}

export type DownloadedDrivePackage = {
  fileName: string
  payload: Buffer
  sha256: string
  meta: string
}

export function driveReady() {
  return Boolean(
    process.env.GOOGLE_DRIVE_CLIENT_ID &&
      process.env.GOOGLE_DRIVE_CLIENT_SECRET &&
      process.env.GOOGLE_DRIVE_REFRESH_TOKEN &&
      process.env.GOOGLE_DRIVE_FOLDER_ID,
  )
}

export function missingDriveSettings() {
  const missing: string[] = []
  if (!process.env.GOOGLE_DRIVE_CLIENT_ID) missing.push("GOOGLE_DRIVE_CLIENT_ID")
  if (!process.env.GOOGLE_DRIVE_CLIENT_SECRET) missing.push("GOOGLE_DRIVE_CLIENT_SECRET")
  if (!process.env.GOOGLE_DRIVE_REFRESH_TOKEN) missing.push("GOOGLE_DRIVE_REFRESH_TOKEN")
  if (!process.env.GOOGLE_DRIVE_FOLDER_ID) missing.push("GOOGLE_DRIVE_FOLDER_ID")
  return missing
}

export async function uploadEncrypted(name: string, body: Buffer, createdAt: string, extraMeta: Record<string, unknown> = {}) {
  if (!driveReady()) throw new Error("Google Drive não autorizado.")
  const token = await accessToken()
  const folderId = process.env.GOOGLE_DRIVE_FOLDER_ID || ""
  const sha256 = createHash("sha256").update(body).digest("hex")
  const meta = {
    createdAt,
    sha256,
    bytes: body.length,
    ...extraMeta,
  }
  await uploadDriveFile(token, folderId, name, body, createdAt, "application/octet-stream")
  await uploadDriveFile(token, folderId, `${name}.sha256`, Buffer.from(sha256, "utf8"), createdAt, "text/plain")
  await uploadDriveFile(token, folderId, `${name}.meta.json`, Buffer.from(JSON.stringify(meta), "utf8"), createdAt, "application/json")
  await retainDrive(token, folderId)
  return { fileName: name, sha256 }
}

export async function downloadEncryptedPackage(selector: DriveSelector): Promise<DownloadedDrivePackage> {
  if (!driveReady()) throw new Error("Google Drive não autorizado.")
  if (!selector.fileId && !selector.fileName) {
    throw new Error("Selecione explicitamente o pacote no Google Drive. A restauração não escolhe o último arquivo.")
  }
  const token = await accessToken()
  const folderId = process.env.GOOGLE_DRIVE_FOLDER_ID || ""
  const selected = selector.fileId
    ? await driveFileById(token, selector.fileId)
    : await driveFileByName(token, folderId, selector.fileName || "")
  if (!selected.name.endsWith(".bin")) throw new Error("O arquivo selecionado no Google Drive não é o pacote cifrado.")
  const payload = await downloadDriveFile(token, selected.id)
  const shaFile = await driveFileByName(token, folderId, `${selected.name}.sha256`)
  const metaFile = await driveFileByName(token, folderId, `${selected.name}.meta.json`)
  const sha256 = (await downloadDriveFile(token, shaFile.id)).toString("utf8").trim()
  const meta = (await downloadDriveFile(token, metaFile.id)).toString("utf8")
  const actual = createHash("sha256").update(payload).digest("hex")
  if (actual !== sha256) throw new Error("O SHA-256 do pacote baixado do Google Drive não confere.")
  return { fileName: selected.name, payload, sha256, meta }
}

export async function listDrivePackages() {
  if (!driveReady()) throw new Error("Google Drive não autorizado.")
  const token = await accessToken()
  const folderId = process.env.GOOGLE_DRIVE_FOLDER_ID || ""
  const files = await listDriveFiles(token, folderId)
  return files.filter((file) => file.name.endsWith(".bin"))
}

async function uploadDriveFile(
  token: string,
  folderId: string,
  name: string,
  body: Buffer,
  createdAt: string,
  contentType: string,
) {
  const boundary = `saloniza${Date.now()}${Math.random().toString(16).slice(2)}`
  const metadata = JSON.stringify({ name, parents: [folderId], appProperties: { createdAt } })
  const payload = Buffer.concat([
    Buffer.from(
      `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${metadata}\r\n--${boundary}\r\nContent-Type: ${contentType}\r\n\r\n`,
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

async function listDriveFiles(token: string, folderId: string) {
  const query = encodeURIComponent(`'${folderId}' in parents and name contains 'saloniza-' and trashed = false`)
  const files: DriveFile[] = []
  let pageToken = ""
  for (;;) {
    const tokenQuery = pageToken ? `&pageToken=${encodeURIComponent(pageToken)}` : ""
    const response = await fetch(
      `https://www.googleapis.com/drive/v3/files?q=${query}&fields=nextPageToken,files(id,name,appProperties)&pageSize=100${tokenQuery}`,
      {
        headers: { Authorization: `Bearer ${token}` },
        signal: AbortSignal.timeout(20000),
      },
    )
    if (!response.ok) throw new Error(`Google Drive não listou a pasta (${response.status}).`)
    const json = (await response.json()) as { files?: DriveFile[]; nextPageToken?: string }
    files.push(...(json.files || []))
    if (!json.nextPageToken) break
    pageToken = json.nextPageToken
  }
  return files
}

async function driveFileById(token: string, fileId: string) {
  const response = await fetch(`https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}?fields=id,name,appProperties`, {
    headers: { Authorization: `Bearer ${token}` },
    signal: AbortSignal.timeout(20000),
  })
  if (!response.ok) throw new Error(`Google Drive não encontrou o arquivo selecionado (${response.status}).`)
  return (await response.json()) as DriveFile
}

async function driveFileByName(token: string, folderId: string, fileName: string) {
  if (!fileName) throw new Error("Selecione explicitamente o pacote no Google Drive. A restauração não escolhe o último arquivo.")
  const query = encodeURIComponent(`'${folderId}' in parents and name = '${fileName.replace(/'/g, "\\'")}' and trashed = false`)
  const response = await fetch(`https://www.googleapis.com/drive/v3/files?q=${query}&fields=files(id,name,appProperties)&pageSize=10`, {
    headers: { Authorization: `Bearer ${token}` },
    signal: AbortSignal.timeout(20000),
  })
  if (!response.ok) throw new Error(`Google Drive não localizou ${fileName} (${response.status}).`)
  const json = (await response.json()) as { files?: DriveFile[] }
  const match = (json.files || []).find((file) => file.name === fileName)
  if (!match) throw new Error(`O Google Drive não contém ${fileName}.`)
  return match
}

async function downloadDriveFile(token: string, fileId: string) {
  const response = await fetch(`https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}?alt=media`, {
    headers: { Authorization: `Bearer ${token}` },
    signal: AbortSignal.timeout(60000),
  })
  if (!response.ok) throw new Error(`Google Drive não baixou o arquivo selecionado (${response.status}).`)
  return Buffer.from(await response.arrayBuffer())
}

async function retainDrive(token: string, folderId: string) {
  const files = await listDriveFiles(token, folderId)
  const stamps = [...new Set(files.map((file) => file.appProperties?.createdAt).filter((stamp): stamp is string => Boolean(stamp)))]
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

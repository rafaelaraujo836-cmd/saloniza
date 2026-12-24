import { createHash } from "node:crypto"

export const SECRET_TABLES = [
  "salon_integration_secrets",
  "platform_admins",
  "platform_admin_mfa",
  "platform_admin_mfa_challenges",
  "platform_admin_recovery_codes",
  "platform_admin_sessions",
]

const ISOLATED_REF = "pmxinsxnkjampxotsiek"
const PRODUCTION_REF = "lwtmajevcszsnhirowkx"

export type TableDump = {
  name: string
  sha256: string
  rows: Record<string, unknown>[]
}

export type StorageDump = {
  bucket: string
  path: string
  contentType: string
  sha256: string
  base64: string
}

export type Snapshot = {
  createdAt: string
  tables: TableDump[]
  objects: StorageDump[]
  excluded: string[]
}

export function assertIsolatedProject(url: string, allowedRef = process.env.BACKUP_ALLOWED_REF || ISOLATED_REF) {
  let host = ""
  try {
    host = new URL(url).host
  } catch {
    throw new Error("A URL do backup não é válida.")
  }
  if (!host.startsWith(`${allowedRef}.`) || host.includes(PRODUCTION_REF)) {
    throw new Error("A URL não é o projeto isolado autorizado.")
  }
}

export function assertProductionProject(url: string) {
  let host = ""
  try {
    host = new URL(url).host
  } catch {
    throw new Error("A URL do backup de produção não é válida.")
  }
  if (!host.startsWith(`${PRODUCTION_REF}.`) || host.includes(ISOLATED_REF)) {
    throw new Error("A rotina de produção recusa qualquer projeto que não seja o de produção.")
  }
}

export function isSecretColumn(name: string) {
  const normalized = name.toLowerCase()
  if (normalized === "whatsapp_token_configured") return false
  return (
    /(^|_)(password|password_hash|secret|token|api_key|code_hash|secret_ciphertext|pending_ciphertext)($|_)/.test(normalized) ||
    normalized.endsWith("_secret") ||
    normalized.endsWith("_password") ||
    normalized.includes("access_token") ||
    normalized.includes("refresh_token")
  )
}

export function omitSecrets<T extends Record<string, unknown>>(row: T) {
  const copy: Record<string, unknown> = {}
  for (const [key, value] of Object.entries(row)) {
    if (!isSecretColumn(key)) copy[key] = value
  }
  return copy
}

export function hashRows(rows: Record<string, unknown>[]) {
  return createHash("sha256").update(JSON.stringify(rows)).digest("hex")
}

export function hashBytes(bytes: Buffer) {
  return createHash("sha256").update(bytes).digest("hex")
}

export function sealTable(name: string, rows: Record<string, unknown>[]): TableDump {
  const clean = rows.map((row) => omitSecrets(row))
  return { name, rows: clean, sha256: hashRows(clean) }
}

export function assertSnapshot(snapshot: Snapshot) {
  if (!snapshot || !Array.isArray(snapshot.tables) || !Array.isArray(snapshot.objects)) {
    throw new Error("O backup não tem a estrutura esperada.")
  }
  for (const table of snapshot.tables) {
    if (SECRET_TABLES.includes(table.name)) throw new Error("O backup contém uma tabela de segredo.")
    if (table.sha256 !== hashRows(table.rows)) throw new Error(`Integridade da tabela ${table.name} falhou.`)
  }
  for (const object of snapshot.objects) {
    const bytes = Buffer.from(object.base64, "base64")
    if (hashBytes(bytes) !== object.sha256) throw new Error(`Integridade do arquivo ${object.bucket}/${object.path} falhou.`)
  }
}

export function snapshotCounts(snapshot: Snapshot) {
  return {
    tables: snapshot.tables.length,
    rows: snapshot.tables.reduce((sum, table) => sum + table.rows.length, 0),
    objects: snapshot.objects.length,
  }
}

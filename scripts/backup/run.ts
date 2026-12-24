import { exportSnapshot } from "../../lib/backup/remote"
import { snapshotCounts } from "../../lib/backup/snapshot"
import { driveReady, uploadEncrypted } from "../../lib/backup/drive"
import { existsSync, readFileSync } from "node:fs"
import { join } from "node:path"
import { writeEncrypted } from "./store"

loadIsolatedEnv()

async function main() {
  const destination = process.env.BACKUP_DESTINATION || "local"
  const key = process.env.BACKUP_KEY || ""
  const url = process.env.BACKUP_SUPABASE_URL || ""
  const apiKey = process.env.BACKUP_SUPABASE_KEY || ""
  const onActions = process.env.GITHUB_ACTIONS === "true"
  if (destination === "google-drive" && !driveReady()) {
    stop("Backup não executado. Google Drive ainda não está autorizado. Nenhum dado foi lido nem enviado.", false)
  }
  if (destination !== "google-drive" && !process.env.BACKUP_DIR) {
    stop("Defina BACKUP_DIR fora do repositório.", false)
  }
  if (onActions && destination !== "google-drive") {
    stop("Backup não executado. No GitHub o backup só segue para o Google Drive. Nada foi copiado.", false)
  }
  if (!key || !url || !apiKey) {
    stop("Backup não executado. Defina BACKUP_KEY, BACKUP_SUPABASE_URL e BACKUP_SUPABASE_KEY do projeto isolado.", false)
  }
  const tables = listEnv("BACKUP_TABLES")
  const buckets = listEnv("BACKUP_BUCKETS")
  const full = process.env.BACKUP_SCOPE === "full"
  const snapshot = await exportSnapshot({ url, key: apiKey, tables, buckets, full })
  const counts = snapshotCounts(snapshot)
  let location = "google-drive"
  if (destination !== "google-drive") {
    const stored = writeEncrypted(process.env.BACKUP_DIR || "", snapshot, key)
    location = stored.fileName
    const sidecar = readFileSync(join(process.env.BACKUP_DIR || "", `${stored.fileName}.sha256`), "utf8").trim()
    if (sidecar !== stored.sha256) throw new Error("A conferência local do SHA-256 falhou.")
  }
  if (destination === "google-drive") {
    const { encryptBundle } = await import("../../lib/backup/archive")
    const encrypted = encryptBundle(
      { createdAt: snapshot.createdAt, files: [{ name: "snapshot.json", body: JSON.stringify(snapshot) }] },
      key,
    )
    await uploadEncrypted(`saloniza-${snapshot.createdAt.replace(/[:.]/g, "-")}.bin`, encrypted.payload, snapshot.createdAt)
  }
  console.log(`backup ok tabelas=${counts.tables} linhas=${counts.rows} arquivos=${counts.objects} destino=${location}`)
}

function listEnv(name: string) {
  return (process.env[name] || "")
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean)
}

function stop(message: string, soft: boolean): never {
  console.error(message)
  process.exitCode = soft ? 0 : 1
  throw new Error(message)
}

function loadIsolatedEnv() {
  if (!existsSync(".env.isolated")) return
  const force = process.env.BACKUP_USE_ISOLATED === "1"
  for (const line of readFileSync(".env.isolated", "utf8").split(/\r?\n/)) {
    const match = /^([A-Z0-9_]+)=(.*)$/.exec(line)
    if (!match || (!force && process.env[match[1]])) continue
    process.env[match[1]] = match[2]
  }
}

main().catch((error: unknown) => {
  if (process.exitCode !== undefined) return
  const message = error instanceof Error ? error.message : "falha desconhecida"
  console.error(message)
  process.exitCode = 1
})

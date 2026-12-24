import { createHash } from "node:crypto"
import { mkdtempSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { encryptBundle } from "./archive"
import { driveReady, uploadEncrypted } from "./drive"
import { applySnapshot, exportSnapshot, isPrivilegedBackupKey } from "./remote"
import { assertIsolatedProject, assertProductionProject, assertSnapshot, snapshotCounts, type Snapshot } from "./snapshot"
import { readEncrypted, writeEncrypted } from "../../scripts/backup/store"

export const PRODUCTION_REF = "lwtmajevcszsnhirowkx"
export const ISOLATED_REF = "pmxinsxnkjampxotsiek"

export type ProductionBackupMode = "validate" | "simulate" | "execute" | "restore"

export type ProductionBackupConfig = {
  mode: ProductionBackupMode
  authorized: boolean
  execute: boolean
  url: string
  key: string
  backupKey: string
  destination: string
  dir: string
  isolatedUrl: string
  isolatedKey: string
}

const SEPARATE_SECRETS = [
  "auth.users",
  "auth.identities",
  "auth.mfa_factors",
  "vault.secrets",
  "salon_integration_secrets",
  "platform_admins",
  "platform_admin_mfa",
  "platform_admin_recovery_codes",
  "Vercel environment",
  "ADMIN_SESSION_GATE",
  "ADMIN_MFA_KEY",
  "ASAAS_API_KEY",
  "saloniza_integration_key",
]

export function readProductionBackupConfig(env: NodeJS.ProcessEnv = process.env): ProductionBackupConfig {
  const mode = (env.PRODUCTION_BACKUP_MODE || "execute") as ProductionBackupMode
  return {
    mode: ["validate", "simulate", "execute", "restore"].includes(mode) ? mode : "validate",
    authorized: env.PRODUCTION_BACKUP_AUTHORIZED === "1",
    execute: env.PRODUCTION_BACKUP_EXECUTE === "1",
    url: env.PRODUCTION_BACKUP_URL || "",
    key: env.PRODUCTION_BACKUP_KEY || "",
    backupKey: env.BACKUP_KEY || env.PRODUCTION_BACKUP_CIPHER_KEY || "",
    destination: env.BACKUP_DESTINATION || "local",
    dir: env.BACKUP_DIR || env.PRODUCTION_BACKUP_DIR || "",
    isolatedUrl: env.BACKUP_SUPABASE_URL || "",
    isolatedKey: env.BACKUP_SUPABASE_KEY || "",
  }
}

export function validateProductionBackupConfig(config: ProductionBackupConfig) {
  const problems: string[] = []
  if (!["validate", "simulate", "execute", "restore"].includes(config.mode)) {
    problems.push("PRODUCTION_BACKUP_MODE precisa ser validate, simulate, execute ou restore.")
  }
  if (config.mode === "simulate") {
    if (!config.isolatedUrl) problems.push("A simulação exige BACKUP_SUPABASE_URL do laboratório.")
    else {
      try {
        assertIsolatedProject(config.isolatedUrl)
      } catch (error) {
        problems.push(error instanceof Error ? error.message : "A simulação recusou a URL.")
      }
    }
    if (!config.backupKey) problems.push("A simulação exige BACKUP_KEY.")
    if (!config.dir) problems.push("A simulação exige BACKUP_DIR fora do repositório.")
  }
  if (config.mode === "execute" || config.mode === "restore") {
    if (!config.authorized) problems.push("Backup de produção não autorizado. Nenhum dado foi lido.")
    if (!config.execute) problems.push("A cópia de produção permanece desligada. Falta PRODUCTION_BACKUP_EXECUTE=1.")
    try {
      assertProductionProject(config.url)
    } catch (error) {
      problems.push(error instanceof Error ? error.message : "A URL de produção foi recusada.")
    }
    if (!config.key) problems.push("Defina PRODUCTION_BACKUP_KEY.")
    if (!config.backupKey) problems.push("Defina BACKUP_KEY.")
    if (config.destination === "google-drive" && !driveReady()) {
      problems.push("Google Drive ainda não está autorizado. Nenhum dado foi lido nem enviado.")
    }
    if (config.destination !== "google-drive" && !config.dir) {
      problems.push("Defina BACKUP_DIR fora do repositório.")
    }
  }
  if (config.mode === "validate") {
    if (config.url) {
      try {
        assertProductionProject(config.url)
      } catch (error) {
        problems.push(error instanceof Error ? error.message : "A URL de produção foi recusada.")
      }
    }
    if (config.isolatedUrl) {
      try {
        assertIsolatedProject(config.isolatedUrl)
      } catch (error) {
        problems.push(error instanceof Error ? error.message : "A URL isolada foi recusada.")
      }
    }
  }
  return problems
}

export function productionBackupManifest(snapshot: Snapshot) {
  return {
    createdAt: snapshot.createdAt,
    tables: snapshot.tables.map((table) => ({ name: table.name, rows: table.rows.length, sha256: table.sha256 })),
    objects: snapshot.objects.map((object) => ({ bucket: object.bucket, path: object.path, sha256: object.sha256 })),
    excluded: [...new Set([...(snapshot.excluded || []), ...SEPARATE_SECRETS])],
    separate: {
      auth: "Usuários, identidades e fatores ficam fora do pacote e precisam de guarda própria.",
      vault: "Segredos do Vault e da integração não entram na cópia.",
      env: "Variáveis da Vercel e chaves de cifra ficam fora do arquivo.",
    },
  }
}

export async function alertBackupFailure(message: string) {
  const target = process.env.BACKUP_ALERT_URL || ""
  console.error(message)
  if (!target) return
  try {
    await fetch(target, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ source: "saloniza-backup", ok: false, message }),
      signal: AbortSignal.timeout(8000),
    })
  } catch {
    console.error("O alerta de falha do backup não foi entregue.")
  }
}

export async function simulateProductionBackup(config: ProductionBackupConfig) {
  const problems = validateProductionBackupConfig({ ...config, mode: "simulate" })
  if (problems.length) throw new Error(problems[0])
  const snapshot = config.isolatedKey && isPrivilegedBackupKey(config.isolatedKey)
    ? await exportSnapshot({
        url: config.isolatedUrl,
        key: config.isolatedKey,
        tables: ["salons", "clients", "service_appointments", "client_payments"],
        buckets: [],
        full: false,
      })
    : fictionalProductionSnapshot()
  assertSnapshot(snapshot)
  const stored = writeEncrypted(config.dir, snapshot, config.backupKey)
  const restored = readEncrypted(config.dir, config.backupKey, stored.fileName)
  assertSnapshot(restored)
  const manifest = productionBackupManifest(restored)
  const digest = createHash("sha256").update(JSON.stringify(manifest)).digest("hex")
  return { stored, counts: snapshotCounts(restored), manifest, digest }
}

export async function executeProductionBackup(config: ProductionBackupConfig) {
  const problems = validateProductionBackupConfig({ ...config, mode: "execute" })
  if (problems.length) throw new Error(problems[0])
  const snapshot = await exportSnapshot(
    { url: config.url, key: config.key, tables: [], buckets: [], full: true },
    assertProductionProject,
  )
  const manifest = productionBackupManifest(snapshot)
  if (config.destination === "google-drive") {
    const encrypted = encryptBundle(
      {
        createdAt: snapshot.createdAt,
        files: [
          { name: "snapshot.json", body: JSON.stringify(snapshot) },
          { name: "manifest.json", body: JSON.stringify(manifest) },
        ],
      },
      config.backupKey,
    )
    await uploadEncrypted(`saloniza-prod-${snapshot.createdAt.replace(/[:.]/g, "-")}.bin`, encrypted.payload, snapshot.createdAt)
    return { location: "google-drive", counts: snapshotCounts(snapshot), manifest }
  }
  const stored = writeEncrypted(config.dir, snapshot, config.backupKey)
  return { location: stored.fileName, counts: snapshotCounts(snapshot), manifest }
}

export async function restoreProductionBackup(config: ProductionBackupConfig) {
  const problems = validateProductionBackupConfig({ ...config, mode: "restore" })
  if (problems.length) throw new Error(problems[0])
  const snapshot = readEncrypted(config.dir, config.backupKey)
  assertSnapshot(snapshot)
  await applySnapshot(
    { url: config.url, key: config.key, tables: [], buckets: [], full: true },
    snapshot,
    assertProductionProject,
  )
  return snapshotCounts(snapshot)
}

export function fictionalProductionSnapshot(): Snapshot {
  const rows = [{ id: "salon-lab", owner_id: "owner-lab", name: "Salão Fictício", booking_slug: "salao-ficticio" }]
  const clients = [{ id: "client-lab", owner_id: "owner-lab", name: "Cliente Fictício" }]
  const appointments = [{ id: "appt-lab", owner_id: "owner-lab", client_id: "client-lab", scheduled_at: "2026-12-20" }]
  const payments = [{ id: "pay-lab", owner_id: "owner-lab", client_id: "client-lab", amount: 100 }]
  return {
    createdAt: new Date().toISOString(),
    tables: [
      { name: "salons", rows, sha256: createHash("sha256").update(JSON.stringify(rows)).digest("hex") },
      { name: "clients", rows: clients, sha256: createHash("sha256").update(JSON.stringify(clients)).digest("hex") },
      { name: "service_appointments", rows: appointments, sha256: createHash("sha256").update(JSON.stringify(appointments)).digest("hex") },
      { name: "client_payments", rows: payments, sha256: createHash("sha256").update(JSON.stringify(payments)).digest("hex") },
    ],
    objects: [],
    excluded: SEPARATE_SECRETS,
  }
}

export function isolatedTempDir() {
  return mkdtempSync(join(tmpdir(), "saloniza-prod-backup-"))
}

export function removeTempDir(dir: string) {
  rmSync(dir, { recursive: true, force: true })
}

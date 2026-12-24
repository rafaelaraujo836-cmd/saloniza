import { createHash } from "node:crypto"
import { mkdtempSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { downloadEncryptedPackage, driveReady, missingDriveSettings, uploadEncrypted } from "./drive"
import { applySnapshot, exportSnapshot, isPrivilegedBackupKey } from "./remote"
import { assertIsolatedProject, assertProductionProject, assertSnapshot, snapshotCounts, type Snapshot } from "./snapshot"
import {
  readSelectedEncrypted,
  recoverDriveEquivalentPackage,
  sealPackage,
  writeEncrypted,
} from "../../scripts/backup/store"

export const PRODUCTION_REF = "lwtmajevcszsnhirowkx"
export const ISOLATED_REF = "pmxinsxnkjampxotsiek"

export type ProductionBackupMode = "validate" | "simulate" | "execute" | "restore" | "rehearse"

export type ProductionBackupConfig = {
  mode: ProductionBackupMode
  authorized: boolean
  execute: boolean
  restoreAuthorized: boolean
  restoreExecute: boolean
  url: string
  key: string
  backupKey: string
  destination: string
  dir: string
  isolatedUrl: string
  isolatedKey: string
  backupFile: string
  driveFileId: string
  driveFileName: string
  rehearseApply: boolean
}

export type ConfigAssessment = {
  problems: string[]
  missing: string[]
  warnings: string[]
  status: "incompleta" | "parcial" | "pronta"
  readyForExecute: boolean
  readyForRestore: boolean
  readyForRehearse: boolean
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

const MODES: ProductionBackupMode[] = ["validate", "simulate", "execute", "restore", "rehearse"]

export function readProductionBackupConfig(env: NodeJS.ProcessEnv = process.env): ProductionBackupConfig {
  const mode = (env.PRODUCTION_BACKUP_MODE || "execute") as ProductionBackupMode
  return {
    mode: MODES.includes(mode) ? mode : "validate",
    authorized: env.PRODUCTION_BACKUP_AUTHORIZED === "1",
    execute: env.PRODUCTION_BACKUP_EXECUTE === "1",
    restoreAuthorized: env.PRODUCTION_RESTORE_AUTHORIZED === "1",
    restoreExecute: env.PRODUCTION_RESTORE_EXECUTE === "1",
    url: env.PRODUCTION_BACKUP_URL || "",
    key: env.PRODUCTION_BACKUP_KEY || "",
    backupKey: env.BACKUP_KEY || env.PRODUCTION_BACKUP_CIPHER_KEY || "",
    destination: env.BACKUP_DESTINATION || "local",
    dir: env.BACKUP_DIR || env.PRODUCTION_BACKUP_DIR || "",
    isolatedUrl: env.BACKUP_SUPABASE_URL || env.PRODUCTION_REHEARSE_URL || "",
    isolatedKey: env.BACKUP_SUPABASE_KEY || env.PRODUCTION_REHEARSE_KEY || "",
    backupFile: env.PRODUCTION_BACKUP_FILE || env.BACKUP_FILE || "",
    driveFileId: env.PRODUCTION_DRIVE_FILE_ID || "",
    driveFileName: env.PRODUCTION_DRIVE_FILE_NAME || "",
    rehearseApply: env.PRODUCTION_REHEARSE_APPLY === "1",
  }
}

export function assessProductionBackupConfig(config: ProductionBackupConfig, env: NodeJS.ProcessEnv = process.env): ConfigAssessment {
  const problems: string[] = []
  const missing: string[] = []
  const warnings: string[] = []

  if (!MODES.includes(config.mode)) {
    problems.push("PRODUCTION_BACKUP_MODE precisa ser validate, simulate, execute, restore ou rehearse.")
  }

  if (!config.url) missing.push("PRODUCTION_BACKUP_URL")
  else {
    try {
      assertProductionProject(config.url)
    } catch (error) {
      problems.push(error instanceof Error ? error.message : "A URL de produção foi recusada.")
    }
  }
  if (!config.key) missing.push("PRODUCTION_BACKUP_KEY")
  if (!config.backupKey) missing.push("BACKUP_KEY")
  if (config.destination === "google-drive") {
    missing.push(...missingDriveSettings())
  } else if (!config.dir) {
    missing.push("BACKUP_DIR")
  }
  if (!config.isolatedUrl) missing.push("BACKUP_SUPABASE_URL")
  else {
    try {
      assertIsolatedProject(config.isolatedUrl)
    } catch (error) {
      problems.push(error instanceof Error ? error.message : "A URL isolada foi recusada.")
    }
  }
  if (!env.BACKUP_ALERT_URL) warnings.push("BACKUP_ALERT_URL ausente. A falha será registrada só no processo.")

  if (config.mode === "simulate") {
    if (!config.isolatedUrl) problems.push("A simulação exige BACKUP_SUPABASE_URL do laboratório.")
    if (!config.backupKey) problems.push("A simulação exige BACKUP_KEY.")
    if (!config.dir) problems.push("A simulação exige BACKUP_DIR fora do repositório.")
  }

  if (config.mode === "execute") {
    if (!config.authorized) problems.push("Backup de produção não autorizado. Nenhum dado foi lido.")
    if (!config.execute) problems.push("A cópia de produção permanece desligada. Falta PRODUCTION_BACKUP_EXECUTE=1.")
    if (!config.url) problems.push("Defina PRODUCTION_BACKUP_URL.")
    if (!config.key) problems.push("Defina PRODUCTION_BACKUP_KEY.")
    if (!config.backupKey) problems.push("Defina BACKUP_KEY.")
    if (config.destination === "google-drive" && !driveReady()) {
      problems.push("Google Drive ainda não está autorizado. Nenhum dado foi lido nem enviado.")
    }
    if (config.destination !== "google-drive" && !config.dir) {
      problems.push("Defina BACKUP_DIR fora do repositório.")
    }
  }

  if (config.mode === "restore") {
    if (!config.restoreAuthorized) problems.push("Restauração de produção não autorizada. A autorização de backup não libera a restauração.")
    if (!config.restoreExecute) problems.push("A restauração de produção permanece desligada. Falta PRODUCTION_RESTORE_EXECUTE=1.")
    if (!config.url) problems.push("Defina PRODUCTION_BACKUP_URL.")
    if (!config.key) problems.push("Defina PRODUCTION_BACKUP_KEY.")
    if (!config.backupKey) problems.push("Defina BACKUP_KEY.")
    problems.push(...selectionProblems(config))
    if (usesDrive(config) && !driveReady()) problems.push("Google Drive ainda não está autorizado. Nenhum pacote foi baixado.")
    if (!usesDrive(config) && !config.dir) problems.push("Defina BACKUP_DIR fora do repositório.")
  }

  if (config.mode === "rehearse") {
    if (!config.backupKey) problems.push("O ensaio exige BACKUP_KEY.")
    if (!config.isolatedUrl) problems.push("O ensaio exige BACKUP_SUPABASE_URL do ambiente segregado.")
    else {
      try {
        assertIsolatedProject(config.isolatedUrl)
      } catch (error) {
        problems.push(error instanceof Error ? error.message : "O ensaio recusou a URL.")
      }
      try {
        assertProductionProject(config.isolatedUrl)
        problems.push("O ensaio recusa escrever no projeto de produção.")
      } catch {
        // A URL de produção já foi recusada pelo guarda isolado.
      }
    }
    problems.push(...selectionProblems(config))
    if (usesDrive(config) && !driveReady()) problems.push("Google Drive ainda não está autorizado. Nenhum pacote foi baixado.")
    if (!usesDrive(config) && !config.dir) problems.push("Defina BACKUP_DIR fora do repositório.")
    if (config.rehearseApply && !config.isolatedKey) problems.push("O ensaio com gravação exige BACKUP_SUPABASE_KEY do ambiente segregado.")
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

  const uniqueMissing = [...new Set(missing)]
  const uniqueProblems = [...new Set(problems)]
  const readyForExecute = uniqueProblems.length === 0 && uniqueMissing.length === 0 && Boolean(config.url && config.key && config.backupKey && (config.destination === "google-drive" ? driveReady() : config.dir))
  const readyForRestore = Boolean(
    config.url &&
      config.key &&
      config.backupKey &&
      hasExplicitSelection(config) &&
      (usesDrive(config) ? driveReady() : config.dir),
  )
  const readyForRehearse = Boolean(config.backupKey && config.isolatedUrl && hasExplicitSelection(config) && (usesDrive(config) ? driveReady() : config.dir))
  const configuredBits = [config.url, config.key, config.backupKey, config.dir, config.isolatedUrl].filter(Boolean).length
  let status: ConfigAssessment["status"] = "incompleta"
  if (readyForExecute) status = "pronta"
  else if (configuredBits > 0) status = "parcial"

  return {
    problems: uniqueProblems,
    missing: uniqueMissing,
    warnings,
    status,
    readyForExecute,
    readyForRestore,
    readyForRehearse,
  }
}

export function validateProductionBackupConfig(config: ProductionBackupConfig) {
  return assessProductionBackupConfig(config).problems
}

export function productionBackupManifest(snapshot: Snapshot) {
  return {
    createdAt: snapshot.createdAt,
    kind: "api-export",
    coverage: {
      included: "Linhas das tabelas expostas pela API REST e objetos do Storage listados com a chave usada.",
      excluded:
        "Não é uma cópia completa de PostgreSQL. Ficam de fora estrutura, funções, políticas, gatilhos, extensões, esquemas privados, Auth, Vault e variáveis do servidor.",
    },
    tables: snapshot.tables.map((table) => ({ name: table.name, rows: table.rows.length, sha256: table.sha256 })),
    objects: snapshot.objects.map((object) => ({ bucket: object.bucket, path: object.path, sha256: object.sha256 })),
    excluded: [...new Set([...(snapshot.excluded || []), ...SEPARATE_SECRETS])],
    separate: {
      auth: "Usuários, identidades e fatores ficam fora do pacote e precisam de guarda própria.",
      vault: "Segredos do Vault e da integração não entram na cópia.",
      env: "Variáveis da Vercel e chaves de cifra ficam fora do arquivo.",
      postgres: "Uma cópia completa exige dump do PostgreSQL com estrutura, funções, políticas e esquemas privados.",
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
  const manifest = productionBackupManifest(snapshot)
  const stored = writeEncrypted(config.dir, snapshot, config.backupKey, {
    extraFiles: [{ name: "manifest.json", body: JSON.stringify(manifest) }],
  })
  const restored = readSelectedEncrypted(config.dir, config.backupKey, stored.fileName)
  assertSnapshot(restored)
  const digest = createHash("sha256").update(JSON.stringify(productionBackupManifest(restored))).digest("hex")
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
  const sealed = sealPackage(snapshot, config.backupKey, {
    prefix: "saloniza-prod-",
    extraFiles: [{ name: "manifest.json", body: JSON.stringify(manifest) }],
  })
  if (config.destination === "google-drive") {
    await uploadEncrypted(sealed.fileName, sealed.payload, snapshot.createdAt, {
      tables: sealed.meta.tables,
      rows: sealed.meta.rows,
      objects: sealed.meta.objects,
    })
    return { location: "google-drive", fileName: sealed.fileName, counts: snapshotCounts(snapshot), manifest }
  }
  const stored = writeEncrypted(config.dir, snapshot, config.backupKey, {
    prefix: "saloniza-prod-",
    extraFiles: [{ name: "manifest.json", body: JSON.stringify(manifest) }],
  })
  return { location: stored.fileName, fileName: stored.fileName, counts: snapshotCounts(snapshot), manifest }
}

export async function restoreProductionBackup(config: ProductionBackupConfig) {
  const problems = validateProductionBackupConfig({ ...config, mode: "restore" })
  if (problems.length) throw new Error(problems[0])
  const snapshot = await loadSelectedSnapshot(config)
  assertSnapshot(snapshot)
  await applySnapshot(
    { url: config.url, key: config.key, tables: [], buckets: [], full: true },
    snapshot,
    assertProductionProject,
  )
  return snapshotCounts(snapshot)
}

export async function rehearseProductionBackup(config: ProductionBackupConfig) {
  const problems = validateProductionBackupConfig({ ...config, mode: "rehearse" })
  if (problems.length) throw new Error(problems[0])
  assertIsolatedProject(config.isolatedUrl)
  const snapshot = await loadSelectedSnapshot(config)
  assertSnapshot(snapshot)
  if (config.rehearseApply) {
    if (!config.isolatedKey) throw new Error("O ensaio com gravação exige BACKUP_SUPABASE_KEY do ambiente segregado.")
    await applySnapshot(
      { url: config.isolatedUrl, key: config.isolatedKey, tables: [], buckets: [], full: true },
      snapshot,
      assertIsolatedProject,
    )
  }
  return snapshotCounts(snapshot)
}

export async function loadSelectedSnapshot(config: ProductionBackupConfig) {
  if (!hasExplicitSelection(config)) {
    throw new Error("Selecione explicitamente o backup. A restauração não escolhe o último arquivo disponível.")
  }
  if (usesDrive(config)) {
    const downloaded = await downloadEncryptedPackage({
      fileId: config.driveFileId || undefined,
      fileName: config.driveFileName || config.backupFile || undefined,
    })
    return recoverDriveEquivalentPackage(downloaded, config.backupKey)
  }
  return readSelectedEncrypted(config.dir, config.backupKey, config.backupFile)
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

function hasExplicitSelection(config: ProductionBackupConfig) {
  return Boolean(config.backupFile || config.driveFileId || config.driveFileName)
}

function usesDrive(config: ProductionBackupConfig) {
  return Boolean(config.driveFileId || config.driveFileName || config.destination === "google-drive")
}

function selectionProblems(config: ProductionBackupConfig) {
  if (hasExplicitSelection(config)) return []
  return ["Selecione explicitamente o backup com PRODUCTION_BACKUP_FILE, PRODUCTION_DRIVE_FILE_NAME ou PRODUCTION_DRIVE_FILE_ID."]
}

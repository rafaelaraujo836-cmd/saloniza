import assert from "node:assert/strict"
import { spawnSync } from "node:child_process"
import { randomBytes } from "node:crypto"
import { describe, it } from "node:test"
import { parseContentRange } from "../lib/backup/remote.ts"
import {
  assessProductionBackupConfig,
  fictionalProductionSnapshot,
  isolatedTempDir,
  loadSelectedSnapshot,
  productionBackupManifest,
  readProductionBackupConfig,
  rehearseProductionBackup,
  removeTempDir,
  simulateProductionBackup,
  validateProductionBackupConfig,
} from "../lib/backup/production.ts"
import { assertIsolatedProject, assertProductionProject, assertSnapshot } from "../lib/backup/snapshot.ts"
import { readEncrypted, readSelectedEncrypted, recoverDriveEquivalentPackage, sealPackage, writeEncrypted, writePackageFiles } from "../scripts/backup/store.ts"

function baseConfig(overrides: Record<string, unknown> = {}) {
  return {
    mode: "simulate" as const,
    authorized: false,
    execute: false,
    restoreAuthorized: false,
    restoreExecute: false,
    url: "",
    key: "",
    backupKey: "",
    destination: "local",
    dir: "",
    isolatedUrl: "https://pmxinsxnkjampxotsiek.supabase.co",
    isolatedKey: "",
    backupFile: "",
    driveFileId: "",
    driveFileName: "",
    rehearseApply: false,
    ...overrides,
  }
}

describe("backup de produção", () => {
  it("permanece desligado sem autorização e não parece concluído", () => {
    const result = spawnSync(process.execPath, ["--import", "tsx", "scripts/backup/production.ts"], {
      encoding: "utf8",
      env: { ...process.env, PRODUCTION_BACKUP_MODE: "execute", PRODUCTION_BACKUP_AUTHORIZED: "", PRODUCTION_BACKUP_EXECUTE: "", PRODUCTION_BACKUP_URL: "" },
    })
    assert.equal(result.status, 1)
    assert.match(result.stderr, /não autorizado/)
    assert.doesNotMatch(result.stderr + result.stdout, /backup ok/)
  })

  it("recusa o laboratório na rotina de produção e a produção na rotina isolada", () => {
    assert.throws(() => assertProductionProject("https://pmxinsxnkjampxotsiek.supabase.co"), /produção/)
    assert.throws(() => assertIsolatedProject("https://lwtmajevcszsnhirowkx.supabase.co"), /isolado/)
    assert.doesNotThrow(() => assertProductionProject("https://lwtmajevcszsnhirowkx.supabase.co"))
  })

  it("simula pelo script sem autorizar a cópia de produção", () => {
    const dir = isolatedTempDir()
    const key = randomBytes(32).toString("base64")
    try {
      const result = spawnSync(process.execPath, ["--import", "tsx", "scripts/backup/production.ts"], {
        encoding: "utf8",
        env: {
          ...process.env,
          PRODUCTION_BACKUP_MODE: "simulate",
          PRODUCTION_BACKUP_AUTHORIZED: "",
          PRODUCTION_BACKUP_EXECUTE: "",
          BACKUP_SUPABASE_URL: "https://pmxinsxnkjampxotsiek.supabase.co",
          BACKUP_SUPABASE_KEY: "",
          BACKUP_KEY: key,
          BACKUP_DIR: dir,
        },
      })
      assert.equal(result.status, 0, result.stderr)
      assert.match(result.stdout, /simulacao ok/)
      assert.doesNotMatch(result.stdout + result.stderr, /backup ok/)
    } finally {
      removeTempDir(dir)
    }
  })

  it("distingue validação parcial de configuração pronta e lista o que falta", () => {
    const partial = assessProductionBackupConfig(readProductionBackupConfig({
      PRODUCTION_BACKUP_MODE: "validate",
      PRODUCTION_BACKUP_URL: "https://lwtmajevcszsnhirowkx.supabase.co",
      BACKUP_SUPABASE_URL: "https://pmxinsxnkjampxotsiek.supabase.co",
    }))
    assert.equal(partial.status, "parcial")
    assert.equal(partial.readyForExecute, false)
    assert.equal(partial.missing.includes("PRODUCTION_BACKUP_KEY"), true)
    assert.equal(partial.missing.includes("BACKUP_KEY"), true)

    const incomplete = spawnSync(process.execPath, ["--import", "tsx", "scripts/backup/production.ts"], {
      encoding: "utf8",
      env: { ...process.env, PRODUCTION_BACKUP_MODE: "validate", PRODUCTION_BACKUP_URL: "", PRODUCTION_BACKUP_KEY: "", BACKUP_KEY: "", BACKUP_DIR: "", BACKUP_SUPABASE_URL: "" },
    })
    assert.equal(incomplete.status, 1)
    assert.match(incomplete.stderr, /validacao incompleta|ausente: PRODUCTION_BACKUP_URL/)
    assert.doesNotMatch(incomplete.stdout, /pronta para execucao/)

    const dir = isolatedTempDir()
    try {
      const ready = assessProductionBackupConfig(readProductionBackupConfig({
        PRODUCTION_BACKUP_MODE: "validate",
        PRODUCTION_BACKUP_URL: "https://lwtmajevcszsnhirowkx.supabase.co",
        PRODUCTION_BACKUP_KEY: "service-ficticia",
        BACKUP_KEY: randomBytes(32).toString("base64"),
        BACKUP_DIR: dir,
        BACKUP_SUPABASE_URL: "https://pmxinsxnkjampxotsiek.supabase.co",
        BACKUP_DESTINATION: "local",
      }))
      assert.equal(ready.status, "pronta")
      assert.equal(ready.readyForExecute, true)
    } finally {
      removeTempDir(dir)
    }
  })

  it("separa autorização de backup e de restauração e exige arquivo explícito", () => {
    const restoreWithBackupFlags = validateProductionBackupConfig(readProductionBackupConfig({
      PRODUCTION_BACKUP_MODE: "restore",
      PRODUCTION_BACKUP_AUTHORIZED: "1",
      PRODUCTION_BACKUP_EXECUTE: "1",
      PRODUCTION_BACKUP_URL: "https://lwtmajevcszsnhirowkx.supabase.co",
      PRODUCTION_BACKUP_KEY: "service-ficticia",
      BACKUP_KEY: randomBytes(32).toString("base64"),
      BACKUP_DIR: "D:\\saloniza-restore-check",
    }))
    assert.equal(restoreWithBackupFlags.some((item) => /Restauração de produção não autorizada/.test(item)), true)
    assert.equal(restoreWithBackupFlags.some((item) => /Selecione explicitamente/.test(item)), true)

    const denied = spawnSync(process.execPath, ["--import", "tsx", "scripts/backup/production.ts"], {
      encoding: "utf8",
      env: {
        ...process.env,
        PRODUCTION_BACKUP_MODE: "restore",
        PRODUCTION_BACKUP_AUTHORIZED: "1",
        PRODUCTION_BACKUP_EXECUTE: "1",
        PRODUCTION_RESTORE_AUTHORIZED: "",
        PRODUCTION_RESTORE_EXECUTE: "",
      },
    })
    assert.equal(denied.status, 1)
    assert.match(denied.stderr, /Restauração de produção não autorizada/)
    assert.doesNotMatch(denied.stdout + denied.stderr, /restauracao ok/)
  })

  it("simula cifra, integridade e restauração local com dados fictícios", async () => {
    const dir = isolatedTempDir()
    const key = randomBytes(32).toString("base64")
    try {
      const snapshot = fictionalProductionSnapshot()
      assertSnapshot(snapshot)
      const stored = writeEncrypted(dir, snapshot, key)
      const restored = readEncrypted(dir, key, stored.fileName)
      assert.equal(restored.tables.find((table) => table.name === "client_payments")?.rows[0]?.amount, 100)
      const manifest = productionBackupManifest(restored)
      assert.equal(manifest.excluded.includes("auth.users"), true)
      assert.equal(manifest.excluded.includes("vault.secrets"), true)
      assert.match(manifest.coverage.excluded, /Não é uma cópia completa de PostgreSQL/)
      const simulated = await simulateProductionBackup(baseConfig({ backupKey: key, dir }))
      assert.equal(simulated.counts.tables, 4)
    } finally {
      removeTempDir(dir)
    }
  })

  it("recupera um pacote equivalente ao enviado ao Drive com os arquivos de integridade", async () => {
    const dir = isolatedTempDir()
    const key = randomBytes(32).toString("base64")
    try {
      const snapshot = fictionalProductionSnapshot()
      const manifest = productionBackupManifest(snapshot)
      const sealed = sealPackage(snapshot, key, {
        prefix: "saloniza-prod-",
        extraFiles: [{ name: "manifest.json", body: JSON.stringify(manifest) }],
      })
      writePackageFiles(dir, sealed)
      const recovered = recoverDriveEquivalentPackage(
        {
          fileName: sealed.fileName,
          payload: sealed.payload,
          sha256: sealed.sha256,
          meta: JSON.stringify(sealed.meta),
        },
        key,
      )
      assert.equal(recovered.tables.find((table) => table.name === "clients")?.rows[0]?.name, "Cliente Fictício")
      const selected = await loadSelectedSnapshot(baseConfig({
        backupKey: key,
        dir,
        backupFile: sealed.fileName,
        destination: "local",
      }))
      assert.equal(selected.tables.length, 4)
      assert.throws(() => readSelectedEncrypted(dir, key, ""), /Selecione explicitamente/)
      assert.throws(
        () => recoverDriveEquivalentPackage({ fileName: sealed.fileName, payload: sealed.payload, sha256: "" }, key),
        /SHA-256/,
      )
      const rehearsed = await rehearseProductionBackup(baseConfig({
        mode: "rehearse",
        backupKey: key,
        dir,
        backupFile: sealed.fileName,
        isolatedUrl: "https://pmxinsxnkjampxotsiek.supabase.co",
        rehearseApply: false,
      }))
      assert.equal(rehearsed.rows, 4)
    } finally {
      removeTempDir(dir)
    }
  })

  it("lê o total da paginação pelo Content-Range", () => {
    assert.deepEqual(parseContentRange("0-999/2500"), { start: 0, end: 999, total: 2500 })
    assert.deepEqual(parseContentRange("items 1000-1499/1500"), { start: 1000, end: 1499, total: 1500 })
    assert.equal(parseContentRange(null), null)
  })
})

import assert from "node:assert/strict"
import { spawnSync } from "node:child_process"
import { randomBytes } from "node:crypto"
import { describe, it } from "node:test"
import {
  fictionalProductionSnapshot,
  isolatedTempDir,
  productionBackupManifest,
  readProductionBackupConfig,
  removeTempDir,
  simulateProductionBackup,
  validateProductionBackupConfig,
} from "../lib/backup/production.ts"
import { assertIsolatedProject, assertProductionProject, assertSnapshot } from "../lib/backup/snapshot.ts"
import { readEncrypted, writeEncrypted } from "../scripts/backup/store.ts"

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

  it("valida a configuração sem ler o banco", () => {
    const problems = validateProductionBackupConfig(readProductionBackupConfig({
      PRODUCTION_BACKUP_MODE: "validate",
      PRODUCTION_BACKUP_URL: "https://lwtmajevcszsnhirowkx.supabase.co",
      BACKUP_SUPABASE_URL: "https://pmxinsxnkjampxotsiek.supabase.co",
    }))
    assert.deepEqual(problems, [])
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
      const simulated = await simulateProductionBackup({
        mode: "simulate",
        authorized: false,
        execute: false,
        url: "",
        key: "",
        backupKey: key,
        destination: "local",
        dir,
        isolatedUrl: "https://pmxinsxnkjampxotsiek.supabase.co",
        isolatedKey: "",
      })
      assert.equal(simulated.counts.tables, 4)
    } finally {
      removeTempDir(dir)
    }
  })
})

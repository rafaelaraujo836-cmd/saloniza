import assert from "node:assert/strict"
import { spawnSync } from "node:child_process"
import { describe, it } from "node:test"

describe("backup skip", () => {
  it("não trata a rotina de produção como cópia concluída", () => {
    const result = spawnSync(process.execPath, ["--import", "tsx", "scripts/backup/production.ts"], {
      encoding: "utf8",
      env: { ...process.env, PRODUCTION_BACKUP_MODE: "execute", PRODUCTION_BACKUP_AUTHORIZED: "", PRODUCTION_BACKUP_EXECUTE: "", PRODUCTION_BACKUP_URL: "" },
    })
    assert.equal(result.status, 1)
    assert.match(result.stderr, /não autorizado/)
    assert.doesNotMatch(result.stderr + result.stdout, /backup ok|concluíd/i)
  })
})

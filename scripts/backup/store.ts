import { createHash } from "node:crypto"
import { existsSync, mkdirSync, readdirSync, readFileSync, unlinkSync, writeFileSync } from "node:fs"
import { join, resolve } from "node:path"
import { decryptBundle, encryptBundle, planRetention, type BackupBundle } from "../../lib/backup/archive"
import { assertSnapshot, type Snapshot } from "../../lib/backup/snapshot"

export type StoredBackup = {
  fileName: string
  sha256: string
  bytes: number
}

type Meta = { createdAt: string; sha256: string; bytes: number; tables: number; rows: number; objects: number }

export function assertOutsideRepo(dir: string) {
  const target = resolve(dir)
  const repo = resolve(process.cwd())
  if (target === repo || target.startsWith(`${repo}\\`) || target.startsWith(`${repo}/`)) {
    throw new Error("O backup não pode ficar dentro do repositório.")
  }
  return target
}

export function writeEncrypted(dir: string, snapshot: Snapshot, rawKey: string): StoredBackup {
  const target = assertOutsideRepo(dir)
  mkdirSync(target, { recursive: true })
  const bundle: BackupBundle = {
    createdAt: snapshot.createdAt,
    files: [{ name: "snapshot.json", body: JSON.stringify(snapshot) }],
  }
  const encrypted = encryptBundle(bundle, rawKey)
  const fileName = `saloniza-${snapshot.createdAt.replace(/[:.]/g, "-")}.bin`
  writeFileSync(join(target, fileName), encrypted.payload)
  writeFileSync(join(target, `${fileName}.sha256`), encrypted.sha256)
  const meta: Meta = {
    createdAt: snapshot.createdAt,
    sha256: encrypted.sha256,
    bytes: encrypted.payload.length,
    tables: snapshot.tables.length,
    rows: snapshot.tables.reduce((sum, table) => sum + table.rows.length, 0),
    objects: snapshot.objects.length,
  }
  writeFileSync(join(target, `${fileName}.meta.json`), JSON.stringify(meta))
  retain(target)
  return { fileName, sha256: encrypted.sha256, bytes: encrypted.payload.length }
}

export function readEncrypted(dir: string, rawKey: string, fileName?: string) {
  const target = assertOutsideRepo(dir)
  const name = fileName || latestBin(target)
  const payload = readFileSync(join(target, name))
  const expected = readFileSync(join(target, `${name}.sha256`), "utf8").trim()
  const actual = createHash("sha256").update(payload).digest("hex")
  if (actual !== expected) throw new Error("O SHA-256 do arquivo não confere.")
  const bundle = decryptBundle(payload, rawKey)
  const file = bundle.files.find((item) => item.name === "snapshot.json")
  if (!file) throw new Error("O backup não contém os dados.")
  const snapshot = JSON.parse(file.body) as Snapshot
  assertSnapshot(snapshot)
  return snapshot
}

function latestBin(dir: string) {
  const names = readdirSync(dir).filter((name) => name.endsWith(".bin"))
  const metas = names
    .map((name) => {
      try {
        const meta = JSON.parse(readFileSync(join(dir, `${name}.meta.json`), "utf8")) as Meta
        return { name, createdAt: meta.createdAt }
      } catch {
        return null
      }
    })
    .filter((item): item is { name: string; createdAt: string } => Boolean(item))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
  if (!metas[0]) throw new Error("Não há backup cifrado nesse diretório.")
  return metas[0].name
}

function retain(dir: string) {
  const metas = readdirSync(dir)
    .filter((name) => name.endsWith(".meta.json"))
    .map((name) => {
      const meta = JSON.parse(readFileSync(join(dir, name), "utf8")) as Meta
      return { metaName: name, createdAt: meta.createdAt }
    })
  const drop = new Set(planRetention(metas.map((item) => item.createdAt)).drop)
  for (const item of metas) {
    if (!drop.has(item.createdAt)) continue
    const stem = item.metaName.replace(/\.meta\.json$/, "")
    for (const suffix of ["", ".sha256", ".meta.json"]) {
      const path = join(dir, `${stem}${suffix}`)
      if (existsSync(path)) unlinkSync(path)
    }
  }
}

import { createHash } from "node:crypto"
import { existsSync, mkdirSync, readdirSync, readFileSync, unlinkSync, writeFileSync } from "node:fs"
import { join, resolve } from "node:path"
import { decryptBundle, encryptBundle, planRetention, type BackupBundle, type BackupFile } from "../../lib/backup/archive"
import { assertSnapshot, type Snapshot } from "../../lib/backup/snapshot"

export type StoredBackup = {
  fileName: string
  sha256: string
  bytes: number
}

export type PackageMeta = {
  createdAt: string
  sha256: string
  bytes: number
  tables: number
  rows: number
  objects: number
}

export type EncryptedPackage = {
  fileName: string
  payload: Buffer
  sha256: string
  meta: PackageMeta
}

type WriteOptions = {
  prefix?: string
  extraFiles?: BackupFile[]
}

export function assertOutsideRepo(dir: string) {
  const target = resolve(dir)
  const repo = resolve(process.cwd())
  if (target === repo || target.startsWith(`${repo}\\`) || target.startsWith(`${repo}/`)) {
    throw new Error("O backup não pode ficar dentro do repositório.")
  }
  return target
}

export function sealPackage(snapshot: Snapshot, rawKey: string, options: WriteOptions = {}): EncryptedPackage {
  const files: BackupFile[] = [{ name: "snapshot.json", body: JSON.stringify(snapshot) }, ...(options.extraFiles || [])]
  const encrypted = encryptBundle({ createdAt: snapshot.createdAt, files }, rawKey)
  const prefix = options.prefix || "saloniza-"
  const fileName = `${prefix}${snapshot.createdAt.replace(/[:.]/g, "-")}.bin`
  const meta: PackageMeta = {
    createdAt: snapshot.createdAt,
    sha256: encrypted.sha256,
    bytes: encrypted.payload.length,
    tables: snapshot.tables.length,
    rows: snapshot.tables.reduce((sum, table) => sum + table.rows.length, 0),
    objects: snapshot.objects.length,
  }
  return { fileName, payload: encrypted.payload, sha256: encrypted.sha256, meta }
}

export function writeEncrypted(dir: string, snapshot: Snapshot, rawKey: string, options: WriteOptions = {}): StoredBackup {
  const target = assertOutsideRepo(dir)
  mkdirSync(target, { recursive: true })
  const sealed = sealPackage(snapshot, rawKey, options)
  writePackageFiles(target, sealed)
  retain(target)
  return { fileName: sealed.fileName, sha256: sealed.sha256, bytes: sealed.payload.length }
}

export function writePackageFiles(dir: string, sealed: EncryptedPackage) {
  const target = assertOutsideRepo(dir)
  mkdirSync(target, { recursive: true })
  writeFileSync(join(target, sealed.fileName), sealed.payload)
  writeFileSync(join(target, `${sealed.fileName}.sha256`), sealed.sha256)
  writeFileSync(join(target, `${sealed.fileName}.meta.json`), JSON.stringify(sealed.meta))
}

export function readEncrypted(dir: string, rawKey: string, fileName?: string) {
  const target = assertOutsideRepo(dir)
  const name = fileName || latestBin(target)
  return openStoredPackage(target, rawKey, name)
}

export function readSelectedEncrypted(dir: string, rawKey: string, fileName: string) {
  if (!fileName) throw new Error("Selecione explicitamente o arquivo de backup. A restauração não escolhe o último pacote.")
  return openStoredPackage(assertOutsideRepo(dir), rawKey, fileName)
}

export function recoverDriveEquivalentPackage(
  files: { fileName: string; payload: Buffer; sha256: string; meta?: string },
  rawKey: string,
) {
  if (!files.fileName) throw new Error("Selecione explicitamente o arquivo de backup. A restauração não escolhe o último pacote.")
  if (!files.sha256) throw new Error("O pacote não inclui o arquivo de integridade SHA-256.")
  const actual = createHash("sha256").update(files.payload).digest("hex")
  if (actual !== files.sha256.trim()) throw new Error("O SHA-256 do arquivo não confere.")
  if (files.meta) {
    const meta = JSON.parse(files.meta) as PackageMeta
    if (meta.sha256 && meta.sha256 !== actual) throw new Error("O SHA-256 do arquivo não confere com o metadado.")
  }
  return openPayload(files.payload, rawKey)
}

function openStoredPackage(dir: string, rawKey: string, fileName: string) {
  const payload = readFileSync(join(dir, fileName))
  const shaPath = join(dir, `${fileName}.sha256`)
  if (!existsSync(shaPath)) throw new Error("O pacote não inclui o arquivo de integridade SHA-256.")
  const expected = readFileSync(shaPath, "utf8").trim()
  const actual = createHash("sha256").update(payload).digest("hex")
  if (actual !== expected) throw new Error("O SHA-256 do arquivo não confere.")
  const metaPath = join(dir, `${fileName}.meta.json`)
  if (existsSync(metaPath)) {
    const meta = JSON.parse(readFileSync(metaPath, "utf8")) as PackageMeta
    if (meta.sha256 && meta.sha256 !== actual) throw new Error("O SHA-256 do arquivo não confere com o metadado.")
  }
  return openPayload(payload, rawKey)
}

function openPayload(payload: Buffer, rawKey: string) {
  const bundle = decryptBundle(payload, rawKey)
  const file = bundle.files.find((item) => item.name === "snapshot.json")
  if (!file) throw new Error("O backup não contém os dados.")
  const snapshot = JSON.parse(file.body) as Snapshot
  assertSnapshot(snapshot)
  const manifestFile = bundle.files.find((item) => item.name === "manifest.json")
  if (manifestFile) assertManifest(snapshot, manifestFile.body)
  return snapshot
}

function assertManifest(snapshot: Snapshot, body: string) {
  const manifest = JSON.parse(body) as {
    tables?: Array<{ name: string; rows: number; sha256: string }>
    objects?: Array<{ bucket: string; path: string; sha256: string }>
  }
  for (const table of snapshot.tables) {
    const listed = manifest.tables?.find((item) => item.name === table.name)
    if (!listed || listed.sha256 !== table.sha256 || listed.rows !== table.rows.length) {
      throw new Error(`O manifesto não confere com a tabela ${table.name}.`)
    }
  }
  for (const object of snapshot.objects) {
    const listed = manifest.objects?.find((item) => item.bucket === object.bucket && item.path === object.path)
    if (!listed || listed.sha256 !== object.sha256) {
      throw new Error(`O manifesto não confere com o arquivo ${object.bucket}/${object.path}.`)
    }
  }
}

export function listStoredBackups(dir: string) {
  const target = assertOutsideRepo(dir)
  return readdirSync(target)
    .filter((name) => name.endsWith(".bin"))
    .map((name) => {
      try {
        const meta = JSON.parse(readFileSync(join(target, `${name}.meta.json`), "utf8")) as PackageMeta
        return { name, createdAt: meta.createdAt }
      } catch {
        return { name, createdAt: "" }
      }
    })
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
}

function latestBin(dir: string) {
  const metas = listStoredBackups(dir).filter((item) => item.createdAt)
  if (!metas[0]) throw new Error("Não há backup cifrado nesse diretório.")
  return metas[0].name
}

function retain(dir: string) {
  const metas = readdirSync(dir)
    .filter((name) => name.endsWith(".meta.json"))
    .map((name) => {
      const meta = JSON.parse(readFileSync(join(dir, name), "utf8")) as PackageMeta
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

export function decryptPackageBundle(payload: Buffer, rawKey: string): BackupBundle {
  return decryptBundle(payload, rawKey)
}

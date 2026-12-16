import { mkdirSync, readdirSync, readFileSync, statSync, writeFileSync, unlinkSync } from "node:fs"
import { join, resolve } from "node:path"
import { encryptBundle, planRetention, type BackupBundle } from "../../lib/backup/archive"

const dir = process.env.BACKUP_DIR
const key = process.env.BACKUP_KEY
if (!dir || !key) {
  console.error("Defina BACKUP_DIR fora do repositório e BACKUP_KEY com 32 bytes em base64.")
  process.exit(1)
}

const target = resolve(dir)
const repo = resolve(process.cwd())
if (target === repo || target.startsWith(repo + "\\") || target.startsWith(repo + "/")) {
  console.error("O backup não pode ficar dentro do repositório.")
  process.exit(1)
}

const files = readdirSync(join(repo, "supabase", "migrations"))
  .filter((name) => name.endsWith(".sql"))
  .map((name) => ({ name, body: readFileSync(join(repo, "supabase", "migrations", name), "utf8") }))

const bundle: BackupBundle = {
  createdAt: new Date().toISOString(),
  files: [
    ...files,
    {
      name: "inventory.json",
      body: JSON.stringify({
        includes: ["migrations"],
        excludes: ["auth users", "storage objects", "env secrets", "vault keys"],
        databaseUrlConfigured: Boolean(process.env.DATABASE_URL),
      }),
    },
  ],
}

if (!process.env.DATABASE_URL) {
  console.error("DATABASE_URL ausente. Esta execução guarda só a estrutura versionada, não os dados.")
}

const encrypted = encryptBundle(bundle, key)
mkdirSync(target, { recursive: true })
const fileName = `saloniza-${bundle.createdAt.replace(/[:.]/g, "-")}.bin`
writeFileSync(join(target, fileName), encrypted.payload)
writeFileSync(join(target, `${fileName}.sha256`), encrypted.sha256)

const stamps = readdirSync(target)
  .filter((name) => name.endsWith(".bin"))
  .map((name) => statSync(join(target, name)).mtime.toISOString())
const plan = planRetention(stamps)
for (const stamp of plan.drop) {
  const match = readdirSync(target).find((name) => statSync(join(target, name)).mtime.toISOString() === stamp)
  if (!match) continue
  unlinkSync(join(target, match))
}

console.log(`backup estrutural cifrado em ${fileName}`)

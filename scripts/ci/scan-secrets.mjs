import { readdirSync, readFileSync, statSync } from "node:fs"
import { join } from "node:path"

const root = process.cwd()
const skip = new Set(["node_modules", ".next", ".git", "coverage", "out"])
const patterns = [
  /aact_[A-Za-z0-9]{10,}/,
  /sb_secret_[A-Za-z0-9_-]{10,}/,
  /SUPABASE_SERVICE_ROLE_KEY\s*=\s*\S+/,
  /ASAAS_API_KEY\s*=\s*\S+/,
]

const findings = []

function walk(dir) {
  for (const name of readdirSync(dir)) {
    if (skip.has(name) || name.startsWith(".env")) continue
    const path = join(dir, name)
    const info = statSync(path)
    if (info.isDirectory()) {
      walk(path)
      continue
    }
    if (!/\.(ts|tsx|js|mjs|sql|yml|yaml|md|json|example)$/.test(name)) continue
    const text = readFileSync(path, "utf8")
    for (const pattern of patterns) {
      if (pattern.test(text)) findings.push(path.slice(root.length + 1))
    }
  }
}

walk(root)
if (findings.length) {
  console.error(findings.join("\n"))
  process.exit(1)
}
console.log("nenhum segredo versionado encontrado")

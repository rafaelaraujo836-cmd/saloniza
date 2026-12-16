import { existsSync, readFileSync } from "node:fs"
import { applySnapshot } from "../../lib/backup/remote"
import { snapshotCounts } from "../../lib/backup/snapshot"
import { readEncrypted } from "./store"

loadIsolatedEnv()

async function main() {
  const key = process.env.BACKUP_KEY || ""
  const dir = process.env.BACKUP_DIR || ""
  const url = process.env.BACKUP_SUPABASE_URL || ""
  const apiKey = process.env.BACKUP_SUPABASE_KEY || ""
  if (!key || !dir) {
    console.error("Defina BACKUP_DIR e BACKUP_KEY.")
    process.exitCode = 1
    return
  }
  const snapshot = readEncrypted(dir, key, process.env.BACKUP_FILE)
  const counts = snapshotCounts(snapshot)
  const all = snapshot.tables.flatMap((table) => table.rows)
  const salon = all.find((row) => "booking_slug" in row)
  const client = all.find((row) => "name" in row && "owner_id" in row && !("booking_slug" in row) && !("price" in row) && !("amount" in row) && !("scheduled_at" in row))
  const appointment = all.find((row) => "scheduled_at" in row && "client_id" in row)
  const payment = all.find((row) => "amount" in row && "client_id" in row)
  const linked = Boolean(
    salon &&
      client &&
      appointment &&
      payment &&
      appointment.client_id === client.id &&
      appointment.owner_id === salon.owner_id &&
      payment.client_id === client.id &&
      payment.owner_id === salon.owner_id,
  )
  if (!linked) throw new Error("O backup não preserva o vínculo entre salão, cliente, horário e pagamento.")
  if (process.env.BACKUP_APPLY === "1") {
    if (!url || !apiKey) throw new Error("Defina BACKUP_SUPABASE_URL e BACKUP_SUPABASE_KEY para restaurar.")
    await applySnapshot({ url, key: apiKey, tables: [], buckets: [], full: false }, snapshot)
  }
  console.log(`restauracao ok tabelas=${counts.tables} linhas=${counts.rows} arquivos=${counts.objects} vinculo=ok`)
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
  const message = error instanceof Error ? error.message : "falha desconhecida"
  console.error(message)
  process.exitCode = 1
})

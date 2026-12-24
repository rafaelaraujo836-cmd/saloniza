import { existsSync, readFileSync } from "node:fs"
import {
  alertBackupFailure,
  executeProductionBackup,
  readProductionBackupConfig,
  restoreProductionBackup,
  simulateProductionBackup,
  validateProductionBackupConfig,
} from "../../lib/backup/production"

loadEnvFiles()

async function main() {
  const config = readProductionBackupConfig()
  const problems = validateProductionBackupConfig(config)
  if (config.mode === "validate") {
    if (problems.length) {
      await alertBackupFailure(problems[0])
      process.exit(1)
    }
    console.log("configuracao ok modo=validate copia=desligada")
    return
  }
  if (config.mode === "simulate") {
    const simulateProblems = validateProductionBackupConfig({ ...config, mode: "simulate" })
    if (simulateProblems.length) {
      await alertBackupFailure(simulateProblems[0])
      process.exit(1)
    }
    const result = await simulateProductionBackup(config)
    console.log(`simulacao ok tabelas=${result.counts.tables} linhas=${result.counts.rows} arquivos=${result.counts.objects} destino=${result.stored.fileName}`)
    return
  }
  if (!config.authorized || !config.execute) {
    await alertBackupFailure("Backup de produção não autorizado. Nenhum dado foi lido.")
    process.exit(1)
  }
  if (problems.length) {
    await alertBackupFailure(problems[0])
    process.exit(1)
  }
  if (config.mode === "restore") {
    const counts = await restoreProductionBackup(config)
    console.log(`restauracao ok tabelas=${counts.tables} linhas=${counts.rows} arquivos=${counts.objects}`)
    return
  }
  const result = await executeProductionBackup(config)
  console.log(`backup ok tabelas=${result.counts.tables} linhas=${result.counts.rows} arquivos=${result.counts.objects} destino=${result.location}`)
}

function loadEnvFiles() {
  for (const file of [".env.isolated", ".env.production-backup"]) {
    if (!existsSync(file)) continue
    const force = file === ".env.isolated" && process.env.BACKUP_USE_ISOLATED === "1"
    for (const line of readFileSync(file, "utf8").split(/\r?\n/)) {
      const match = /^([A-Z0-9_]+)=(.*)$/.exec(line)
      if (!match || (!force && Object.prototype.hasOwnProperty.call(process.env, match[1]))) continue
      process.env[match[1]] = match[2]
    }
  }
}

main().catch(async (error: unknown) => {
  const message = error instanceof Error ? error.message : "falha desconhecida"
  await alertBackupFailure(message)
  process.exitCode = 1
})

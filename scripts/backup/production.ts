import { existsSync, readFileSync } from "node:fs"
import {
  alertBackupFailure,
  assessProductionBackupConfig,
  executeProductionBackup,
  readProductionBackupConfig,
  rehearseProductionBackup,
  restoreProductionBackup,
  simulateProductionBackup,
} from "../../lib/backup/production"

loadEnvFiles()

async function main() {
  const config = readProductionBackupConfig()
  const assessment = assessProductionBackupConfig(config)
  if (config.mode === "validate") {
    for (const item of assessment.missing) console.error(`ausente: ${item}`)
    for (const item of assessment.problems) console.error(item)
    for (const item of assessment.warnings) console.error(`aviso: ${item}`)
    if (assessment.status === "pronta") {
      console.log("validacao pronta para execucao modo=validate copia=desligada")
      return
    }
    if (assessment.status === "parcial") {
      await alertBackupFailure("validacao parcial: faltam configuracoes para executar a copia.")
      process.exit(1)
    }
    await alertBackupFailure("validacao incompleta: configuracao de producao ausente.")
    process.exit(1)
  }
  if (config.mode === "simulate") {
    if (assessment.problems.length) {
      await alertBackupFailure(assessment.problems.join(" "))
      process.exit(1)
    }
    const result = await simulateProductionBackup(config)
    console.log(`simulacao ok tabelas=${result.counts.tables} linhas=${result.counts.rows} arquivos=${result.counts.objects} destino=${result.stored.fileName}`)
    return
  }
  if (config.mode === "rehearse") {
    if (assessment.problems.length) {
      await alertBackupFailure(assessment.problems.join(" "))
      process.exit(1)
    }
    const counts = await rehearseProductionBackup(config)
    const applied = config.rehearseApply ? "aplicado-laboratorio" : "somente-leitura"
    console.log(`ensaio ok tabelas=${counts.tables} linhas=${counts.rows} arquivos=${counts.objects} destino=segregado escrita=${applied}`)
    return
  }
  if (config.mode === "restore") {
    if (!config.restoreAuthorized || !config.restoreExecute) {
      await alertBackupFailure("Restauração de produção não autorizada. A autorização de backup não libera a restauração.")
      process.exit(1)
    }
    if (assessment.problems.length) {
      await alertBackupFailure(assessment.problems.join(" "))
      process.exit(1)
    }
    const counts = await restoreProductionBackup(config)
    console.log(`restauracao ok tabelas=${counts.tables} linhas=${counts.rows} arquivos=${counts.objects}`)
    return
  }
  if (!config.authorized || !config.execute) {
    await alertBackupFailure("Backup de produção não autorizado. Nenhum dado foi lido.")
    process.exit(1)
  }
  if (assessment.problems.length) {
    await alertBackupFailure(assessment.problems.join(" "))
    process.exit(1)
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

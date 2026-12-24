// Rotina de produção preparada e deliberadamente inerte.
// Não lê banco, não envia arquivos e não aceita a chave do laboratório.
// A execução real exige autorização separada, cópia restaurável e destino externo já autorizado.

const PRODUCTION_REF = "lwtmajevcszsnhirowkx"

function refuse(message: string): never {
  console.error(message)
  process.exit(1)
}

const url = process.env.PRODUCTION_BACKUP_URL || ""
let host = ""
try {
  host = new URL(url).host
} catch {
  host = ""
}

if (process.env.PRODUCTION_BACKUP_AUTHORIZED !== "1") {
  refuse("Backup de produção não autorizado. Nenhum dado foi lido.")
}
if (!host.startsWith(`${PRODUCTION_REF}.`)) {
  refuse("A rotina de produção recusa qualquer projeto que não seja o de produção.")
}
refuse("A cópia de produção ainda não deve ser executada. Falta a autorização do destino externo e o ensaio de restauração.")

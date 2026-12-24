// Executar localmente com o JSON de um cliente OAuth de desktop fora do repositório.
import { randomBytes, createHash } from "node:crypto"
import { spawnSync } from "node:child_process"
import { createServer } from "node:http"
import { readFileSync, realpathSync } from "node:fs"
import { relative, isAbsolute, sep } from "node:path"
import { fileURLToPath } from "node:url"

const repository = "rafaelaraujo836-cmd/saloniza"
const environment = "backup-laboratorio"
const branch = "seguranca-lancamento"
const scope = "https://www.googleapis.com/auth/drive.file"
const api = "repos/" + repository + "/environments/" + environment

function gh(args, input) {
  const result = spawnSync("gh", args, { input, encoding: "utf8", timeout: 30000 })
  if (result.status !== 0) throw Error("GitHub indisponível")
  return result.stdout
}

function checkEnvironment() {
  const env = JSON.parse(gh(["api", api]))
  const rules = JSON.parse(gh(["api", api + "/deployment-branch-policies"]))
  const policy = rules.branch_policies[0]
  if (!env.deployment_branch_policy?.custom_branch_policies || rules.total_count !== 1 ||
      policy?.name !== branch || policy.type !== "branch") throw Error("Ambiente não isolado")
}

async function authorize(client) {
  const state = randomBytes(32).toString("base64url")
  const verifier = randomBytes(48).toString("base64url")
  const server = createServer()
  let timer
  try {
    await new Promise((resolve, reject) => {
      server.once("error", reject)
      server.listen(0, "127.0.0.1", resolve)
    })
    const host = "127.0.0.1:" + server.address().port
    const redirect = "http://" + host + "/"
    const params = new URLSearchParams({
      client_id: client.client_id, redirect_uri: redirect, scope, state,
      response_type: "code", access_type: "offline", prompt: "select_account consent",
      code_challenge_method: "S256",
      code_challenge: createHash("sha256").update(verifier).digest("base64url"),
    })
    const code = await new Promise((resolve, reject) => {
      timer = setTimeout(() => reject(Error("Tempo esgotado")), 300000)
      server.on("request", (req, res) => {
        res.setHeader("Cache-Control", "no-store")
        res.setHeader("Referrer-Policy", "no-referrer")
        if (req.headers.host !== host || req.method !== "GET") return res.writeHead(400).end()
        if (req.url === "/start") {
          return res.writeHead(302, { Location: "https://accounts.google.com/o/oauth2/v2/auth?" + params }).end()
        }
        const url = new URL(req.url, redirect)
        if (url.pathname !== "/" || url.searchParams.get("state") !== state) return res.writeHead(400).end()
        const value = url.searchParams.get("code")
        res.end("Retorne ao terminal para conferir o resultado.")
        if (value) resolve(value)
        else reject(Error("Consentimento recusado"))
      })
      console.log("Abra no navegador", redirect + "start")
    })
    const response = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST", redirect: "error", signal: AbortSignal.timeout(20000),
      body: new URLSearchParams({ client_id: client.client_id, client_secret: client.client_secret,
        code, code_verifier: verifier, grant_type: "authorization_code", redirect_uri: redirect }),
    })
    const token = await response.json()
    if (!response.ok || !token.refresh_token || !token.access_token || token.scope !== scope) throw Error("Escopo")
    return token
  } finally {
    clearTimeout(timer)
    server.close()
  }
}

async function main() {
  checkEnvironment()
  if (process.argv[2] === "--check") return console.log("Restrição de branch confirmada. Nenhum segredo gravado.")
  const file = realpathSync(process.argv[2])
  const path = relative(realpathSync(fileURLToPath(new URL("../../", import.meta.url))), file)
  if (!isAbsolute(path) && !path.startsWith(".." + sep)) throw Error("Arquivo dentro do projeto")
  const { installed: client } = JSON.parse(readFileSync(file, "utf8"))
  if (!client?.client_id?.endsWith(".apps.googleusercontent.com") || !client.client_secret) throw Error("Cliente")
  const token = await authorize(client)
  const files = "https://www.googleapis.com/drive/v3/files"
  const headers = { Authorization: "Bearer " + token.access_token, "Content-Type": "application/json" }
  const marker = "pmxinsxnkjampxotsiek"
  const exclusiveName = "Saloniza — Backups exclusivos de testes"
  const options = { headers, redirect: "error", signal: AbortSignal.timeout(30000) }
  const fields = "id,name,shared,ownedByMe,trashed,mimeType"
  async function readFolder(id) {
    const response = await fetch(files + "/" + encodeURIComponent(id) + "?" + new URLSearchParams({ fields }), options)
    if (response.status === 404) return null
    if (!response.ok) throw Error("Pasta")
    return response.json()
  }
  async function findByQuery(query) {
    const list = await fetch(files + "?" + new URLSearchParams({ q: query, fields: "nextPageToken,files(" + fields + ")" }), options)
    const found = await list.json()
    if (!list.ok || found.nextPageToken || found.files.length > 1) throw Error("Pasta ambígua")
    return found.files[0] || null
  }
  const preferredId = process.env.GOOGLE_DRIVE_FOLDER_ID || ""
  let folder = preferredId ? await readFolder(preferredId) : null
  if (!folder) folder = await findByQuery("trashed=false and mimeType='application/vnd.google-apps.folder' and name='" + exclusiveName + "'")
  if (!folder) folder = await findByQuery("trashed=false and mimeType='application/vnd.google-apps.folder' and appProperties has { key='salonizaLab' and value='" + marker + "' }")
  if (!folder) {
    throw Error("Pasta exclusiva ausente. O escopo drive.file não abre pasta antiga sem o identificador local.")
  }
  if (folder.trashed || folder.mimeType !== "application/vnd.google-apps.folder") throw Error("Pasta")
  if (!folder.id || !folder.ownedByMe || folder.shared !== false) throw Error("Pasta não exclusiva")
  checkEnvironment()
  for (const [name, value] of Object.entries({
    GOOGLE_DRIVE_CLIENT_ID: client.client_id, GOOGLE_DRIVE_CLIENT_SECRET: client.client_secret,
    GOOGLE_DRIVE_FOLDER_ID: folder.id, GOOGLE_DRIVE_REFRESH_TOKEN: token.refresh_token,
  })) gh(["secret", "set", name, "--repo", repository, "--env", environment], value)
  console.log("Drive autorizado no laboratório. Pasta privada em https://drive.google.com/drive/folders/" + folder.id)
}

main().catch(() => {
  console.error("Autorização incompleta. Verifique o ambiente, o cliente OAuth de desktop, o consentimento e a pasta.")
  process.exitCode = 1
})

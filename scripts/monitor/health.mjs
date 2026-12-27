import { appendFileSync } from "node:fs"

const probe = process.env.PROBE || "agendado"
const url = process.env.HEALTHCHECK_URL || ""
const key = process.env.HEALTHCHECK_KEY || ""

function finish(state) {
  if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `state=${state}\n`)
  if (state === "up") console.log("disponível")
  else if (state === "skip") console.log("monitor sem destino configurado")
  else console.log("indisponível")
  process.exitCode = state === "down" ? 1 : 0
}

const publicHealth = url.startsWith("https://") && url.includes("/api/health")
if (!url || (!key && !publicHealth)) {
  finish(probe === "agendado" ? "skip" : "down")
} else {

const endpoint = probe === "down" ? url.replace(/\/[^/]+$/, "/health_missing") : url
const rpc = endpoint.includes("/rpc/")
let response
try {
  response = await fetch(endpoint, {
    method: rpc ? "POST" : "GET",
    headers: rpc
      ? { apikey: key, Authorization: `Bearer ${key}`, "content-type": "application/json" }
      : undefined,
    body: rpc ? "{}" : undefined,
    signal: AbortSignal.timeout(20000),
  })
} catch {
  response = undefined
}
if (!response) {
  finish("down")
} else {
  const text = await response.text()
  const healthy = response.ok && (text === "true" || text.includes('"ok":true') || text.includes('"ok": true'))
  finish(healthy ? "up" : "down")
}
}

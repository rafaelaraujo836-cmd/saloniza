import { readFileSync } from "node:fs"

function loadEnv(path) {
  const env = {}
  for (const line of readFileSync(path, "utf8").split(/\r?\n/)) {
    const match = /^([A-Z0-9_]+)=(.*)$/.exec(line)
    if (match) env[match[1]] = match[2]
  }
  return env
}

const env = loadEnv(".env.isolated")
const url = env.NEXT_PUBLIC_SUPABASE_URL || ""
const key = env.NEXT_PUBLIC_SUPABASE_ANON_KEY || ""
if (!url.includes("pmxinsxnkjampxotsiek") || !key) {
  console.error("Este ensaio só corre no laboratório saloniza-testes.")
  process.exit(1)
}

async function rest(path) {
  const response = await fetch(url + path, {
    headers: { apikey: key, Authorization: "Bearer " + key },
    signal: AbortSignal.timeout(20000),
  })
  const text = await response.text()
  let json = null
  try { json = JSON.parse(text) } catch {}
  return { status: response.status, count: Array.isArray(json) ? json.length : null }
}

const clients = await rest("/rest/v1/clients?select=id&limit=5")
const salons = await rest("/rest/v1/salons?select=id&limit=5")
const payments = await rest("/rest/v1/subscription_payments?select=id&limit=5")
const appointments = await rest("/rest/v1/service_appointments?select=id&limit=5")
const privateList = await fetch(url + "/storage/v1/object/list/salon-private", {
  method: "POST",
  headers: { apikey: key, Authorization: "Bearer " + key, "content-type": "application/json" },
  body: JSON.stringify({ prefix: "", limit: 20 }),
  signal: AbortSignal.timeout(20000),
})
const privateBody = await privateList.json().catch(() => null)
const publicPrivate = await fetch(url + "/storage/v1/object/public/salon-private/379fa415-03df-482b-8818-2c82d3a4fe5e/clients/ficha.png", {
  method: "HEAD",
  signal: AbortSignal.timeout(20000),
})

async function rpc(name, body = {}) {
  const response = await fetch(url + "/rest/v1/rpc/" + name, {
    method: "POST",
    headers: { apikey: key, Authorization: "Bearer " + key, "content-type": "application/json" },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(20000),
  })
  const text = await response.text()
  return { name, status: response.status, denied: response.status >= 400 || /Entre na conta/i.test(text) }
}

const ownerRpcs = [
  await rpc("export_my_salon"),
  await rpc("anonymize_my_clients"),
  await rpc("save_whatsapp_credentials", { p_phone_number_id: "x", p_access_token: "x", p_enabled: false }),
]
const leaked = [clients, salons, payments, appointments].some((item) => (item.count || 0) > 0)
const privateOpen = publicPrivate.ok || (Array.isArray(privateBody) && privateBody.length > 0)
const rpcOpen = ownerRpcs.some((item) => !item.denied)
console.log(JSON.stringify({
  clients,
  salons,
  payments,
  appointments,
  privateListStatus: privateList.status,
  privateListCount: Array.isArray(privateBody) ? privateBody.length : null,
  publicPrivateStatus: publicPrivate.status,
  ownerRpcs,
}))
if (leaked || privateOpen || rpcOpen) {
  console.error("Isolamento do laboratório falhou.")
  process.exit(1)
}
console.log("isolamento ok")

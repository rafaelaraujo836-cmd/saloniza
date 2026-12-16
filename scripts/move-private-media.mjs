import { createClient } from "@supabase/supabase-js"

const productionRef = "lwtmajevcszsnhirowkx"

function fail(message) {
  console.error(message)
  process.exit(1)
}

if (process.env.RUN_MEDIA_MOVE !== "1") {
  fail("A cópia não foi executada. Defina RUN_MEDIA_MOVE=1 somente depois do backup e da migração do bucket privado.")
}

const url = process.env.NEXT_PUBLIC_SUPABASE_URL || ""
const key = process.env.SUPABASE_SERVICE_ROLE_KEY || ""
let host = ""
try {
  host = new URL(url).hostname
} catch {
  fail("NEXT_PUBLIC_SUPABASE_URL inválida.")
}
if (!key) fail("SUPABASE_SERVICE_ROLE_KEY ausente.")
if (host.startsWith(`${productionRef}.`) && process.env.ALLOW_PRODUCTION_MEDIA_MOVE !== "1") {
  fail("Este endereço é o banco de produção. A cópia fica bloqueada até uma autorização explícita.")
}

const supabase = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } })

function mediaPath(value) {
  const match = String(value || "").match(/\/salon-media\/([^?]+)/)
  return match ? decodeURIComponent(match[1]) : ""
}

async function canRead(path) {
  const signed = await supabase.storage.from("salon-private").createSignedUrl(path, 60)
  if (signed.error || !signed.data?.signedUrl) return false
  const response = await fetch(signed.data.signedUrl, { cache: "no-store" })
  return response.ok
}

async function moveRow(table, id, column, value) {
  const path = mediaPath(value)
  if (!path) return "kept"
  const copied = await supabase.storage.from("salon-media").copy(path, path, { destinationBucket: "salon-private" })
  if (copied.error && !/already exists|duplicate/i.test(copied.error.message)) {
    throw new Error(copied.error.message)
  }
  const readable = await canRead(path)
  if (!readable) {
    await supabase.storage.from("salon-private").remove([path])
    return "kept"
  }
  const nextUrl = String(value).replace("/salon-media/", "/salon-private/")
  const saved = await supabase.from(table).update({ [column]: nextUrl }).eq("id", id)
  if (saved.error) {
    await supabase.storage.from("salon-private").remove([path])
    throw new Error(saved.error.message)
  }
  const removed = await supabase.storage.from("salon-media").remove([path])
  if (removed.error) throw new Error(removed.error.message)
  return "copied"
}

const jobs = []
const clients = await supabase.from("clients").select("id, photo_url")
if (clients.error) fail(clients.error.message)
for (const row of clients.data || []) jobs.push(["clients", row.id, "photo_url", row.photo_url])

const shots = await supabase.from("team_gallery").select("id, image_url")
if (shots.error) fail(shots.error.message)
for (const row of shots.data || []) jobs.push(["team_gallery", row.id, "image_url", row.image_url])

const hiddenCases = await supabase.from("before_after_cases").select("id, before_photo_url, after_photo_url").eq("show_public", false)
if (hiddenCases.error) fail(hiddenCases.error.message)
for (const row of hiddenCases.data || []) {
  jobs.push(["before_after_cases", row.id, "before_photo_url", row.before_photo_url])
  jobs.push(["before_after_cases", row.id, "after_photo_url", row.after_photo_url])
}

const hiddenProducts = await supabase.from("products").select("id, photo_url").eq("show_public", false)
if (hiddenProducts.error) fail(hiddenProducts.error.message)
for (const row of hiddenProducts.data || []) jobs.push(["products", row.id, "photo_url", row.photo_url])

let copied = 0
let kept = 0
for (const [table, id, column, value] of jobs) {
  const result = await moveRow(table, id, column, value)
  if (result === "copied") copied += 1
  else kept += 1
}

console.log(JSON.stringify({ copied, kept }))

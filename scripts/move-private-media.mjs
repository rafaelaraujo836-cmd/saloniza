import { createHash } from "node:crypto"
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

async function checksum(bucket, path) {
  const { data, error } = await supabase.storage.from(bucket).download(path)
  if (error || !data || !data.size) throw new Error("Não foi possível conferir a imagem.")
  return createHash("sha256").update(new Uint8Array(await data.arrayBuffer())).digest("hex")
}

async function moveRow(table, id, column, value) {
  const path = mediaPath(value)
  if (!path) return "kept"
  const copied = await supabase.storage.from("salon-media").copy(path, path, { destinationBucket: "salon-private" })
  if (copied.error && !/already exists|duplicate/i.test(copied.error.message)) {
    throw new Error(copied.error.message)
  }
  const [original, destination] = await Promise.all([checksum("salon-media",path),checksum("salon-private",path)])
  if (original !== destination) throw new Error("A cópia diverge da original. Ambas foram preservadas.")
  const nextUrl = String(value).replace("/salon-media/", "/salon-private/")
  const saved = await supabase.from(table).update({ [column]: nextUrl }).eq("id", id).eq(column,value).select("id").single()
  if (saved.error || !saved.data) throw new Error("Registro alterado durante a cópia. Originais preservadas.")
  const removed = await supabase.storage.from("salon-media").remove([path])
  if (removed.error) throw new Error(removed.error.message)
  return "copied"
}

let copied = 0
let kept = 0
for (const [table,columns,hidden] of [
  ["clients",["photo_url"],false], ["team_gallery",["image_url"],false],
  ["before_after_cases",["before_photo_url","after_photo_url"],true], ["products",["photo_url"],true],
]) {
  let after
  for (;;) {
    let query = supabase.from(table).select(["id","owner_id",...columns].join(",")).order("id").limit(200)
    if (hidden) query=query.eq("show_public",false)
    if (after) query=query.gt("id",after)
    const {data,error}=await query
    if (error) fail("Falha ao consultar " + table)
    if (!data.length) break
    for (const row of data) {
      for (const column of columns) {
        const path = mediaPath(row[column])
        if (!path) { kept++; continue }
        if (!path.startsWith(row.owner_id + "/") || path.includes("..")) fail("Caminho fora do estabelecimento.")
        if (await moveRow(table,row.id,column,row[column]) === "copied") copied++
      }
    }
    after=data[data.length-1].id
  }
}
console.log(JSON.stringify({ copied, kept }))

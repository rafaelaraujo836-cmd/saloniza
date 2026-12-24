import { createHash } from "node:crypto"
import { createClient } from "@supabase/supabase-js"

const productionRef = "lwtmajevcszsnhirowkx"
const tables = [
  ["clients", ["photo_url"], false],
  ["team_gallery", ["image_url"], false],
  ["before_after_cases", ["before_photo_url", "after_photo_url"], true],
  ["products", ["photo_url"], true],
]
const orphanBeforeAfter = [
  "1a982cde-1b2c-4714-b754-13dd5bbb3af8/before-after/53791929-9e48-4b9c-9e7c-d1b78fb33d86.jpg",
  "1a982cde-1b2c-4714-b754-13dd5bbb3af8/before-after/6443f357-fe30-491b-83ac-c10e658bbb3a.jpg",
]

function fail(message) {
  console.error(message)
  process.exit(1)
}

const phase = process.env.MEDIA_MOVE_PHASE || ""
const url = process.env.NEXT_PUBLIC_SUPABASE_URL || ""
const key = process.env.SUPABASE_SERVICE_ROLE_KEY || ""
let host = ""
try {
  host = new URL(url).hostname
} catch {
  fail("NEXT_PUBLIC_SUPABASE_URL inválida.")
}
if (!key) fail("SUPABASE_SERVICE_ROLE_KEY ausente.")
const production = host.startsWith(`${productionRef}.`)
if (production && process.env.ALLOW_PRODUCTION_MEDIA_MOVE !== "1") {
  fail("Este endereço é o banco de produção. A cópia fica bloqueada até uma autorização explícita.")
}
if (production && !["inventory", "copy", "remove"].includes(phase)) {
  fail("Em produção a contenção exige MEDIA_MOVE_PHASE=inventory, copy ou remove. A origem pública só sai depois da cópia conferida.")
}
if (phase !== "inventory" && process.env.RUN_MEDIA_MOVE !== "1") {
  fail("A cópia não foi executada. Defina RUN_MEDIA_MOVE=1 somente depois do backup e da migração do bucket privado.")
}

const mode = phase || "move"
const supabase = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } })

function mediaRef(value) {
  const match = String(value || "").match(/\/(salon-media|salon-private)\/([^?]+)/)
  return match ? { bucket: match[1], path: decodeURIComponent(match[2]) } : null
}

async function checksum(bucket, path) {
  const { data, error } = await supabase.storage.from(bucket).download(path)
  if (error || !data || !data.size) throw new Error("Não foi possível conferir a imagem.")
  return createHash("sha256").update(new Uint8Array(await data.arrayBuffer())).digest("hex")
}

async function objectExists(bucket, path) {
  const { data, error } = await supabase.storage.from(bucket).download(path)
  return !error && Boolean(data && data.size)
}

async function copyRow(table, id, column, value, removePublic) {
  const ref = mediaRef(value)
  if (!ref || ref.bucket !== "salon-media") return "kept"
  const copied = await supabase.storage.from("salon-media").copy(ref.path, ref.path, { destinationBucket: "salon-private" })
  if (copied.error && !/already exists|duplicate/i.test(copied.error.message)) {
    throw new Error(copied.error.message)
  }
  const [original, destination] = await Promise.all([checksum("salon-media", ref.path), checksum("salon-private", ref.path)])
  if (original !== destination) throw new Error("A cópia diverge da original. Ambas foram preservadas.")
  const nextUrl = String(value).replace("/salon-media/", "/salon-private/")
  const saved = await supabase.from(table).update({ [column]: nextUrl }).eq("id", id).eq(column, value).select("id").single()
  if (saved.error || !saved.data) throw new Error("Registro alterado durante a cópia. Originais preservadas.")
  if (removePublic) {
    const removed = await supabase.storage.from("salon-media").remove([ref.path])
    if (removed.error) throw new Error(removed.error.message)
  }
  return "copied"
}

async function removePublicOrigin(table, id, column, value) {
  const ref = mediaRef(value)
  if (!ref || ref.bucket !== "salon-private") return "kept"
  if (!(await objectExists("salon-media", ref.path))) return "kept"
  const privateHash = await checksum("salon-private", ref.path)
  const publicHash = await checksum("salon-media", ref.path)
  if (privateHash !== publicHash) throw new Error("A origem pública diverge da cópia privada. Nada foi apagado.")
  const current = await supabase.from(table).select(column).eq("id", id).single()
  if (current.error || current.data?.[column] !== value) throw new Error("Registro alterado durante a remoção. Originais preservadas.")
  const removed = await supabase.storage.from("salon-media").remove([ref.path])
  if (removed.error) throw new Error(removed.error.message)
  return "removed"
}

async function eachRow(visit) {
  for (const [table, columns, hidden] of tables) {
    let after
    for (;;) {
      let query = supabase.from(table).select(["id", "owner_id", ...columns].join(",")).order("id").limit(200)
      if (hidden) query = query.eq("show_public", false)
      if (after) query = query.gt("id", after)
      const { data, error } = await query
      if (error) fail("Falha ao consultar " + table)
      if (!data.length) break
      for (const row of data) {
        for (const column of columns) {
          await visit(table, row, column)
        }
      }
      after = data[data.length - 1].id
    }
  }
}

let copied = 0
let kept = 0
let removed = 0
let pendingPublic = 0
let pendingPrivate = 0

async function orphanReferenced(path) {
  const { data, error } = await supabase.from("before_after_cases").select("before_photo_url, after_photo_url")
  if (error) fail("Falha ao consultar before_after_cases")
  return (data || []).some((row) => [row.before_photo_url, row.after_photo_url].some((url) => String(url || "").includes(path)))
}

async function containOrphan(path, removePublic) {
  if (await orphanReferenced(path)) fail("A foto órfã ainda está vinculada a um caso.")
  const publicPresent = await objectExists("salon-media", path)
  if (!publicPresent) return "kept"
  if (!(await objectExists("salon-private", path))) {
    const copied = await supabase.storage.from("salon-media").copy(path, path, { destinationBucket: "salon-private" })
    if (copied.error && !/already exists|duplicate/i.test(copied.error.message)) throw new Error(copied.error.message)
  }
  const [original, destination] = await Promise.all([checksum("salon-media", path), checksum("salon-private", path)])
  if (original !== destination) throw new Error("A cópia diverge da original. Ambas foram preservadas.")
  if (removePublic) {
    const removedPublic = await supabase.storage.from("salon-media").remove([path])
    if (removedPublic.error) throw new Error(removedPublic.error.message)
    return "removed"
  }
  return "copied"
}

if (mode === "inventory") {
  await eachRow(async (_table, row, column) => {
    const ref = mediaRef(row[column])
    if (!ref) {
      kept++
      return
    }
    if (!ref.path.startsWith(row.owner_id + "/") || ref.path.includes("..")) fail("Caminho fora do estabelecimento.")
    if (ref.bucket === "salon-media") pendingPublic++
    else pendingPrivate++
  })
  let orphanPublic = 0
  for (const path of orphanBeforeAfter) {
    if (await objectExists("salon-media", path)) orphanPublic++
  }
  console.log(JSON.stringify({ phase: "inventory", pendingPublic, pendingPrivate, kept, orphanPublic }))
  process.exit(0)
}

await eachRow(async (table, row, column) => {
  const value = row[column]
  const ref = mediaRef(value)
  if (!ref) {
    kept++
    return
  }
  if (!ref.path.startsWith(row.owner_id + "/") || ref.path.includes("..")) fail("Caminho fora do estabelecimento.")
  if (mode === "remove") {
    if (await removePublicOrigin(table, row.id, column, value) === "removed") removed++
    else kept++
    return
  }
  const result = await copyRow(table, row.id, column, value, mode === "move")
  if (result === "copied") copied++
  else kept++
})

for (const path of orphanBeforeAfter) {
  const result = await containOrphan(path, mode === "remove" || mode === "move")
  if (result === "copied") copied++
  else if (result === "removed") removed++
  else kept++
}

console.log(JSON.stringify({ phase: mode, copied, kept, removed }))

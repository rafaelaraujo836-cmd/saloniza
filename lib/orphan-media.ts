import { createHash } from "node:crypto"
import { createServiceClient } from "@/lib/supabase/service"
import { supabaseProjectRef } from "@/lib/preview-database"

const PRODUCTION_REF = "lwtmajevcszsnhirowkx"
const ORPHANS = [
  "1a982cde-1b2c-4714-b754-13dd5bbb3af8/before-after/53791929-9e48-4b9c-9e7c-d1b78fb33d86.jpg",
  "1a982cde-1b2c-4714-b754-13dd5bbb3af8/before-after/6443f357-fe30-491b-83ac-c10e658bbb3a.jpg",
]

async function checksum(bucket: string, path: string) {
  const store = createServiceClient()
  if (!store) throw new Error("service-role-missing")
  const { data, error } = await store.storage.from(bucket).download(path)
  if (error || !data || !data.size) return null
  return createHash("sha256").update(new Uint8Array(await data.arrayBuffer())).digest("hex")
}

export async function containOrphanBeforeAfter() {
  if (process.env.VERCEL_ENV !== "production") return { skipped: true, reason: "not-production" }
  if (supabaseProjectRef(process.env.NEXT_PUBLIC_SUPABASE_URL || "") !== PRODUCTION_REF) {
    return { skipped: true, reason: "not-production-db" }
  }
  const store = createServiceClient()
  if (!store) return { skipped: true, reason: "service-role-missing" }

  const referenced = await store
    .from("before_after_cases")
    .select("before_photo_url, after_photo_url")
  if (referenced.error) throw new Error("Não foi possível conferir as fotos em uso.")
  const used = new Set(
    (referenced.data || []).flatMap((row) => [row.before_photo_url, row.after_photo_url]).filter(Boolean),
  )

  const report = []
  for (const path of ORPHANS) {
    if ([...used].some((url) => String(url).includes(path))) {
      throw new Error("A foto ainda está vinculada a um caso. Nada foi apagado.")
    }
    const publicHash = await checksum("salon-media", path)
    if (!publicHash) {
      report.push({ file: path.split("/").pop(), public: false, removed: false })
      continue
    }
    let privateHash = await checksum("salon-private", path)
    if (!privateHash) {
      const copied = await store.storage.from("salon-media").copy(path, path, { destinationBucket: "salon-private" })
      if (copied.error && !/already exists|duplicate/i.test(copied.error.message)) {
        throw new Error(copied.error.message)
      }
      privateHash = await checksum("salon-private", path)
    }
    if (!privateHash || privateHash !== publicHash) {
      throw new Error("A cópia privada diverge da origem pública. Nada foi apagado.")
    }
    const removed = await store.storage.from("salon-media").remove([path])
    if (removed.error) throw new Error(removed.error.message)
    report.push({ file: path.split("/").pop(), public: false, removed: true })
  }
  return { skipped: false, report }
}

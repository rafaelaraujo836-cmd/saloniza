export type MediaStorage = {
  copy: (fromBucket: string, path: string, toBucket: string) => Promise<void>
  remove: (bucket: string, path: string) => Promise<void>
  canRead: (bucket: string, path: string, isPublic: boolean) => Promise<boolean>
}

export type StagedPhoto = {
  nextUrl: string
  commit: () => Promise<void>
  rollback: () => Promise<void>
}

const emptyStage = (url: string): StagedPhoto => ({
  nextUrl: url,
  commit: async () => {},
  rollback: async () => {},
})

export function mediaRef(url: string) {
  const match = url.match(/\/(salon-media|salon-private)\/([^?]+)/)
  if (!match) return null
  return { bucket: match[1], path: decodeURIComponent(match[2]) }
}

export async function stageOwnedPhoto(storage: MediaStorage, url: string, makePublic: boolean): Promise<StagedPhoto> {
  const current = mediaRef(url)
  if (!current) return emptyStage(url)
  const target = makePublic ? "salon-media" : "salon-private"
  if (current.bucket === target) return emptyStage(url)

  let created = false
  try {
    await storage.copy(current.bucket, current.path, target)
    created = true
  } catch (error) {
    const ready = await storage.canRead(target, current.path, makePublic)
    if (!ready) throw error
  }
  const readable = await storage.canRead(target, current.path, makePublic)
  if (!readable) {
    if (created) await storage.remove(target, current.path).catch(() => undefined)
    throw new Error("A imagem não ficou acessível no novo lugar. A original foi mantida.")
  }

  const nextUrl = url.replace(`/${current.bucket}/`, `/${target}/`)
  return {
    nextUrl,
    commit: async () => {
      try {
        await storage.remove(current.bucket, current.path)
      } catch {
        throw new Error(
          current.bucket === "salon-media"
            ? "A imagem pública não foi removida. Tente de novo."
            : "A imagem anterior não foi removida. Tente de novo.",
        )
      }
    },
    rollback: async () => {
      if (created) await storage.remove(target, current.path).catch(() => undefined)
    },
  }
}

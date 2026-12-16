import type { SupabaseClient } from "@supabase/supabase-js"
import { stageOwnedPhoto } from "@/lib/media-move"
import { supabaseErrorMessage } from "@/lib/supabase/errors"

export async function stageSupabasePhoto(supabase: SupabaseClient, url: string, makePublic: boolean) {
  const current = url.match(/\/(salon-media|salon-private)\/([^?]+)/)
  const path = current ? decodeURIComponent(current[2]) : ""
  if (makePublic && /\/(clients|before-after)\//.test(path)) {
    const granted = await supabase.rpc("grant_media_publication", { p_path: path })
    if (granted.error && !/schema cache|could not find the function/i.test(granted.error.message)) {
      throw new Error("Registre a autorização de quem aparece na foto antes de publicar.")
    }
  }
  return stageOwnedPhoto(
    {
      async copy(fromBucket, path, toBucket) {
        const result = await supabase.storage.from(fromBucket).copy(path, path, { destinationBucket: toBucket })
        if (result.error) throw new Error(supabaseErrorMessage(result.error))
      },
      async remove(bucket, path) {
        const result = await supabase.storage.from(bucket).remove([path])
        if (result.error) throw new Error(supabaseErrorMessage(result.error))
      },
      async canRead(bucket, path, isPublic) {
        if (isPublic) {
          const publicUrl = supabase.storage.from(bucket).getPublicUrl(path).data.publicUrl
          const response = await fetch(publicUrl, { cache: "no-store" })
          return response.ok
        }
        const signed = await supabase.storage.from(bucket).createSignedUrl(path, 60)
        if (signed.error || !signed.data?.signedUrl) return false
        const response = await fetch(signed.data.signedUrl, { cache: "no-store" })
        return response.ok
      },
    },
    url,
    makePublic,
  )
}

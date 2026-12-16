import type { SupabaseClient } from "@supabase/supabase-js"
import { stageOwnedPhoto } from "@/lib/media-move"
import { supabaseErrorMessage } from "@/lib/supabase/errors"

export function stageSupabasePhoto(supabase: SupabaseClient, url: string, makePublic: boolean) {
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

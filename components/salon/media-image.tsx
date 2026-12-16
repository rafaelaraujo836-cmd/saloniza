"use client"

import { useEffect, useState } from "react"
import { createClient } from "@/lib/supabase/client"

function privatePath(src: string) {
  const match = src.match(/\/(salon-private|salon-media)\/([^?]+)/)
  if (!match) return null
  const bucket = match[1]
  const path = decodeURIComponent(match[2])
  if (bucket === "salon-private") return { bucket, path }
  const folder = path.split("/")[1]
  if (folder !== "clients" && folder !== "before-after" && folder !== "internal" && folder !== "products") return null
  return { bucket, path }
}

export function MediaImage({ src, className, alt = "" }: { src: string; className?: string; alt?: string }) {
  const [url, setUrl] = useState(src)

  useEffect(() => {
    if (src.startsWith("blob:")) {
      setUrl(src)
      return
    }
    const file = privatePath(src)
    if (!file) {
      setUrl(src)
      return
    }
    let cancel = false
    const supabase = createClient()
    supabase.storage.from(file.bucket).createSignedUrl(file.path, 60 * 30).then(({ data }) => {
      if (!cancel && data?.signedUrl) setUrl(data.signedUrl)
    })
    return () => {
      cancel = true
    }
  }, [src])

  return <img src={url} alt={alt} className={className} />
}

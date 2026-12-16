"use client"

import { useEffect, useState } from "react"
import { createClient } from "@/lib/supabase/client"

function privatePath(src: string) {
  const match = src.match(/\/salon-media\/([^?]+)/)
  if (!match) return null
  const path = decodeURIComponent(match[1])
  const folder = path.split("/")[1]
  if (folder !== "clients" && folder !== "before-after") return null
  return path
}

export function MediaImage({ src, className, alt = "" }: { src: string; className?: string; alt?: string }) {
  const [url, setUrl] = useState(src)

  useEffect(() => {
    if (src.startsWith("blob:")) {
      setUrl(src)
      return
    }
    const path = privatePath(src)
    if (!path) {
      setUrl(src)
      return
    }
    let cancel = false
    const supabase = createClient()
    supabase.storage.from("salon-media").createSignedUrl(path, 60 * 30).then(({ data }) => {
      if (!cancel && data?.signedUrl) setUrl(data.signedUrl)
    })
    return () => {
      cancel = true
    }
  }, [src])

  return <img src={url} alt={alt} className={className} />
}

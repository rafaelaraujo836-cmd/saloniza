"use client"

import { useEffect } from "react"
import { readPwaHome } from "@/components/pwa/pwa-home"

function installedApp() {
  const media = window.matchMedia("(display-mode: standalone)").matches
  const ios = "standalone" in navigator && Boolean((navigator as Navigator & { standalone?: boolean }).standalone)
  return media || ios
}

export function PwaInstalledEntry() {
  useEffect(() => {
    if (!installedApp()) return
    const home = readPwaHome()
    if (home.startsWith("staff:")) {
      const slug = home.slice("staff:".length)
      if (/^[a-z0-9]+$/.test(slug)) window.location.replace(`/profissional/${slug}`)
      return
    }
    if (home === "admin") window.location.replace("/admin")
  }, [])

  return null
}

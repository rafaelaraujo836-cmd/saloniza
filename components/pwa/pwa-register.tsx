"use client"

import { usePathname } from "next/navigation"
import { useEffect } from "react"
import { setDeferredInstall, type SalonizaInstallPrompt } from "@/components/pwa/install-store"

function registration() {
  const path = window.location.pathname
  if (path === "/admin" || path.startsWith("/admin/")) return { script: "/admin/sw.js", scope: "/admin" }
  if (path === "/app" || path.startsWith("/app/")) return { script: "/app/sw.js", scope: "/app" }
  if (path === "/profissional" || path.startsWith("/profissional/")) return { script: "/profissional/sw.js", scope: "/profissional" }
  return { script: "/sw.js", scope: "/" }
}

export function PwaRegister() {
  const pathname = usePathname()
  useEffect(() => {
    setDeferredInstall(null)
    if (!("serviceWorker" in navigator)) return
    const target = registration()
    navigator.serviceWorker.register(target.script, { scope: target.scope, updateViaCache: "none" }).catch(() => undefined)

    function onPrompt(event: Event) {
      event.preventDefault()
      setDeferredInstall(event as SalonizaInstallPrompt)
    }

    function onInstalled() {
      setDeferredInstall(null)
    }

    window.addEventListener("beforeinstallprompt", onPrompt)
    window.addEventListener("appinstalled", onInstalled)
    return () => {
      window.removeEventListener("beforeinstallprompt", onPrompt)
      window.removeEventListener("appinstalled", onInstalled)
    }
  }, [pathname])

  return null
}

"use client"

import { useEffect } from "react"
import { setDeferredInstall, type SalonizaInstallPrompt } from "@/components/pwa/install-store"

export function PwaRegister() {
  useEffect(() => {
    if (!("serviceWorker" in navigator)) return
    navigator.serviceWorker.register("/sw.js", { scope: "/" }).catch(() => undefined)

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
  }, [])

  return null
}

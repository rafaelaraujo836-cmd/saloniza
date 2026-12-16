"use client"

import { useEffect, useState } from "react"
import { cn } from "@/lib/utils"

export function BrandLogo({ className }: { className?: string }) {
  const [light, setLight] = useState(true)

  useEffect(() => {
    const read = () => setLight(document.documentElement.classList.contains("light"))
    read()
    window.addEventListener("salon-theme", read)
    window.addEventListener("storage", read)
    return () => {
      window.removeEventListener("salon-theme", read)
      window.removeEventListener("storage", read)
    }
  }, [])

  return (
    <img
      src={light ? "/brand/logo-black.svg" : "/brand/logo-white.svg"}
      alt="Saloniza"
      className={cn("h-8 w-auto", className)}
    />
  )
}

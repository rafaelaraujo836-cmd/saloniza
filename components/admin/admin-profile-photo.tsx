"use client"

import { useEffect, useState } from "react"
import { cn } from "@/lib/utils"

export function AdminProfilePhoto({ className }: { className?: string }) {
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
    <span className={cn("inline-flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-full border border-border bg-background", className)}>
      <img
        src={light ? "/brand/symbol-black.png" : "/brand/symbol-white.png"}
        alt=""
        className="h-[78%] w-[78%] object-contain"
      />
    </span>
  )
}

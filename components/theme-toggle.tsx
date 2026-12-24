"use client"

import { Moon, Sun } from "lucide-react"
import { useEffect, useState } from "react"
import { applyTheme, rememberAccountTheme, rememberAdminTheme, type SalonTheme } from "@/lib/theme"
import { cn } from "@/lib/utils"

export function ThemeToggle({
  className,
  persist = "visit",
  onPersist,
}: {
  className?: string
  persist?: "visit" | "account" | "admin"
  onPersist?: (theme: SalonTheme) => void
}) {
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

  function toggle() {
    const next: SalonTheme = document.documentElement.classList.contains("light") ? "dark" : "light"
    const apply = () => {
      applyTheme(next)
      if (persist === "account") rememberAccountTheme(next)
      if (persist === "admin") rememberAdminTheme(next)
      setLight(next === "light")
      onPersist?.(next)
    }
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches
    const doc = document as Document & { startViewTransition?: (update: () => void) => void }
    if (!reduce && doc.startViewTransition) doc.startViewTransition(apply)
    else apply()
  }

  return (
    <button
      type="button"
      aria-label={light ? "Usar tema escuro" : "Usar tema claro"}
      title={light ? "Usar tema escuro" : "Usar tema claro"}
      onClick={toggle}
      className={cn("relative flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-border bg-secondary text-foreground hover:border-accent/50", className)}
    >
      {light ? <Moon className="h-4 w-4" /> : <Sun className="h-4 w-4" />}
    </button>
  )
}

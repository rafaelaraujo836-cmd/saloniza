"use client"

import { useEffect, useState } from "react"
import { Toaster } from "sonner"

export function ThemeToaster() {
  const [theme, setTheme] = useState<"light" | "dark">("light")

  useEffect(() => {
    const read = () => setTheme(document.documentElement.classList.contains("light") ? "light" : "dark")
    read()
    const observer = new MutationObserver(read)
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] })
    return () => observer.disconnect()
  }, [])

  return <Toaster theme={theme} richColors />
}

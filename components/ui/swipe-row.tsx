"use client"

import { useRef, useState, type ReactNode } from "react"
import { cn } from "@/lib/utils"

export function SwipeRow({
  children,
  actionLabel,
  onAction,
  className,
}: {
  children: ReactNode
  actionLabel: string
  onAction: () => void
  className?: string
}) {
  const start = useRef<{ x: number; y: number } | null>(null)
  const [open, setOpen] = useState(false)

  return (
    <div className={cn("swipe-row relative overflow-hidden rounded-xl", className)}>
      <div className="absolute inset-y-0 right-0 flex w-24 items-center justify-center bg-destructive text-destructive-foreground">
        <button type="button" className="h-full w-full text-sm font-medium" onClick={onAction}>
          {actionLabel}
        </button>
      </div>
      <div
        className={cn("relative bg-card transition-transform duration-200", open ? "-translate-x-24" : "translate-x-0")}
        onTouchStart={(event) => {
          const touch = event.touches[0]
          start.current = { x: touch.clientX, y: touch.clientY }
        }}
        onTouchEnd={(event) => {
          const touch = event.changedTouches[0]
          const origin = start.current
          start.current = null
          if (!origin) return
          const dx = touch.clientX - origin.x
          const dy = Math.abs(touch.clientY - origin.y)
          if (dy > 28) return
          if (dx < -48) setOpen(true)
          if (dx > 36) setOpen(false)
        }}
      >
        {children}
        <button type="button" className="sr-only" onClick={onAction}>
          {actionLabel}
        </button>
      </div>
    </div>
  )
}

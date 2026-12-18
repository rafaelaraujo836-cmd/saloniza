"use client"

import { useEffect, useRef } from "react"
import { formatBRL } from "@/lib/format"

export function CurrencyValue({ amount }: { amount: number }) {
  const node = useRef<HTMLSpanElement>(null)
  const last = useRef(0)
  useEffect(() => {
    const el = node.current
    const from = last.current
    last.current = amount
    if (!el || !Number.isFinite(amount) || from === amount || matchMedia("(prefers-reduced-motion: reduce)").matches) return
    const start = performance.now()
    let frame = requestAnimationFrame(tick)
    function tick(now: number) {
      const progress = Math.max(0, Math.min((now - start) / 330, 1))
      if (el) el.textContent = formatBRL(amount + (from - amount) * (1 - progress) ** 3)
      if (progress < 1) frame = requestAnimationFrame(tick)
    }
    return () => { cancelAnimationFrame(frame); el.textContent = formatBRL(amount) }
  }, [amount])
  return <span className="tabular-nums"><span className="sr-only">{formatBRL(amount)}</span><span aria-hidden ref={node}>{formatBRL(amount)}</span></span>
}

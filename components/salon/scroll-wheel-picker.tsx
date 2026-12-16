"use client"

import { useCallback, useEffect, useRef, useState } from "react"
import { cn } from "@/lib/utils"

const ITEM_HEIGHT_PX = 36
const VISIBLE_COUNT = 3
const EDGE_PADDING_PX = ITEM_HEIGHT_PX * Math.floor(VISIBLE_COUNT / 2)

export type WheelPickerOption<T extends string | number> = { value: T; label: string }

export function ScrollWheelPicker<T extends string | number>({
  options,
  value,
  onChange,
  ariaLabel,
  className,
  capitalizeLabels = false,
}: {
  options: WheelPickerOption<T>[]
  value: T
  onChange: (value: T) => void
  ariaLabel: string
  className?: string
  capitalizeLabels?: boolean
}) {
  const scrollerRef = useRef<HTMLDivElement>(null)
  const programmaticScrollRef = useRef(false)
  const scrollEndTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  const selectedIndex = Math.max(
    0,
    options.findIndex((option) => option.value === value),
  )
  const [focusIndex, setFocusIndex] = useState(selectedIndex)

  useEffect(() => {
    setFocusIndex(selectedIndex)
  }, [selectedIndex])

  const scrollToIndex = useCallback((index: number, behavior: ScrollBehavior = "auto") => {
    const scroller = scrollerRef.current
    if (!scroller) return
    programmaticScrollRef.current = true
    scroller.scrollTo({ top: index * ITEM_HEIGHT_PX, behavior })
    window.setTimeout(() => {
      programmaticScrollRef.current = false
    }, behavior === "smooth" ? 220 : 0)
  }, [])

  useEffect(() => {
    scrollToIndex(selectedIndex, "auto")
  }, [selectedIndex, scrollToIndex])

  function snapToNearest() {
    const scroller = scrollerRef.current
    if (!scroller || options.length === 0) return

    const index = Math.round(scroller.scrollTop / ITEM_HEIGHT_PX)
    const clamped = Math.max(0, Math.min(options.length - 1, index))
    const option = options[clamped]

    if (Math.abs(scroller.scrollTop - clamped * ITEM_HEIGHT_PX) > 1) {
      scrollToIndex(clamped, "smooth")
    }

    setFocusIndex(clamped)

    if (option && option.value !== value) {
      onChange(option.value)
    }
  }

  function handleScroll() {
    if (programmaticScrollRef.current) return
    const scroller = scrollerRef.current
    if (scroller) {
      const index = Math.round(scroller.scrollTop / ITEM_HEIGHT_PX)
      const clamped = Math.max(0, Math.min(options.length - 1, index))
      setFocusIndex(clamped)
    }
    if (scrollEndTimerRef.current) clearTimeout(scrollEndTimerRef.current)
    scrollEndTimerRef.current = setTimeout(snapToNearest, 100)
  }

  return (
    <div
      className={cn("relative w-[6.75rem] shrink-0 rounded-lg border border-input bg-background", className)}
      aria-label={ariaLabel}
    >
      <div
        className="pointer-events-none absolute inset-x-0 top-0 z-10 h-[38%] rounded-t-lg bg-gradient-to-b from-background via-background/80 to-transparent"
        aria-hidden
      />
      <div
        className="pointer-events-none absolute inset-x-0 bottom-0 z-10 h-[38%] rounded-b-lg bg-gradient-to-t from-background via-background/80 to-transparent"
        aria-hidden
      />
      <div
        className="pointer-events-none absolute inset-x-1.5 top-1/2 z-[1] h-9 -translate-y-1/2 rounded-md border border-border/70 bg-muted/25"
        aria-hidden
      />
      <div
        ref={scrollerRef}
        onScroll={handleScroll}
        onMouseUp={snapToNearest}
        onTouchEnd={snapToNearest}
        className="relative z-[2] overflow-y-auto overscroll-y-contain snap-y snap-mandatory [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        style={{ height: ITEM_HEIGHT_PX * VISIBLE_COUNT }}
        role="listbox"
        tabIndex={0}
      >
        <div style={{ paddingTop: EDGE_PADDING_PX, paddingBottom: EDGE_PADDING_PX }}>
          {options.map((option, index) => {
            const active = index === focusIndex
            return (
              <div
                key={String(option.value)}
                role="option"
                aria-selected={option.value === value}
                className={cn(
                  "flex snap-center items-center justify-center text-sm tabular-nums",
                  capitalizeLabels && "capitalize",
                  active ? "font-semibold text-foreground" : "text-muted-foreground/75",
                )}
                style={{ height: ITEM_HEIGHT_PX }}
              >
                {option.label}
              </div>
            )
          })}
        </div>
      </div>
    </div>
  )
}
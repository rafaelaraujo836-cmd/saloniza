"use client"

import { initials } from "@/lib/format"
import { cn } from "@/lib/utils"

export function PhotoPicker({
  preview,
  name,
  shape = "square",
  onFile,
}: {
  preview: string | null
  name: string
  shape?: "square" | "portrait" | "cover"
  onFile: (file: File | null) => void
}) {
  return (
    <label
      className={cn(
        "relative flex shrink-0 cursor-pointer items-center justify-center overflow-hidden rounded-xl bg-secondary text-sm font-semibold text-muted-foreground ring-1 ring-border transition hover:ring-accent",
        shape === "portrait" ? "aspect-[9/16] w-36 sm:w-40" : shape === "cover" ? "aspect-[8/3] w-full max-w-md" : "h-20 w-20",
      )}
    >
      {preview ? (
        <img src={preview} alt="" className="h-full w-full object-cover" />
      ) : (
        initials(name || "?")
      )}
      <input
        type="file"
        accept="image/jpeg,image/png,image/webp,image/gif"
        className="sr-only"
        onChange={(event) => {
          onFile(event.target.files?.[0] ?? null)
          event.target.value = ""
        }}
      />
    </label>
  )
}
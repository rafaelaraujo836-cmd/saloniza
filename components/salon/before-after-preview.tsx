"use client"

import { MediaImage } from "@/components/salon/media-image"
import { cn } from "@/lib/utils"

export function BeforeAfterPreview({
  beforeUrl,
  afterUrl,
  className,
  imageClassName,
}: {
  beforeUrl: string
  afterUrl: string
  className?: string
  imageClassName?: string
}) {
  return (
    <div className={cn("grid grid-cols-2 gap-2", className)}>
      <Panel label="Antes" labelClass="bg-red-600" url={beforeUrl} imageClassName={imageClassName} />
      <Panel label="Depois" labelClass="bg-emerald-600" url={afterUrl} imageClassName={imageClassName} />
    </div>
  )
}

function Panel({
  label,
  labelClass,
  url,
  imageClassName,
}: {
  label: string
  labelClass: string
  url: string
  imageClassName?: string
}) {
  return (
    <div className="relative overflow-hidden rounded-lg border border-border bg-secondary/40 aspect-[9/16]">
      <MediaImage src={url} alt={label} className={cn("h-full w-full object-cover", imageClassName)} />
      <span
        className={cn(
          "absolute left-2 top-2 rounded-md px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wide text-white shadow-sm",
          labelClass,
        )}
      >
        {label}
      </span>
    </div>
  )
}
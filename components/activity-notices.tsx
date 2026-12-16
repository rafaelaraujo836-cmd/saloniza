"use client"

import { X } from "lucide-react"

export type ActivityNotice = {
  id: string
  title: string
  detail: string
  lines?: string[]
}

export function ActivityNotices({
  notices,
  onOpen,
  onDismiss,
}: {
  notices: ActivityNotice[]
  onOpen: (id: string) => void
  onDismiss: (id: string) => void
}) {
  if (!notices.length) return null
  return (
    <div className="fixed right-4 bottom-4 z-50 flex w-72 max-w-[calc(100vw-2rem)] flex-col gap-2">
      {notices.map((notice) => (
        <div key={notice.id} className="flex items-start gap-2 rounded-xl border border-border bg-card px-3 py-2.5 shadow-lg">
          <button type="button" className="min-w-0 flex-1 text-left" onClick={() => onOpen(notice.id)}>
            <p className="text-sm font-semibold">{notice.title}</p>
            {notice.lines && notice.lines.length > 0 ? (
              <ul className="mt-1 space-y-0.5">
                {notice.lines.map((line, index) => (
                  <li key={`${notice.id}-${index}`} className="truncate text-xs text-muted-foreground">{line}</li>
                ))}
              </ul>
            ) : (
              <p className="mt-0.5 line-clamp-2 text-xs text-muted-foreground">{notice.detail}</p>
            )}
          </button>
          <button
            type="button"
            className="flex size-7 shrink-0 items-center justify-center rounded-md text-muted-foreground hover:text-foreground"
            aria-label="Fechar aviso"
            onClick={() => onDismiss(notice.id)}
          >
            <X className="size-4" />
          </button>
        </div>
      ))}
    </div>
  )
}

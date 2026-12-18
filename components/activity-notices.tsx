"use client"

import { useRef, useState } from "react"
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
  const [expanded,setExpanded] = useState(false)
  const touch = useRef<{x:number;y:number} | null>(null)
  function dismiss(id: string, el: HTMLElement | null) {
    if (!el || !el.animate || matchMedia("(prefers-reduced-motion: reduce)").matches) return onDismiss(id)
    const transition = el.animate([{opacity:1},{opacity:0,transform:"translateX(18px)"}],{duration:140,easing:"ease-out"})
    transition.onfinish = () => onDismiss(id)
  }
  if (!notices.length) return null
  return (
    <div className="fixed right-4 bottom-4 z-50 flex w-72 max-w-[calc(100vw-2rem)] flex-col gap-2">
      {notices.length>1 && <button type="button" className="self-end rounded-full border bg-card px-4 py-2 text-sm font-medium" aria-expanded={expanded} onClick={()=>setExpanded(!expanded)}>
        {expanded ? "Recolher" : "Ver todos"} · {notices.length} avisos
      </button>}
      <div className="grid max-h-[60dvh] gap-2 overflow-y-auto">
      {(expanded ? notices : notices.slice(0,1)).map((notice) => (
        <div key={notice.id} onTouchStart={e=>{const t=e.touches[0];touch.current={x:t.clientX,y:t.clientY}}} onTouchEnd={e=>{const t=e.changedTouches[0], start=touch.current;touch.current=null;if(start && t.clientX-start.x>75 && Math.abs(t.clientY-start.y)<30) dismiss(notice.id,e.currentTarget)}} className="area-enter flex touch-pan-y items-start gap-2 rounded-xl border border-border bg-card px-3 py-2.5 shadow-lg">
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
            onClick={e=>dismiss(notice.id,e.currentTarget.parentElement)}
          >
            <X className="size-4" />
          </button>
        </div>
      ))}
      </div>
    </div>
  )
}

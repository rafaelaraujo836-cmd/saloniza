"use client"

import { useState } from "react"
import { ChevronLeft, ChevronRight } from "lucide-react"
import { PlatformDemo } from "@/components/marketing/platform-demo"
import { cn } from "@/lib/utils"

const slides = [
  { id: "agenda", title: "Agenda do dia", text: "Cada profissional vê os horários, o serviço e o valor, sem procurar em conversas.", panel: "schedule" as const },
  { id: "financeiro", title: "Financeiro do período", text: "O que entrou, o que saiu e as comissões ficam no mesmo fechamento.", panel: "finance" as const },
  { id: "link", title: "Agendamento pelo link", text: "Quem agenda escolhe serviço, profissional e um horário livre.", panel: "booking" as const },
]

export function DepthCarousel() {
  const [index, setIndex] = useState(0)
  const current = slides[index]
  const previous = slides[(index + slides.length - 1) % slides.length]
  const next = slides[(index + 1) % slides.length]

  function move(step: number) {
    setIndex((value) => (value + step + slides.length) % slides.length)
  }

  return (
    <div className="mt-10">
      <div className="mb-5 flex items-end justify-between gap-4">
        <div>
          <p className="text-sm font-semibold text-primary">{current.title}</p>
          <p className="mt-1 max-w-xl text-sm leading-relaxed text-muted-foreground">{current.text}</p>
        </div>
        <div className="flex gap-2">
          <button type="button" className="flex h-10 w-10 items-center justify-center rounded-full border border-border" aria-label="Tela anterior" onClick={() => move(-1)}>
            <ChevronLeft className="h-4 w-4" />
          </button>
          <button type="button" className="flex h-10 w-10 items-center justify-center rounded-full border border-border" aria-label="Próxima tela" onClick={() => move(1)}>
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>
      </div>
      <div
        className="depth-stage relative mx-auto max-w-4xl px-2 pb-6 pt-4"
        onTouchStart={(event) => {
          const touch = event.touches[0]
          event.currentTarget.dataset.x = String(touch.clientX)
        }}
        onTouchEnd={(event) => {
          const start = Number(event.currentTarget.dataset.x || 0)
          const dx = event.changedTouches[0].clientX - start
          if (dx < -40) move(1)
          if (dx > 40) move(-1)
        }}
      >
        <div className="depth-card depth-card-left hidden md:block" aria-hidden>
          <div className="pointer-events-none origin-top scale-[0.92] p-3 opacity-80">
            <PlatformDemo initialPanel={previous.panel} hideTabs />
          </div>
        </div>
        <div className="depth-card depth-card-right hidden md:block" aria-hidden>
          <div className="pointer-events-none origin-top scale-[0.92] p-3 opacity-80">
            <PlatformDemo initialPanel={next.panel} hideTabs />
          </div>
        </div>
        <div key={current.id} className="depth-slide relative z-10">
          <PlatformDemo initialPanel={current.panel} hideTabs />
        </div>
      </div>
      <div className="mt-2 flex justify-center gap-2">
        {slides.map((slide, slideIndex) => (
          <button
            key={slide.id}
            type="button"
            aria-label={slide.title}
            aria-current={slideIndex === index}
            onClick={() => setIndex(slideIndex)}
            className={cn("h-2 rounded-full transition-all", slideIndex === index ? "w-6 bg-primary" : "w-2 bg-border")}
          />
        ))}
      </div>
    </div>
  )
}

"use client"

import { useEffect, useState } from "react"
import { Copy } from "lucide-react"
import { toast } from "sonner"
import { normalizeDayHours } from "@/lib/booking"
import { useSalon } from "@/components/salon/salon-provider"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import type { DayHours } from "@/lib/types"
import { cn } from "@/lib/utils"

const WEEKDAYS = [
  { id: 1, label: "Seg" },
  { id: 2, label: "Ter" },
  { id: 3, label: "Qua" },
  { id: 4, label: "Qui" },
  { id: 5, label: "Sex" },
  { id: 6, label: "Sáb" },
  { id: 0, label: "Dom" },
]

export function BookingLinkCard() {
  const { salon, saveBookingSettings } = useSalon()
  const [enabled, setEnabled] = useState(salon.booking_enabled)
  const [hours, setHours] = useState<DayHours[]>(() =>
    normalizeDayHours(salon.day_hours, salon.opens_at, salon.closes_at, salon.open_days),
  )
  const [selectedDay, setSelectedDay] = useState(() => new Date().getDay())
  const [pending, setPending] = useState(false)
  const [link, setLink] = useState("")

  const current = hours.find((item) => item.day === selectedDay) || hours[0]

  useEffect(() => {
    if (!salon.booking_slug) return
    setLink(`${window.location.origin}/agendar/${salon.booking_slug}`)
  }, [salon.booking_slug])

  function patchDay(day: number, patch: Partial<DayHours>) {
    setHours((list) => list.map((item) => (item.day === day ? { ...item, ...patch } : item)))
  }

  async function onSave(event: React.FormEvent) {
    event.preventDefault()
    const openDays = hours.filter((item) => item.open)
    if (openDays.length === 0) {
      toast.error("Deixe pelo menos um dia aberto.")
      return
    }
    const invalid = openDays.find((item) => !item.opens_at || !item.closes_at || item.opens_at >= item.closes_at)
    if (invalid) {
      const label = WEEKDAYS.find((day) => day.id === invalid.day)?.label || "Esse dia"
      toast.error(`${label} precisa fechar depois de abrir.`)
      return
    }
    setPending(true)
    try {
      await saveBookingSettings({
        booking_enabled: enabled,
        opens_at: openDays[0].opens_at,
        closes_at: openDays[0].closes_at,
        open_days: openDays.map((item) => item.day),
        day_hours: hours,
      })
      toast.success("Funcionamento atualizado")
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Não foi possível salvar.")
    } finally {
      setPending(false)
    }
  }

  return (
    <div className="space-y-6">
    <form onSubmit={onSave} className="bg-card border border-border rounded-xl p-4 sm:p-5 space-y-4">
      <div>
        <h2 className="text-base font-semibold text-foreground">Horário de funcionamento</h2>
        <p className="text-sm text-muted-foreground mt-1">
          Selecione o dia e defina o horário dele. Cada dia pode abrir e fechar em um horário diferente.
        </p>
      </div>
      <div className="space-y-2">
        <Label>Dias de funcionamento</Label>
        <div className="flex flex-wrap gap-2">
          {WEEKDAYS.map((day) => {
            const item = hours.find((entry) => entry.day === day.id)
            const selected = selectedDay === day.id
            return (
              <button
                key={day.id}
                type="button"
                onClick={() => setSelectedDay(day.id)}
                className={cn(
                  "h-9 min-w-12 rounded-lg border px-3 text-sm",
                  selected
                    ? "border-primary bg-primary text-primary-foreground"
                    : item?.open
                      ? "border-border bg-background text-foreground"
                      : "border-border bg-background text-muted-foreground",
                )}
              >
                {day.label}
              </button>
            )
          })}
        </div>
      </div>
      {current ? (
        <div className="space-y-3 rounded-lg border border-border p-3">
          <label className="flex items-center gap-2 text-sm text-foreground">
            <input
              type="checkbox"
              className="size-4 accent-primary"
              checked={current.open}
              onChange={(event) => patchDay(current.day, { open: event.target.checked })}
            />
            Funciona neste dia
          </label>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="booking-open">Abre</Label>
              <Input
                id="booking-open"
                type="time"
                value={current.opens_at}
                onChange={(event) => patchDay(current.day, { opens_at: event.target.value })}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="booking-close">Fecha</Label>
              <Input
                id="booking-close"
                type="time"
                value={current.closes_at}
                onChange={(event) => patchDay(current.day, { closes_at: event.target.value })}
              />
            </div>
          </div>
        </div>
      ) : null}
      <p className="text-xs text-muted-foreground">
        {WEEKDAYS.map((day) => {
          const item = hours.find((entry) => entry.day === day.id)
          return `${day.label} ${item?.open ? `${item.opens_at}–${item.closes_at}` : "fechado"}`
        }).join(" · ")}
      </p>
      <div className="border-t border-border pt-4 space-y-3">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <h3 className="text-base font-semibold text-foreground">Link para as clientes</h3>
            <p className="text-sm text-muted-foreground mt-1">O mesmo endereço fica no menu, em Seu site. A mensagem do WhatsApp fica na página WhatsApp.</p>
          </div>
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" className="size-4 accent-primary" checked={enabled} onChange={(event) => setEnabled(event.target.checked)} />
            Link ativo
          </label>
        </div>
        <div className="flex flex-col gap-2 sm:flex-row">
          <Input readOnly value={link} className="font-mono text-xs" />
          <Button
            type="button"
            variant="outline"
            onClick={async () => {
              if (!link) return
              await navigator.clipboard.writeText(link)
              toast.success("Link copiado")
            }}
          >
            <Copy className="w-4 h-4" />
            Copiar
          </Button>
        </div>
      </div>
      <Button type="submit" disabled={pending}>{pending ? "Salvando..." : "Salvar funcionamento"}</Button>
    </form>
    </div>
  )
}

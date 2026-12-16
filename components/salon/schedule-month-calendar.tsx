"use client"

import { useMemo } from "react"
import { ScrollWheelPicker } from "@/components/salon/scroll-wheel-picker"
import {
  eachDayOfInterval,
  endOfMonth,
  endOfWeek,
  format,
  isSameMonth,
  isToday,
  startOfMonth,
  startOfWeek,
} from "date-fns"
import { ptBR } from "date-fns/locale"
import { ChevronLeft, ChevronRight } from "lucide-react"
import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"
import { toISODate } from "@/lib/format"

const WEEKDAYS = ["seg", "ter", "qua", "qui", "sex", "sáb", "dom"]

function capitalize(label: string) {
  return label.charAt(0).toUpperCase() + label.slice(1)
}

const MONTH_OPTIONS = Array.from({ length: 12 }, (_, index) => ({
  value: index,
  label: capitalize(format(new Date(2024, index, 1), "MMMM", { locale: ptBR })),
}))

export type ViewMonth = { year: number; month: number }

export function shiftMonth(view: ViewMonth, delta: number): ViewMonth {
  const date = new Date(view.year, view.month + delta, 1)
  return { year: date.getFullYear(), month: date.getMonth() }
}

export function shiftYear(view: ViewMonth, delta: number): ViewMonth {
  return { year: view.year + delta, month: view.month }
}

export function ScheduleMonthCalendar({
  viewMonth,
  onViewMonthChange,
  countsByDay,
  selectedIso,
  onSelectDay,
  yearRange,
}: {
  viewMonth: ViewMonth
  onViewMonthChange: (view: ViewMonth) => void
  countsByDay: Map<string, number>
  selectedIso: string
  onSelectDay: (iso: string) => void
  yearRange: { min: number; max: number }
}) {
  const { year, month } = viewMonth
  const monthStart = new Date(year, month, 1)
  const days = useMemo(() => {
    const start = startOfWeek(startOfMonth(monthStart), { weekStartsOn: 1 })
    const end = endOfWeek(endOfMonth(monthStart), { weekStartsOn: 1 })
    return eachDayOfInterval({ start, end })
  }, [year, month])

  function goToToday() {
    const now = new Date()
    const iso = toISODate(now)
    onViewMonthChange({ year: now.getFullYear(), month: now.getMonth() })
    onSelectDay(iso)
  }

  const yearOptions = useMemo(
    () =>
      Array.from({ length: yearRange.max - yearRange.min + 1 }, (_, index) => {
        const y = yearRange.min + index
        return { value: y, label: String(y) }
      }),
    [yearRange.max, yearRange.min],
  )

  return (
    <div className="mx-auto w-full max-w-3xl space-y-4 rounded-2xl border border-border bg-card p-4 shadow-sm sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-2 gap-y-3">
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="shrink-0"
          onClick={() => onViewMonthChange(shiftMonth(viewMonth, -1))}
        >
          <ChevronLeft className="w-4 h-4" />
          Mês anterior
        </Button>

        <div className="flex flex-1 min-w-[14rem] items-center justify-center gap-3 order-3 w-full sm:order-none sm:w-auto">
          <ScrollWheelPicker
            className="w-[7.5rem]"
            ariaLabel="Escolher mês"
            capitalizeLabels
            options={MONTH_OPTIONS}
            value={month}
            onChange={(nextMonth) => onViewMonthChange({ year, month: nextMonth })}
          />
          <ScrollWheelPicker
            className="w-[5.5rem]"
            ariaLabel="Escolher ano"
            options={yearOptions}
            value={year}
            onChange={(nextYear) => onViewMonthChange({ year: nextYear, month })}
          />
        </div>

        <Button
          type="button"
          variant="outline"
          size="sm"
          className="shrink-0"
          onClick={() => onViewMonthChange(shiftMonth(viewMonth, 1))}
        >
          Próximo mês
          <ChevronRight className="w-4 h-4" />
        </Button>
      </div>

      <div className="grid grid-cols-7 gap-1 mb-1">
        {WEEKDAYS.map((label) => (
          <span key={label} className="text-xs text-muted-foreground text-center font-medium py-1">
            {label}
          </span>
        ))}
      </div>

      <div className="grid grid-cols-7 gap-1.5 sm:gap-2">
        {days.map((date) => {
          const iso = toISODate(date)
          const inMonth = isSameMonth(date, monthStart)
          const count = countsByDay.get(iso) || 0
          const selected = iso === selectedIso
          const today = isToday(date)
          return (
            <button
              key={iso}
              type="button"
              disabled={!inMonth}
              onClick={() => inMonth && onSelectDay(iso)}
              aria-pressed={selected}
              aria-label={
                inMonth
                  ? `${format(date, "d 'de' MMMM", { locale: ptBR })}${count ? `, ${count} agendamento${count > 1 ? "s" : ""}` : ""}`
                  : undefined
              }
              className={cn(
                "relative flex min-h-14 flex-col items-center justify-center rounded-xl text-sm transition-colors sm:min-h-16",
                !inMonth && "pointer-events-none text-muted-foreground/25",
                inMonth && !selected && "bg-background hover:bg-secondary",
                today && !selected && "ring-1 ring-primary/50",
                selected && "bg-primary text-primary-foreground shadow-sm hover:bg-primary/90",
                count > 0 && !selected && "font-semibold",
              )}
            >
              <span>{inMonth ? date.getDate() : ""}</span>
              {count > 0 && inMonth ? (
                <span
                  className={cn(
                    "mt-1 min-w-[1.15rem] rounded-full px-1.5 text-[0.65rem] leading-tight",
                    selected ? "bg-primary-foreground/20 text-primary-foreground" : "bg-primary/15 text-primary",
                  )}
                >
                  {count}
                </span>
              ) : (
                <span className="mt-1 h-4" />
              )}
            </button>
          )
        })}
      </div>

      <div className="flex justify-center pt-1">
        <Button type="button" variant="outline" size="sm" onClick={goToToday}>
          Ir para hoje
        </Button>
      </div>
    </div>
  )
}
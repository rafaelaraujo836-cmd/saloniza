"use client"

import { useEffect, useState } from "react"
import { ptBR } from "date-fns/locale"
import { CalendarIcon } from "lucide-react"
import { Calendar } from "@/components/ui/calendar"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { parseISODate, toISODate } from "@/lib/format"
import { cn } from "@/lib/utils"

function toDisplay(iso: string) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso)
  if (!match) return ""
  return `${match[3]}/${match[2]}/${match[1]}`
}

function maskDate(raw: string) {
  const digits = raw.replace(/\D/g, "").slice(0, 8)
  const day = digits.slice(0, 2)
  const month = digits.slice(2, 4)
  const year = digits.slice(4, 8)
  const display = [day, month, year].filter((part) => part.length > 0).join("/")
  if (digits.length < 8) return { display, iso: null }
  const dayNumber = Number(day)
  const monthNumber = Number(month)
  const yearNumber = Number(year)
  const date = new Date(yearNumber, monthNumber - 1, dayNumber)
  const valid = date.getFullYear() === yearNumber && date.getMonth() === monthNumber - 1 && date.getDate() === dayNumber
  return { display, iso: valid ? `${year}-${month}-${day}` : null }
}

export function DateInput({
  id,
  value,
  onChange,
  required,
  min,
  className,
}: {
  id?: string
  value: string
  onChange: (iso: string) => void
  required?: boolean
  min?: string
  className?: string
}) {
  const [text, setText] = useState(() => toDisplay(value))
  const [open, setOpen] = useState(false)
  const selected = value ? parseISODate(value) : undefined

  useEffect(() => {
    setText(toDisplay(value))
  }, [value])

  return (
    <div className={cn("flex items-center gap-2", className)}>
      <Input
        id={id}
        inputMode="numeric"
        placeholder="dd/mm/aaaa"
        autoComplete="off"
        required={required}
        className="flex-1 min-w-0"
        value={text}
        onChange={(event) => {
          const next = maskDate(event.target.value)
          setText(next.display)
          if (next.iso && (!min || next.iso >= min)) onChange(next.iso)
          else if (!next.display) onChange("")
        }}
        onBlur={() => setText(toDisplay(value))}
      />
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <Button type="button" variant="outline" size="icon" className="shrink-0" aria-label="Abrir calendário">
            <CalendarIcon className="w-4 h-4" />
          </Button>
        </PopoverTrigger>
        <PopoverContent className="w-auto p-0" align="end">
          <Calendar
            mode="single"
            locale={ptBR}
            selected={selected}
            disabled={min ? { before: parseISODate(min) } : undefined}
            onSelect={(date) => {
              if (!date) return
              const iso = toISODate(date)
              onChange(iso)
              setText(toDisplay(iso))
              setOpen(false)
            }}
          />
        </PopoverContent>
      </Popover>
    </div>
  )
}
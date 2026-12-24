"use client"

import { useMemo, useState } from "react"
import { CurrencyValue } from "@/components/currency-value"

function readNumber(value: string) {
  const parsed = Number(value.replace(",", "."))
  return Number.isFinite(parsed) ? parsed : 0
}

function formatHours(value: number) {
  return value.toLocaleString("pt-BR", { maximumFractionDigits: 1 })
}

export function TimeValueCalculator() {
  const [hours, setHours] = useState("2")
  const [days, setDays] = useState("22")
  const [rate, setRate] = useState("80")

  const result = useMemo(() => {
    const hoursPerDay = Math.min(24, Math.max(0, readNumber(hours)))
    const daysPerMonth = Math.min(31, Math.max(0, readNumber(days)))
    const hourValue = Math.max(0, readNumber(rate))
    const monthHours = hoursPerDay * daysPerMonth
    return { monthHours, monthValue: monthHours * hourValue }
  }, [hours, days, rate])

  return (
    <div className="mt-8 overflow-hidden rounded-3xl border border-border bg-card">
      <div className="grid lg:grid-cols-[minmax(0,1.15fr)_minmax(16rem,0.85fr)]">
        <form className="grid gap-5 p-5 sm:p-7" onSubmit={(event) => event.preventDefault()}>
          <Field label="Horas dedicadas à administração por dia" value={hours} max={24} step="0.5" onChange={setHours} />
          <Field label="Dias trabalhados por mês" value={days} max={31} step="1" onChange={setDays} />
          <Field label="Valor de uma hora de atendimento" prefix="R$" value={rate} step="1" onChange={setRate} />
        </form>
        <div aria-live="polite" className="flex flex-col justify-center gap-6 border-t border-border bg-secondary/40 p-5 sm:p-7 lg:border-t-0 lg:border-l">
          <div>
            <p className="text-sm text-muted-foreground">Horas dedicadas à administração por mês</p>
            <p className="mt-1 text-4xl font-semibold tracking-tight tabular-nums">{formatHours(result.monthHours)} h</p>
          </div>
          <div>
            <p className="text-sm text-muted-foreground">Valor produtivo potencial</p>
            <p className="mt-1 break-words text-3xl font-semibold tracking-tight text-primary sm:text-4xl"><CurrencyValue amount={result.monthValue} /></p>
          </div>
        </div>
      </div>
    </div>
  )
}

function Field({
  label,
  value,
  max,
  step,
  prefix,
  onChange,
}: {
  label: string
  value: string
  max?: number
  step: string
  prefix?: string
  onChange: (value: string) => void
}) {
  return (
    <label className="block space-y-2">
      <span className="text-sm font-medium">{label}</span>
      <span className="flex h-14 items-center rounded-xl border border-input bg-background px-4 focus-within:border-ring focus-within:ring-ring/50 focus-within:ring-[3px]">
        {prefix ? <span className="mr-2 text-sm text-muted-foreground">{prefix}</span> : null}
        <input
          type="number"
          min={0}
          max={max}
          step={step}
          inputMode="decimal"
          value={value}
          onChange={(event) => onChange(event.target.value)}
          className="h-full w-full bg-transparent text-lg outline-none"
        />
      </span>
    </label>
  )
}

"use client"

import { concealCpf, digitsOnly, maskCpf } from "@/lib/format"
import { Input } from "@/components/ui/input"

export function CpfInput({
  id,
  value,
  onChange,
  required,
}: {
  id: string
  value: string
  onChange: (value: string) => void
  required?: boolean
}) {
  const digits = digitsOnly(value)
  const hidden = digits.length === 11

  function onInput(next: string) {
    if (!hidden || !next.includes("*")) {
      onChange(maskCpf(next))
      return
    }
    const typed = digitsOnly(next)
    const tail = digits.slice(9)
    const extra = typed.startsWith(tail) ? typed.slice(tail.length) : typed
    onChange(extra ? maskCpf(extra) : "")
  }

  return (
    <Input
      id={id}
      inputMode="numeric"
      autoComplete="off"
      spellCheck={false}
      maxLength={18}
      placeholder="000.000.000-00"
      title="Depois de completo, só os dois últimos dígitos ficam visíveis. Apague para digitar outro."
      aria-label="CPF"
      value={hidden ? concealCpf(value) : maskCpf(value)}
      required={required}
      onChange={(event) => onInput(event.target.value)}
      onKeyDown={(event) => {
        if (!hidden) return
        if (event.key === "Backspace" || event.key === "Delete") {
          event.preventDefault()
          onChange("")
        }
      }}
    />
  )
}

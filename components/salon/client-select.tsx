"use client"

import { useMemo, useState } from "react"
import type { Client } from "@/lib/types"

export function clientChoiceLabel(client: { name: string; phone: string | null }) {
  const digits = (client.phone || "").replace(/\D/g, "")
  return digits.length >= 4 ? `${client.name} · ${digits.slice(-4)}` : client.name
}

export function ClientSelect({
  id,
  clients,
  value,
  onChange,
  required = false,
}: {
  id: string
  clients: Client[]
  value: string
  onChange: (id: string) => void
  required?: boolean
}) {
  const [query, setQuery] = useState("")
  const options = useMemo(() => {
    const pool = clients.filter((client) => client.listed || client.id === value)
    const text = query.trim().toLowerCase()
    const digits = text.replace(/\D/g, "")
    if (!text) return pool
    return pool.filter((client) => {
      const phone = (client.phone || "").replace(/\D/g, "")
      return client.name.toLowerCase().includes(text) || (digits.length > 0 && phone.includes(digits))
    })
  }, [clients, query, value])

  return (
    <div className="space-y-2">
      <input
        id={id}
        value={query}
        onChange={(event) => setQuery(event.target.value)}
        placeholder="Buscar por nome ou telefone"
        className="h-9 w-full rounded-md border border-input bg-transparent px-3 text-sm"
      />
      <select
        aria-labelledby={id}
        value={value}
        required={required}
        onChange={(event) => onChange(event.target.value)}
        className="max-h-40 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
        size={Math.min(6, Math.max(options.length + 1, 2))}
      >
        <option value="">Selecione</option>
        {options.map((client) => (
          <option key={client.id} value={client.id}>
            {clientChoiceLabel(client)}
          </option>
        ))}
      </select>
    </div>
  )
}

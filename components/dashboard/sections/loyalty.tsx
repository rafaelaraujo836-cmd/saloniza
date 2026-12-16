"use client"

import { useMemo, useState } from "react"
import { toast } from "sonner"
import { useSalon } from "@/components/salon/salon-provider"
import { createClient } from "@/lib/supabase/client"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { initials } from "@/lib/format"

export function LoyaltySection() {
  const { salon, clients, appointments, search, reload } = useSalon()
  const [draft, setDraft] = useState(String(salon.loyalty_goal || 10))
  const [pending, setPending] = useState(false)
  const every = salon.loyalty_goal >= 2 ? salon.loyalty_goal : 10
  const query = search.trim().toLowerCase()

  const rows = useMemo(() => {
    return clients
      .filter((client) => client.listed)
      .map((client) => {
        const visits = appointments.filter((item) => item.client_id === client.id).length
        const into = every > 0 ? visits % every : 0
        const reward = visits > 0 && into === 0
        return { client, visits, into: reward ? every : into, reward }
      })
      .filter((row) => row.visits > 0)
      .filter((row) => !query || [row.client.name, row.client.phone || "", row.client.email || ""].join(" ").toLowerCase().includes(query))
      .sort((a, b) => Number(b.reward) - Number(a.reward) || b.visits - a.visits)
  }, [appointments, clients, every, query])

  async function onSave(event: React.FormEvent) {
    event.preventDefault()
    const value = Number(draft)
    if (!Number.isInteger(value) || value < 2 || value > 50) {
      toast.error("A meta fica entre 2 e 50 visitas.")
      return
    }
    setPending(true)
    try {
      const supabase = createClient()
      const { error } = await supabase.from("salons").update({ loyalty_goal: value }).eq("id", salon.id)
      if (error) throw error
      await reload()
      toast.success("Meta de fidelidade salva no salão.")
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Não foi possível salvar a meta.")
    } finally {
      setPending(false)
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-lg font-semibold">Fidelidade</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          A meta fica na conta do salão. Cada atendimento conta uma visita. Quando a cliente completa a meta, o cartão mostra que o prêmio pode ser entregue.
        </p>
      </div>
      <form className="flex flex-col gap-3 rounded-xl border border-border bg-card p-5 sm:flex-row sm:items-end" onSubmit={onSave}>
        <div className="space-y-2">
          <Label htmlFor="loyalty-every">Visitas para o prêmio</Label>
          <Input id="loyalty-every" inputMode="numeric" value={draft} onChange={(event) => setDraft(event.target.value)} className="w-32" />
        </div>
        <Button type="submit" disabled={pending}>{pending ? "Salvando..." : "Salvar meta"}</Button>
      </form>
      {rows.length === 0 ? (
        <div className="rounded-xl border border-border bg-card p-8 text-sm text-muted-foreground">
          Ainda não há visitas para acompanhar.
        </div>
      ) : (
        <div className="grid gap-3">
          {rows.map((row) => (
            <article key={row.client.id} className="rounded-xl border border-border bg-card p-4">
              <div className="flex items-center gap-3">
                <span className="flex size-10 items-center justify-center rounded-full bg-secondary text-xs font-semibold text-secondary-foreground">
                  {initials(row.client.name)}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium">{row.client.name}</p>
                  <p className="text-xs text-muted-foreground">{row.visits} visita{row.visits === 1 ? "" : "s"}</p>
                </div>
                {row.reward ? <span className="rounded-full bg-primary px-2 py-1 text-xs text-primary-foreground">Prêmio disponível</span> : null}
              </div>
              <div className="mt-3 h-2 overflow-hidden rounded-full bg-secondary">
                <div className="h-full rounded-full bg-primary" style={{ width: `${Math.min(100, (row.into / every) * 100)}%` }} />
              </div>
              <p className="mt-2 text-xs text-muted-foreground">{row.into} de {every}</p>
            </article>
          ))}
        </div>
      )}
    </div>
  )
}

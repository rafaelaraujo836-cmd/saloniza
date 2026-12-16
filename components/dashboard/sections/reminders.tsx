"use client"

import { useEffect, useMemo, useState } from "react"
import { createClient } from "@/lib/supabase/client"
import { useSalon } from "@/components/salon/salon-provider"
import { formatBRL, formatShortDate, toISODate } from "@/lib/format"

type Cancellation = {
  id: string
  client_name: string
  phone: string | null
  service_name: string
  scheduled_at: string
  starts_at: string
  cancelled_at: string
}

export function RemindersSection() {
  const { clients, services, appointments, payments, recurringExpenses, search } = useSalon()
  const [cancellations, setCancellations] = useState<Cancellation[]>([])
  const query = search.trim().toLowerCase()
  const today = toISODate(new Date())

  useEffect(() => {
    const supabase = createClient()
    supabase
      .from("appointment_cancellations")
      .select("id, client_name, phone, service_name, scheduled_at, starts_at, cancelled_at")
      .order("cancelled_at", { ascending: false })
      .limit(40)
      .then(({ data }) => setCancellations((data || []) as Cancellation[]))
  }, [appointments.length])

  const booked = useMemo(() => {
    const limit = Date.now() - 7 * 24 * 60 * 60 * 1000
    return appointments
      .filter((item) => new Date(item.created_at).getTime() >= limit)
      .sort((a, b) => b.created_at.localeCompare(a.created_at))
  }, [appointments])

  const paymentReminders = useMemo(() => {
    return appointments
      .filter((item) => item.payment_status !== "paid" && item.scheduled_at <= today)
      .map((item) => {
        const client = clients.find((entry) => entry.id === item.client_id)
        const service = services.find((entry) => entry.id === item.service_id)
        const paid = payments.filter((payment) => payment.appointment_id === item.id).reduce((sum, payment) => sum + payment.amount, 0)
        return {
          id: item.id,
          name: client?.name || "Cliente",
          detail: `${item.service_name} · ${formatShortDate(item.scheduled_at)} às ${item.starts_at.slice(0, 5)}`,
          amount: Math.max((service?.price || 0) - paid, 0),
        }
      })
  }, [appointments, clients, payments, services, today])

  const fixed = recurringExpenses.map((item) => ({
    id: item.id,
    name: item.name,
    detail: `Todo dia ${item.due_day}`,
    amount: item.amount,
  }))

  function matches(text: string) {
    return !query || text.toLowerCase().includes(query)
  }

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-lg font-semibold">Lembretes</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Pagamentos em aberto, custos fixos, quem acabou de agendar e quem cancelou. As mensagens automáticas ficam em WhatsApp e Lembretes.
        </p>
      </div>
      <ReminderGroup
        title="Pagamentos"
        empty="Nenhum atendimento em aberto para cobrar."
        rows={paymentReminders.filter((item) => matches(`${item.name} ${item.detail}`))}
      />
      <ReminderGroup
        title="Custos fixos"
        empty="Nenhum custo fixo cadastrado no financeiro."
        rows={fixed.filter((item) => matches(`${item.name} ${item.detail}`))}
      />
      <section className="rounded-xl border border-border bg-card p-5">
        <h3 className="text-sm font-semibold">Alguém agendou</h3>
        <div className="mt-3 space-y-2">
          {booked.filter((item) => {
            const client = clients.find((entry) => entry.id === item.client_id)
            return matches(`${client?.name || ""} ${item.service_name}`)
          }).length === 0 ? <p className="text-sm text-muted-foreground">Nenhum agendamento novo nos últimos 7 dias.</p> : null}
          {booked
            .filter((item) => {
              const client = clients.find((entry) => entry.id === item.client_id)
              return matches(`${client?.name || ""} ${item.service_name}`)
            })
            .map((item) => {
              const client = clients.find((entry) => entry.id === item.client_id)
              return (
                <div key={item.id} className="rounded-lg bg-secondary/40 px-3 py-2">
                  <p className="text-sm font-medium">{client?.name || "Cliente"} marcou {item.service_name}</p>
                  <p className="text-xs text-muted-foreground">
                    {formatShortDate(item.scheduled_at)} às {item.starts_at.slice(0, 5)}
                  </p>
                </div>
              )
            })}
        </div>
      </section>
      <section className="rounded-xl border border-border bg-card p-5">
        <h3 className="text-sm font-semibold">Quem cancelou</h3>
        <div className="mt-3 space-y-2">
          {cancellations.filter((item) => matches(`${item.client_name} ${item.service_name} ${item.phone || ""}`)).length === 0 ? (
            <p className="text-sm text-muted-foreground">Nenhum cancelamento registrado.</p>
          ) : null}
          {cancellations
            .filter((item) => matches(`${item.client_name} ${item.service_name} ${item.phone || ""}`))
            .map((item) => (
              <div key={item.id} className="rounded-lg bg-secondary/40 px-3 py-2">
                <p className="text-sm font-medium">{item.client_name} cancelou {item.service_name}</p>
                <p className="text-xs text-muted-foreground">
                  Era {formatShortDate(item.scheduled_at)} às {String(item.starts_at).slice(0, 5)}
                  {item.phone ? ` · ${item.phone}` : ""}
                </p>
              </div>
            ))}
        </div>
      </section>
    </div>
  )
}

function ReminderGroup({
  title,
  empty,
  rows,
}: {
  title: string
  empty: string
  rows: { id: string; name: string; detail: string; amount: number }[]
}) {
  return (
    <section className="rounded-xl border border-border bg-card p-5">
      <h3 className="text-sm font-semibold">{title}</h3>
      <div className="mt-3 space-y-2">
        {rows.length === 0 ? <p className="text-sm text-muted-foreground">{empty}</p> : null}
        {rows.map((row) => (
          <div key={row.id} className="flex items-center justify-between gap-3 rounded-lg bg-secondary/40 px-3 py-2">
            <div className="min-w-0">
              <p className="truncate text-sm font-medium">{row.name}</p>
              <p className="text-xs text-muted-foreground">{row.detail}</p>
            </div>
            <span className="text-sm font-semibold">{formatBRL(row.amount)}</span>
          </div>
        ))}
      </div>
    </section>
  )
}

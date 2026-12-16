"use client"

import { useEffect, useState } from "react"
import { toast } from "sonner"
import { useSalon } from "@/components/salon/salon-provider"
import { createClient } from "@/lib/supabase/client"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { formatBRL, toISODate } from "@/lib/format"

type ServicePlan = {
  id: string
  name: string
  service_id: string | null
  service_name: string
  visits_per_month: number
  price: number
}

type ClientPlan = {
  id: string
  client_id: string
  plan_id: string
  started_at: string
}

export function PlansSection() {
  const { salon, services, clients, appointments, search, reload } = useSalon()
  const [plans, setPlans] = useState<ServicePlan[]>([])
  const [members, setMembers] = useState<ClientPlan[]>([])
  const [name, setName] = useState("")
  const [serviceId, setServiceId] = useState("")
  const [visits, setVisits] = useState("4")
  const [price, setPrice] = useState("")
  const [clientId, setClientId] = useState("")
  const [planId, setPlanId] = useState("")
  const [pending, setPending] = useState(false)
  const query = search.trim().toLowerCase()
  const month = toISODate(new Date()).slice(0, 7)

  async function load() {
    const supabase = createClient()
    const [planRes, memberRes] = await Promise.all([
      supabase.from("service_plans").select("id, name, service_id, service_name, visits_per_month, price").order("name"),
      supabase.from("client_plans").select("id, client_id, plan_id, started_at").order("created_at", { ascending: false }),
    ])
    if (planRes.error) throw planRes.error
    if (memberRes.error) throw memberRes.error
    setPlans((planRes.data || []).map((row) => ({ ...row, price: Number(row.price) || 0, visits_per_month: Number(row.visits_per_month) || 1 })))
    setMembers(memberRes.data || [])
  }

  useEffect(() => {
    load().catch((error) => toast.error(error instanceof Error ? error.message : "Não foi possível carregar os planos."))
  }, [salon.owner_id])

  const visible = plans.filter((plan) => !query || `${plan.name} ${plan.service_name}`.toLowerCase().includes(query))

  async function onCreate(event: React.FormEvent) {
    event.preventDefault()
    const service = services.find((item) => item.id === serviceId)
    const times = Number(visits)
    const amount = Number(price.replace(",", ".")) || 0
    if (!name.trim() || !service || !Number.isInteger(times) || times < 1 || times > 31) {
      toast.error("Informe o nome, o serviço e quantas vezes por mês.")
      return
    }
    setPending(true)
    try {
      const supabase = createClient()
      const { error } = await supabase.from("service_plans").insert({
        owner_id: salon.owner_id,
        name: name.trim(),
        service_id: service.id,
        service_name: service.name,
        visits_per_month: times,
        price: amount,
      })
      if (error) throw error
      setName("")
      setPrice("")
      await load()
      await reload()
      toast.success("Plano mensal criado.")
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Não foi possível criar o plano.")
    } finally {
      setPending(false)
    }
  }

  async function assign(event: React.FormEvent) {
    event.preventDefault()
    if (!clientId || !planId) {
      toast.error("Escolha a cliente e o plano.")
      return
    }
    setPending(true)
    try {
      const supabase = createClient()
      const { error } = await supabase.from("client_plans").insert({
        owner_id: salon.owner_id,
        client_id: clientId,
        plan_id: planId,
        started_at: toISODate(new Date()),
      })
      if (error) throw error
      await load()
      toast.success("Plano ligado a esta cliente.")
    } catch (error) {
      const message = error instanceof Error ? error.message : ""
      toast.error(message.includes("duplicate") || message.includes("unique") ? "Essa cliente já está nesse plano." : message || "Não foi possível ligar o plano.")
    } finally {
      setPending(false)
    }
  }

  async function removePlan(id: string) {
    const supabase = createClient()
    const { error } = await supabase.from("service_plans").delete().eq("id", id)
    if (error) {
      toast.error(error.message)
      return
    }
    await load()
  }

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-lg font-semibold">Planos</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Um plano mensal libera um serviço algumas vezes no mês. Exemplo: corte de cabelo, quatro vezes.
        </p>
      </div>
      <form onSubmit={onCreate} className="space-y-4 rounded-xl border border-border bg-card p-5">
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-2">
            <Label htmlFor="plan-name">Nome do plano</Label>
            <Input id="plan-name" value={name} onChange={(event) => setName(event.target.value)} placeholder="Corte mensal" />
          </div>
          <div className="space-y-2">
            <Label htmlFor="plan-service">Serviço</Label>
            <select id="plan-service" value={serviceId} onChange={(event) => setServiceId(event.target.value)} className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm">
              <option value="">Escolha</option>
              {services.map((service) => <option key={service.id} value={service.id}>{service.name}</option>)}
            </select>
          </div>
          <div className="space-y-2">
            <Label htmlFor="plan-visits">Vezes por mês</Label>
            <Input id="plan-visits" inputMode="numeric" value={visits} onChange={(event) => setVisits(event.target.value)} />
          </div>
          <div className="space-y-2">
            <Label htmlFor="plan-price">Valor mensal</Label>
            <Input id="plan-price" inputMode="decimal" value={price} onChange={(event) => setPrice(event.target.value)} placeholder="0,00" />
          </div>
        </div>
        <Button type="submit" disabled={pending}>{pending ? "Salvando..." : "Criar plano"}</Button>
      </form>

      {visible.length === 0 ? (
        <div className="rounded-xl border border-border bg-card p-8 text-sm text-muted-foreground">Nenhum plano criado.</div>
      ) : (
        <div className="grid gap-3">
          {visible.map((plan) => (
            <article key={plan.id} className="rounded-xl border border-border bg-card p-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="font-medium">{plan.name}</p>
                  <p className="text-sm text-muted-foreground">{plan.service_name} · {plan.visits_per_month} vez{plan.visits_per_month === 1 ? "" : "es"} por mês · {formatBRL(plan.price)}</p>
                </div>
                <button type="button" className="text-xs text-muted-foreground hover:text-destructive" onClick={() => void removePlan(plan.id)}>Remover</button>
              </div>
              <div className="mt-3 space-y-2">
                {members.filter((member) => member.plan_id === plan.id).map((member) => {
                  const client = clients.find((item) => item.id === member.client_id)
                  const used = appointments.filter((item) => item.client_id === member.client_id && item.scheduled_at >= member.started_at && item.scheduled_at.startsWith(month) && (item.service_id === plan.service_id || item.service_name === plan.service_name)).length
                  return (
                    <p key={member.id} className="text-sm text-muted-foreground">
                      {client?.name || "Cliente"} · {used} de {plan.visits_per_month} neste mês
                    </p>
                  )
                })}
              </div>
            </article>
          ))}
        </div>
      )}

      {plans.length > 0 ? (
        <form onSubmit={assign} className="grid gap-3 rounded-xl border border-border bg-card p-5 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
          <div className="space-y-2">
            <Label htmlFor="plan-client">Cliente</Label>
            <select id="plan-client" value={clientId} onChange={(event) => setClientId(event.target.value)} className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm">
              <option value="">Escolha</option>
              {clients.filter((client) => client.listed).map((client) => <option key={client.id} value={client.id}>{client.name}</option>)}
            </select>
          </div>
          <div className="space-y-2">
            <Label htmlFor="plan-pick">Plano</Label>
            <select id="plan-pick" value={planId} onChange={(event) => setPlanId(event.target.value)} className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm">
              <option value="">Escolha</option>
              {plans.map((plan) => <option key={plan.id} value={plan.id}>{plan.name}</option>)}
            </select>
          </div>
          <Button type="submit" disabled={pending}>Ligar à cliente</Button>
        </form>
      ) : null}
    </div>
  )
}

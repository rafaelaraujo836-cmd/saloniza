"use client"

import { useEffect, useMemo, useState } from "react"
import { Trash2 } from "lucide-react"
import { toast } from "sonner"
import { DateInput } from "@/components/salon/date-input"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { adminCall } from "@/lib/admin"
import { formatBRL, formatShortDate, textIncludes, toISODate } from "@/lib/format"
import { asTrafficId, TRAFFIC_OPTIONS, type TrafficId } from "@/lib/traffic"

type Entry = {
  id: string
  description: string
  amount: number
  date: string
  traffic: TrafficId
}

type FinancePayload = {
  expenses?: Array<{ id: string; name: string; amount: number; spent_at: string; traffic?: string }>
}

type Lead = { traffic?: string }

function money(value: unknown) {
  return Number(value) || 0
}

function parseAmount(value: string) {
  const amount = Number(value.replace(/\./g, "").replace(",", "."))
  return Number.isFinite(amount) && amount >= 0 ? amount : null
}

export function AdminTrafficPage({ token, onExpired, query }: { token: string; onExpired: () => void; query: string }) {
  const [expenses, setExpenses] = useState<Entry[]>([])
  const [leads, setLeads] = useState<TrafficId[]>([])

  function fail(error: unknown, fallback: string) {
    const message = error instanceof Error ? error.message : ""
    if (message.toLowerCase().includes("sessão")) onExpired()
    else toast.error(message || fallback)
  }

  async function load() {
    try {
      const [finance, leadRows] = await Promise.all([
        adminCall<FinancePayload>("admin_platform_finance", {
          p_token: token,
          p_start: "2000-01-01",
          p_end: "2100-12-31",
        }),
        adminCall<Lead[]>("admin_platform_leads", { p_token: token }),
      ])
      setExpenses(
        (finance?.expenses || []).map((item) => ({
          id: item.id,
          description: item.name,
          amount: money(item.amount),
          date: String(item.spent_at).slice(0, 10),
          traffic: asTrafficId(item.traffic),
        })),
      )
      setLeads((Array.isArray(leadRows) ? leadRows : []).map((item) => asTrafficId(item.traffic)))
    } catch (error) {
      fail(error, "Não foi possível carregar o tráfego.")
    }
  }

  useEffect(() => {
    void load()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token])

  const rows = useMemo(
    () =>
      TRAFFIC_OPTIONS.map((option) => {
        const entries = expenses.filter((item) => item.traffic === option.id)
        return {
          ...option,
          entries,
          spent: entries.reduce((total, item) => total + item.amount, 0),
          leads: leads.filter((item) => item === option.id).length,
        }
      }),
    [expenses, leads],
  )
  const visibleRows = rows.filter((row) => textIncludes(
    query,
    row.label,
    formatBRL(row.spent),
    String(row.leads),
    ...row.entries.map((entry) => `${entry.description} ${formatBRL(entry.amount)}`),
  ))

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold">Tráfego</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Adicione ou altere o gasto de cada rede. O lançamento entra direto em Finanças, como saída, e o total daqui acompanha essa alteração.
        </p>
      </div>
      <div className="grid gap-4 xl:grid-cols-2">
        {visibleRows.length === 0 ? <p className="text-sm text-muted-foreground">Nenhuma rede encontrada.</p> : null}
        {visibleRows.map((row) => (
          <TrafficCard
            key={row.id}
            id={row.id}
            label={row.label}
            spent={row.spent}
            leads={row.leads}
            entries={row.entries}
            token={token}
            onChanged={load}
            onFail={fail}
          />
        ))}
      </div>
    </div>
  )
}

function TrafficCard({
  id,
  label,
  spent,
  leads,
  entries,
  token,
  onChanged,
  onFail,
}: {
  id: TrafficId
  label: string
  spent: number
  leads: number
  entries: Entry[]
  token: string
  onChanged: () => Promise<void>
  onFail: (error: unknown, fallback: string) => void
}) {
  const [description, setDescription] = useState("")
  const [amount, setAmount] = useState("")
  const [date, setDate] = useState(() => toISODate(new Date()))
  const [drafts, setDrafts] = useState<Record<string, string>>({})
  const [pending, setPending] = useState(false)

  async function add(event: React.FormEvent) {
    event.preventDefault()
    const value = parseAmount(amount)
    if (value == null || !date) {
      toast.error("Informe o valor e a data.")
      return
    }
    setPending(true)
    try {
      await adminCall("admin_platform_finance_add", {
        p_token: token,
        p_direction: "out",
        p_name: description.trim() || label,
        p_amount: value,
        p_date: date,
        p_tag: "Gastos com anúncios",
        p_traffic: id,
      })
      toast.success("Gasto lançado em Finanças.")
      setDescription("")
      setAmount("")
      await onChanged()
    } catch (error) {
      onFail(error, "Não foi possível lançar.")
    } finally {
      setPending(false)
    }
  }

  async function save(entry: Entry) {
    const value = parseAmount(drafts[entry.id] ?? "")
    if (value == null) {
      toast.error("Informe um valor válido.")
      return
    }
    try {
      await adminCall("admin_platform_finance_update", {
        p_token: token,
        p_id: entry.id,
        p_amount: value,
      })
      toast.success("Valor atualizado em Finanças.")
      setDrafts((current) => {
        const next = { ...current }
        delete next[entry.id]
        return next
      })
      await onChanged()
    } catch (error) {
      onFail(error, "Não foi possível alterar o valor.")
    }
  }

  async function remove(entry: Entry) {
    try {
      await adminCall("admin_platform_finance_delete", {
        p_token: token,
        p_bucket: "expense",
        p_id: entry.id,
      })
      await onChanged()
    } catch (error) {
      onFail(error, "Não foi possível remover.")
    }
  }

  return (
    <article className="space-y-4 rounded-xl border border-border bg-card p-5">
      <div>
        <p className="text-sm font-semibold">{label}</p>
        <p className="mt-2 text-2xl font-semibold">{formatBRL(spent)}</p>
        <p className="mt-1 text-xs text-muted-foreground">
          {entries.length} {entries.length === 1 ? "lançamento" : "lançamentos"} · {leads} {leads === 1 ? "lead" : "leads"}
        </p>
      </div>
      <form onSubmit={add} className="space-y-3">
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-2">
            <Label htmlFor={`traffic-amount-${id}`}>Valor</Label>
            <Input id={`traffic-amount-${id}`} inputMode="decimal" value={amount} onChange={(event) => setAmount(event.target.value)} placeholder="0,00" />
          </div>
          <div className="space-y-2">
            <Label htmlFor={`traffic-date-${id}`}>Data</Label>
            <DateInput id={`traffic-date-${id}`} value={date} onChange={setDate} />
          </div>
        </div>
        <div className="space-y-2">
          <Label htmlFor={`traffic-name-${id}`}>Descrição</Label>
          <Input id={`traffic-name-${id}`} value={description} onChange={(event) => setDescription(event.target.value)} placeholder={label} />
        </div>
        <Button type="submit" size="sm" disabled={pending}>{pending ? "Salvando..." : "Adicionar em Finanças"}</Button>
      </form>
      <div className="space-y-2">
        {entries.map((entry) => {
          const draft = drafts[entry.id]
          const changed = draft != null && parseAmount(draft) !== entry.amount
          return (
            <div key={entry.id} className="flex items-center gap-2 rounded-lg bg-secondary/40 px-3 py-2">
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium">{entry.description}</p>
                <p className="text-xs text-muted-foreground">{formatShortDate(entry.date)}</p>
              </div>
              <Input
                aria-label={`Valor de ${entry.description}`}
                inputMode="decimal"
                className="h-8 w-28"
                value={draft ?? String(entry.amount).replace(".", ",")}
                onChange={(event) => setDrafts((current) => ({ ...current, [entry.id]: event.target.value }))}
              />
              {changed ? (
                <Button type="button" size="sm" variant="outline" onClick={() => void save(entry)}>Salvar</Button>
              ) : null}
              <button type="button" className="text-muted-foreground hover:text-destructive" aria-label={`Remover ${entry.description}`} onClick={() => void remove(entry)}>
                <Trash2 className="size-4" />
              </button>
            </div>
          )
        })}
      </div>
    </article>
  )
}

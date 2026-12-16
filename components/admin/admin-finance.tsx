"use client"

import { useEffect, useMemo, useState } from "react"
import { Trash2 } from "lucide-react"
import { toast } from "sonner"
import { DateInput } from "@/components/salon/date-input"
import { AdminFinanceReportsCard } from "@/components/admin/admin-reports"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { adminCall } from "@/lib/admin"
import { formatBRL, formatShortDate, textIncludes, toISODate } from "@/lib/format"
import { asTrafficId, trafficLabel, type TrafficId } from "@/lib/traffic"

const IN_TAGS = ["Investimento", "Ganhos", "Outros"]
const OUT_TAGS = ["Investimento", "Gastos com anúncios", "Gastos com influenciador", "Gastos com sistema"]
const CUSTOM_TAG = "personalizada"

type Direction = "in" | "out"

type Entry = {
  id: string
  direction: Direction
  description: string
  amount: number
  date: string
  tag: string
  traffic: TrafficId
  createdAt: string
}

type FinancePayload = {
  incomes?: Array<{ id: string; name: string; amount: number; received_at: string; tag?: string; traffic?: string; created_at?: string }>
  expenses?: Array<{ id: string; name: string; amount: number; spent_at: string; tag?: string; traffic?: string; created_at?: string }>
}

function money(value: unknown) {
  return Number(value) || 0
}

export function AdminFinancePage({ token, onExpired, query }: { token: string; onExpired: () => void; query: string }) {
  const [entries, setEntries] = useState<Entry[]>([])
  const [description, setDescription] = useState("")
  const [amount, setAmount] = useState("")
  const [date, setDate] = useState(() => toISODate(new Date()))
  const [direction, setDirection] = useState<Direction>("in")
  const [tagChoice, setTagChoice] = useState(IN_TAGS[0])
  const [customTag, setCustomTag] = useState("")
  const [pending, setPending] = useState(false)

  const presets = direction === "in" ? IN_TAGS : OUT_TAGS

  function fail(error: unknown, fallback: string) {
    const message = error instanceof Error ? error.message : ""
    if (message.toLowerCase().includes("sessão")) onExpired()
    else toast.error(message || fallback)
  }

  async function load() {
    try {
      const finance = await adminCall<FinancePayload>("admin_platform_finance", {
        p_token: token,
        p_start: "2000-01-01",
        p_end: "2100-12-31",
      })
      const incomes = (finance?.incomes || []).map((item) => ({
        id: item.id,
        direction: "in" as const,
        description: item.name,
        amount: money(item.amount),
        date: String(item.received_at).slice(0, 10),
        tag: item.tag || "",
        traffic: asTrafficId(item.traffic),
        createdAt: item.created_at || "",
      }))
      const expenses = (finance?.expenses || []).map((item) => ({
        id: item.id,
        direction: "out" as const,
        description: item.name,
        amount: money(item.amount),
        date: String(item.spent_at).slice(0, 10),
        tag: item.tag || "",
        traffic: asTrafficId(item.traffic),
        createdAt: item.created_at || "",
      }))
      setEntries([...incomes, ...expenses].sort((a, b) => `${b.date}T${b.createdAt}`.localeCompare(`${a.date}T${a.createdAt}`)))
    } catch (error) {
      fail(error, "Não foi possível carregar as finanças.")
    }
  }

  useEffect(() => {
    void load()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token])

  const totals = useMemo(() => {
    const incoming = entries.filter((item) => item.direction === "in").reduce((total, item) => total + item.amount, 0)
    const outgoing = entries.filter((item) => item.direction === "out").reduce((total, item) => total + item.amount, 0)
    return { incoming, outgoing, balance: incoming - outgoing }
  }, [entries])
  const visibleEntries = entries.filter((entry) => textIncludes(
    query,
    entry.description,
    entry.tag,
    entry.direction === "in" ? "entrada" : "saída",
    formatBRL(entry.amount),
    entry.traffic !== "none" ? trafficLabel(entry.traffic) : "",
  ))

  function changeDirection(next: Direction) {
    setDirection(next)
    const nextPresets = next === "in" ? IN_TAGS : OUT_TAGS
    if (tagChoice !== CUSTOM_TAG && !nextPresets.includes(tagChoice)) setTagChoice(nextPresets[0])
  }

  async function onSubmit(event: React.FormEvent) {
    event.preventDefault()
    const value = Number(amount.replace(/\./g, "").replace(",", "."))
    const tag = tagChoice === CUSTOM_TAG ? customTag.trim() : tagChoice
    if (!description.trim() || !Number.isFinite(value) || value < 0 || !date || !tag) {
      toast.error("Informe descrição, valor, data e tag.")
      return
    }
    setPending(true)
    try {
      await adminCall("admin_platform_finance_add", {
        p_token: token,
        p_direction: direction,
        p_name: description.trim(),
        p_amount: value,
        p_date: date,
        p_tag: tag,
        p_traffic: "none",
      })
      toast.success(direction === "in" ? "Entrada lançada." : "Saída lançada.")
      setDescription("")
      setAmount("")
      setCustomTag("")
      await load()
    } catch (error) {
      fail(error, "Não foi possível salvar.")
    } finally {
      setPending(false)
    }
  }

  async function removeEntry(entry: Entry) {
    try {
      await adminCall("admin_platform_finance_delete", {
        p_token: token,
        p_bucket: entry.direction === "in" ? "income" : "expense",
        p_id: entry.id,
      })
      await load()
    } catch (error) {
      fail(error, "Não foi possível remover.")
    }
  }

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-semibold">Finanças</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Lançamentos avulsos da plataforma, com descrição, data e tag. O que for lançado em Tráfego aparece aqui sozinho. Esses valores não alteram o início.
        </p>
      </div>
      <div className="grid gap-4 sm:grid-cols-3">
        <Summary title="Entradas" value={formatBRL(totals.incoming)} />
        <Summary title="Saídas" value={formatBRL(totals.outgoing)} />
        <Summary title="Saldo" value={formatBRL(totals.balance)} negative={totals.balance < 0} />
      </div>
      <AdminFinanceReportsCard token={token} onExpired={onExpired} query={query} />
      <form onSubmit={onSubmit} className="space-y-4 rounded-xl border border-border bg-card p-5">
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-2">
            <Label htmlFor="admin-finance-direction">Movimento</Label>
            <select id="admin-finance-direction" value={direction} onChange={(event) => changeDirection(event.target.value as Direction)} className="h-9 w-full rounded-md border border-input bg-transparent px-3 text-sm">
              <option value="in">Entrada</option>
              <option value="out">Saída</option>
            </select>
          </div>
          <div className="space-y-2">
            <Label htmlFor="admin-finance-amount">Valor</Label>
            <Input id="admin-finance-amount" inputMode="decimal" value={amount} onChange={(event) => setAmount(event.target.value)} placeholder="0,00" />
          </div>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-2">
            <Label htmlFor="admin-finance-date">Data</Label>
            <DateInput id="admin-finance-date" value={date} onChange={setDate} />
          </div>
          <div className="space-y-2">
            <Label htmlFor="admin-finance-tag">Tag</Label>
            <select id="admin-finance-tag" value={tagChoice} onChange={(event) => setTagChoice(event.target.value)} className="h-9 w-full rounded-md border border-input bg-transparent px-3 text-sm">
              {presets.map((tag) => (
                <option key={tag} value={tag}>{tag}</option>
              ))}
              <option value={CUSTOM_TAG}>Personalizada</option>
            </select>
          </div>
        </div>
        {tagChoice === CUSTOM_TAG ? (
          <div className="space-y-2">
            <Label htmlFor="admin-finance-custom-tag">Tag personalizada</Label>
            <Input id="admin-finance-custom-tag" value={customTag} onChange={(event) => setCustomTag(event.target.value)} placeholder="Escreva a tag" />
          </div>
        ) : null}
        <div className="space-y-2">
          <Label htmlFor="admin-finance-description">Descrição</Label>
          <Input id="admin-finance-description" value={description} onChange={(event) => setDescription(event.target.value)} placeholder="O que entrou ou saiu" />
        </div>
        <Button type="submit" disabled={pending}>{pending ? "Salvando..." : direction === "in" ? "Lançar entrada" : "Lançar saída"}</Button>
      </form>
      <section className="rounded-xl border border-border bg-card p-5">
        <h2 className="text-sm font-semibold">Histórico</h2>
        <div className="mt-3 space-y-2">
          {visibleEntries.length === 0 ? <p className="text-sm text-muted-foreground">{query.trim() ? "Nenhum lançamento encontrado." : "Nenhum lançamento ainda."}</p> : null}
          {visibleEntries.map((entry) => (
            <div key={entry.id} className="flex items-center justify-between gap-3 rounded-lg bg-secondary/40 px-3 py-2">
              <div className="min-w-0">
                <p className="truncate text-sm font-medium">{entry.description}</p>
                <p className="text-xs text-muted-foreground">
                  {entry.direction === "in" ? "Entrada" : "Saída"} · {entry.tag}
                  {entry.traffic !== "none" ? ` · ${trafficLabel(entry.traffic)}` : ""} · {formatShortDate(entry.date)}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <span className="text-sm font-semibold">{formatBRL(entry.amount)}</span>
                <button type="button" className="text-muted-foreground hover:text-destructive" aria-label={`Remover ${entry.description}`} onClick={() => void removeEntry(entry)}>
                  <Trash2 className="size-4" />
                </button>
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  )
}

function Summary({ title, value, negative }: { title: string; value: string; negative?: boolean }) {
  return (
    <article className="rounded-xl border border-border bg-card p-5">
      <p className="text-sm text-muted-foreground">{title}</p>
      <p className={`mt-2 text-2xl font-semibold ${negative ? "text-destructive" : ""}`}>{value}</p>
    </article>
  )
}


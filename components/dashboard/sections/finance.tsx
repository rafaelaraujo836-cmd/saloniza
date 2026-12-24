"use client"

import { CurrencyValue } from "@/components/currency-value"
import { SwipeRow } from "@/components/ui/swipe-row"

import { useMemo, useState } from "react"
import { Trash2 } from "lucide-react"
import { createClient } from "@/lib/supabase/client"
import { toast } from "sonner"
import { DateInput } from "@/components/salon/date-input"
import { FinanceReportsCard } from "@/components/dashboard/sections/reports"
import { useSalon } from "@/components/salon/salon-provider"
import { Button } from "@/components/ui/button"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { financePeriod } from "@/lib/finance-period"
import { formatBRL, formatShortDate, inRange, parseISODate, resolveRange, toISODate } from "@/lib/format"

export function FinanceSection() {
  const {
    payments,
    expenses,
    recurringExpenses,
    incomes,
    recurringIncomes,
    employees,
    commissions,
    products,
    productSales,
    productStock,
    search,
    addExpense,
    deleteExpense,
    addRecurringExpense,
    deleteRecurringExpense,
    addIncome,
    deleteIncome,
    addRecurringIncome,
    deleteRecurringIncome,
  } = useSalon()
  const [name, setName] = useState("")
  const [amount, setAmount] = useState("")
  const [date, setDate] = useState(() => toISODate(new Date()))
  const [direction, setDirection] = useState<"in" | "out">("out")
  const [kind, setKind] = useState<"once" | "fixed">("once")
  const [pending, setPending] = useState(false)
  const [reportOpen, setReportOpen] = useState(false)
  const range = useMemo(() => resolveRange("month", "", ""), [])
  const query = search.trim().toLowerCase()

  const month = useMemo(
    () => financePeriod({
      payments,
      expenses,
      recurringExpenses,
      incomes,
      recurringIncomes,
      employees,
      commissions,
      products,
      productSales,
      productStock,
      start: range.start,
      end: range.end,
      days: range.days,
    }),
    [commissions, employees, expenses, incomes, payments, productSales, productStock, products, range, recurringExpenses, recurringIncomes],
  )

  const visibleExpenses = expenses.filter((item) => !query || item.name.toLowerCase().includes(query))
  const visibleIncomes = incomes.filter((item) => !query || item.name.toLowerCase().includes(query))
  const visibleFixedOut = recurringExpenses.filter((item) => !query || item.name.toLowerCase().includes(query))
  const visibleFixedIn = recurringIncomes.filter((item) => !query || item.name.toLowerCase().includes(query))

  async function onSubmit(event: React.FormEvent) {
    event.preventDefault()
    const value = Number(amount.replace(",", "."))
    if (!name.trim() || !Number.isFinite(value) || value < 0 || !date) {
      toast.error("Informe nome, valor e data.")
      return
    }
    setPending(true)
    try {
      if (direction === "in" && kind === "fixed") {
        await addRecurringIncome({ name, amount: value, due_day: parseISODate(date).getDate(), starts_at: date })
        toast.success("Entrada fixa salva. Entra no faturamento desta página todo mês.")
      } else if (direction === "in") {
        await addIncome({ name, amount: value, received_at: date })
        toast.success("Entrada lançada nesta página.")
      } else if (kind === "fixed") {
        await addRecurringExpense({ name, amount: value, due_day: parseISODate(date).getDate(), starts_at: date })
        toast.success("Custo fixo salvo. Entra nos gastos desta página todo mês.")
      } else {
        await addExpense({ name, amount: value, spent_at: date })
        toast.success("Saída lançada nesta página.")
      }
      setName("")
      setAmount("")
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Não foi possível salvar.")
    } finally {
      setPending(false)
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h2 className="salon-page-title">Financeiro</h2>
        <p className="salon-page-lead">
          Gestão financeira do estabelecimento. Os totais usam a mesma conta do início, da Inteligência e dos relatórios.
        </p>
      </div>
      <div className="flex items-start justify-between gap-3">
        <div className="grid flex-1 gap-4 sm:grid-cols-3">
          <Summary title="Faturamento do mês" value={<CurrencyValue amount={month.billing} />} />
          <Summary title="Gastos do mês" value={<CurrencyValue amount={month.outgoing} />} />
          <Summary title="Resultado do mês" value={<CurrencyValue amount={month.result} />} negative={month.result < 0} />
        </div>
      </div>
      <p className="text-xs text-muted-foreground">
        Faturamento: serviços recebidos, produtos que contam e outras entradas. Gastos: despesas variáveis {formatBRL(month.variableExpenses)}, fixas {formatBRL(month.fixedExpenses)}, salários, comissões e custo de produtos. Comissões pagas {formatBRL(month.commissionsPaid)}. Caixa estimado {formatBRL(month.cashBalance)}. Não é lucro líquido.
      </p>
      <div className="flex justify-end">
        <Button type="button" variant="ghost" size="sm" className="text-muted-foreground" onClick={() => setReportOpen(true)}>
          Relatório
        </Button>
      </div>
      <Dialog open={reportOpen} onOpenChange={setReportOpen}>
        <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-3xl">
          <DialogHeader>
            <DialogTitle>Relatório</DialogTitle>
          </DialogHeader>
          <FinanceReportsCard />
        </DialogContent>
      </Dialog>
      <PaymentMethods monthStart={range.start} monthEnd={range.end} />
      <CommissionList monthStart={range.start} monthEnd={range.end} />
      <form onSubmit={onSubmit} className="salon-surface space-y-4 p-5">
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-2">
            <Label htmlFor="finance-name">Nome</Label>
            <Input id="finance-name" value={name} onChange={(event) => setName(event.target.value)} placeholder="Aluguel, energia, venda avulsa..." />
          </div>
          <div className="space-y-2">
            <Label htmlFor="finance-amount">Valor</Label>
            <Input id="finance-amount" inputMode="decimal" value={amount} onChange={(event) => setAmount(event.target.value)} placeholder="0,00" />
          </div>
        </div>
        <div className="grid gap-3 sm:grid-cols-3">
          <div className="space-y-2">
            <Label htmlFor="finance-date">{kind === "fixed" ? "Começa em" : "Data"}</Label>
            <DateInput id="finance-date" value={date} onChange={setDate} />
          </div>
          <div className="space-y-2">
            <Label htmlFor="finance-direction">Movimento</Label>
            <select id="finance-direction" value={direction} onChange={(event) => setDirection(event.target.value as "in" | "out")} className="h-9 w-full rounded-md border border-input bg-transparent px-3 text-sm">
              <option value="in">Entrada</option>
              <option value="out">Saída</option>
            </select>
          </div>
          <div className="space-y-2">
            <Label htmlFor="finance-kind">Tipo</Label>
            <select id="finance-kind" value={kind} onChange={(event) => setKind(event.target.value as "once" | "fixed")} className="h-9 w-full rounded-md border border-input bg-transparent px-3 text-sm">
              <option value="once">Único</option>
              <option value="fixed">Custo fixo mensal</option>
            </select>
          </div>
        </div>
        <p className="text-xs text-muted-foreground">
          {kind === "fixed"
            ? "Repete todo mês no dia desta data, só nesta página."
            : direction === "in"
              ? "Entra uma vez no faturamento desta página."
              : "Sai uma vez nos gastos desta página."}
        </p>
        <Button type="submit" disabled={pending}>{pending ? "Salvando..." : "Lançar"}</Button>
      </form>
      <div className="grid gap-4 lg:grid-cols-2">
        <List
          title="Entradas"
          empty="Nenhuma entrada avulsa."
          rows={visibleIncomes.map((item) => ({ id: item.id, name: item.name, detail: formatShortDate(item.received_at), amount: item.amount }))}
          onDelete={async (id) => {
            try { await deleteIncome(id) } catch (error) { toast.error(error instanceof Error ? error.message : "Não foi possível remover.") }
          }}
        />
        <List
          title="Saídas"
          empty="Nenhuma saída avulsa."
          rows={visibleExpenses.map((item) => ({ id: item.id, name: item.name, detail: formatShortDate(item.spent_at), amount: item.amount }))}
          onDelete={async (id) => {
            try { await deleteExpense(id) } catch (error) { toast.error(error instanceof Error ? error.message : "Não foi possível remover.") }
          }}
        />
        <List
          title="Entradas fixas"
          empty="Nenhuma entrada que se repete."
          rows={visibleFixedIn.map((item) => ({ id: item.id, name: item.name, detail: `Todo dia ${item.due_day}`, amount: item.amount }))}
          onDelete={async (id) => {
            try { await deleteRecurringIncome(id) } catch (error) { toast.error(error instanceof Error ? error.message : "Não foi possível remover.") }
          }}
        />
        <List
          title="Custos fixos"
          empty="Nenhum custo fixo."
          rows={visibleFixedOut.map((item) => ({ id: item.id, name: item.name, detail: `Todo dia ${item.due_day}`, amount: item.amount }))}
          onDelete={async (id) => {
            try { await deleteRecurringExpense(id) } catch (error) { toast.error(error instanceof Error ? error.message : "Não foi possível remover.") }
          }}
        />
      </div>
    </div>
  )
}

function Summary({ title, value, negative }: { title: string; value: React.ReactNode; negative?: boolean }) {
  return (
    <article className="salon-surface p-5">
      <p className="text-sm text-muted-foreground">{title}</p>
      <p className={`mt-2 text-2xl font-semibold tracking-tight ${negative ? "text-destructive" : ""}`}>{value}</p>
    </article>
  )
}

function List({
  title,
  rows,
  onDelete,
}: {
  title: string
  empty?: string
  rows: { id: string; name: string; detail: string; amount: number }[]
  onDelete: (id: string) => Promise<void>
}) {
  const [pending, setPending] = useState<{ id: string; name: string } | null>(null)
  if (rows.length === 0) return null
  return (
    <section className="salon-surface p-5">
      <h3 className="text-sm font-semibold">{title}</h3>
      <div className="mt-3 space-y-2">
        {rows.map((row) => (
          <SwipeRow key={row.id} actionLabel="Remover" onAction={() => setPending({ id: row.id, name: row.name })}>
            <div className="flex items-center justify-between gap-3 rounded-xl bg-secondary/40 px-3 py-2">
              <div className="min-w-0">
                <p className="truncate text-sm font-medium">{row.name}</p>
                <p className="text-xs text-muted-foreground">{row.detail}</p>
              </div>
              <div className="flex items-center gap-2">
                <span className="text-sm font-semibold">{formatBRL(row.amount)}</span>
                <button type="button" className="text-muted-foreground hover:text-destructive" aria-label={`Remover ${row.name}`} onClick={() => setPending({ id: row.id, name: row.name })}>
                  <Trash2 className="size-4" />
                </button>
              </div>
            </div>
          </SwipeRow>
        ))}
      </div>
      <AlertDialog open={Boolean(pending)} onOpenChange={(open) => { if (!open) setPending(null) }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Excluir lançamento?</AlertDialogTitle>
            <AlertDialogDescription>
              {pending ? `O lançamento “${pending.name}” será removido. Esta ação não pode ser desfeita.` : "Este lançamento será removido."}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={() => {
                if (!pending) return
                const id = pending.id
                setPending(null)
                void onDelete(id)
              }}
            >
              Excluir
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </section>
  )
}

function PaymentMethods({ monthStart, monthEnd }: { monthStart: string; monthEnd: string }) {
  const { payments } = useSalon()
  const groups = new Map<string, number>()
  for (const payment of payments) {
    if (!payment.payment_method || !inRange(payment.paid_at, monthStart, monthEnd)) continue
    groups.set(payment.payment_method, (groups.get(payment.payment_method) || 0) + payment.amount)
  }
  if (groups.size === 0) return null
  return (
    <section className="salon-surface p-5">
      <h3 className="text-sm font-semibold">Formas de pagamento</h3>
      <div className="mt-3 space-y-2">
        {[...groups.entries()].map(([method, amount]) => (
          <div key={method} className="flex items-center justify-between rounded-lg bg-secondary/40 px-3 py-2 text-sm">
            <span>{method}</span>
            <span className="font-semibold">{formatBRL(amount)}</span>
          </div>
        ))}
      </div>
    </section>
  )
}

function CommissionList({ monthStart, monthEnd }: { monthStart: string; monthEnd: string }) {
  const { commissions, employees, reload } = useSalon()
  const [busy,setBusy] = useState(false)
  async function settle(ids: string[]) {
    if (busy || !confirm("Registrar o pagamento de " + ids.length + " comissão(ões)? Nenhuma transferência será realizada.")) return
    setBusy(true)
    try {
      const {data,error} = await createClient().rpc("settle_commissions", { p_ids: ids })
      if (error) return void toast.error("Não foi possível registrar o acerto.")
      toast.success(String(data) + " comissão(ões) atualizada(s).")
      await reload()
    } finally { setBusy(false) }
  }
  const rows = commissions.filter((item) => inRange(String(item.earned_at).slice(0, 10), monthStart, monthEnd))
  if (rows.length === 0) return null
  const pending = rows.filter(item=>!item.settled_on && !item.reversed_at)
  const total = rows.filter(item=>!item.reversed_at).reduce((sum,item)=>sum+item.amount,0)
  return (
    <section className="salon-surface p-5">
      {pending.length > 0 && <Button className="mb-3" variant="outline" disabled={busy} onClick={()=>settle(pending.map(item=>item.id))}>Acertar pendentes · {formatBRL(pending.reduce((n,c)=>n+c.amount,0))}</Button>}
      <div className="flex items-center justify-between gap-3">
        <h3 className="text-sm font-semibold">Comissões do mês</h3>
        <span className="text-sm font-semibold">{formatBRL(total)}</span>
      </div>
      <div className="mt-3 space-y-2">
        {rows.map((item) => (
          <div key={item.id} className="flex items-center justify-between gap-3 rounded-lg bg-secondary/40 px-3 py-2">
            <div className="min-w-0">
              <p className="truncate text-sm font-medium">{employees.find((employee) => employee.id === item.employee_id)?.name || "Profissional"}</p>
              <p className="text-xs">{item.reversed_at ? (item.settled_on ? "Estornada após acerto · revisar" : "Estornada") : item.settled_on ? "Paga em " + formatShortDate(item.settled_on) : <Button size="sm" variant="outline" disabled={busy} onClick={()=>settle([item.id])}>Registrar acerto</Button>}</p>
              <p className="text-xs text-muted-foreground">{item.service_name} · {formatShortDate(String(item.earned_at).slice(0, 10))}</p>
            </div>
            <span className="text-sm font-semibold">{formatBRL(item.amount)}</span>
          </div>
        ))}
      </div>
    </section>
  )
}

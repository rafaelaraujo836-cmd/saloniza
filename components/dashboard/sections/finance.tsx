"use client"

import { useMemo, useState } from "react"
import { Trash2 } from "lucide-react"
import { toast } from "sonner"
import { DateInput } from "@/components/salon/date-input"
import { FinanceReportsCard } from "@/components/dashboard/sections/reports"
import { useSalon } from "@/components/salon/salon-provider"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { dashboardProductTotals } from "@/lib/products"
import { mergeExpensesForRange } from "@/lib/recurring-expenses"
import { formatBRL, formatShortDate, inRange, parseISODate, proratedSalary, resolveRange, toISODate } from "@/lib/format"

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

  const month = useMemo(() => {
    const paymentTotal = payments.filter((item) => inRange(item.paid_at, range.start, range.end)).reduce((total, item) => total + item.amount, 0)
    const product = dashboardProductTotals(products, productSales, productStock, range.start, range.end)
    const expenseRows = mergeExpensesForRange(expenses, recurringExpenses, range.start, range.end)
    const incomeRows = mergeExpensesForRange(
      incomes.map((item) => ({ ...item, spent_at: item.received_at })),
      recurringIncomes,
      range.start,
      range.end,
    )
    const expenseTotal = expenseRows.reduce((total, item) => total + item.amount, 0)
    const incomeTotal = incomeRows.reduce((total, item) => total + item.amount, 0)
    const salary = proratedSalary(
      employees.reduce((total, employee) => total + (employee.pay_type === "commission" ? 0 : employee.salary), 0),
      range.days,
    )
    const commissionTotal = commissions
      .filter((item) => inRange(String(item.earned_at).slice(0, 10), range.start, range.end))
      .reduce((total, item) => total + item.amount, 0)
    const revenue = paymentTotal + product.revenue + incomeTotal
    const outgoing = expenseTotal + salary + product.cost + commissionTotal
    const profit = paymentTotal + incomeTotal - expenseTotal - salary - commissionTotal + product.profitEffect
    return { revenue, outgoing, profit }
  }, [commissions, employees, expenses, incomes, payments, productSales, productStock, products, range, recurringExpenses, recurringIncomes])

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
        <h2 className="text-lg font-semibold">Finanças</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Serviços, produtos, salários e comissões do início entram aqui. Entradas, saídas e custos fixos desta página entram só nestes números e não voltam para o início.
        </p>
      </div>
      <div className="flex items-start justify-between gap-3">
        <div className="grid flex-1 gap-4 sm:grid-cols-3">
          <Summary title="Faturamento do mês" value={formatBRL(month.revenue)} />
          <Summary title="Gastos do mês" value={formatBRL(month.outgoing)} />
          <Summary title="Lucro do mês" value={formatBRL(month.profit)} negative={month.profit < 0} />
        </div>
      </div>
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
      <form onSubmit={onSubmit} className="space-y-4 rounded-xl border border-border bg-card p-5">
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

function Summary({ title, value, negative }: { title: string; value: string; negative?: boolean }) {
  return (
    <article className="rounded-xl border border-border bg-card p-5">
      <p className="text-sm text-muted-foreground">{title}</p>
      <p className={`mt-2 text-2xl font-semibold ${negative ? "text-destructive" : ""}`}>{value}</p>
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
  if (rows.length === 0) return null
  return (
    <section className="rounded-xl border border-border bg-card p-5">
      <h3 className="text-sm font-semibold">{title}</h3>
      <div className="mt-3 space-y-2">
        {rows.map((row) => (
          <div key={row.id} className="flex items-center justify-between gap-3 rounded-lg bg-secondary/40 px-3 py-2">
            <div className="min-w-0">
              <p className="truncate text-sm font-medium">{row.name}</p>
              <p className="text-xs text-muted-foreground">{row.detail}</p>
            </div>
            <div className="flex items-center gap-2">
              <span className="text-sm font-semibold">{formatBRL(row.amount)}</span>
              <button type="button" className="text-muted-foreground hover:text-destructive" aria-label={`Remover ${row.name}`} onClick={() => void onDelete(row.id)}>
                <Trash2 className="size-4" />
              </button>
            </div>
          </div>
        ))}
      </div>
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
    <section className="rounded-xl border border-border bg-card p-5">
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
  const { commissions, employees } = useSalon()
  const rows = commissions.filter((item) => inRange(String(item.earned_at).slice(0, 10), monthStart, monthEnd))
  if (rows.length === 0) return null
  const total = rows.reduce((sum, item) => sum + item.amount, 0)
  return (
    <section className="rounded-xl border border-border bg-card p-5">
      <div className="flex items-center justify-between gap-3">
        <h3 className="text-sm font-semibold">Comissões do mês</h3>
        <span className="text-sm font-semibold">{formatBRL(total)}</span>
      </div>
      <div className="mt-3 space-y-2">
        {rows.map((item) => (
          <div key={item.id} className="flex items-center justify-between gap-3 rounded-lg bg-secondary/40 px-3 py-2">
            <div className="min-w-0">
              <p className="truncate text-sm font-medium">{employees.find((employee) => employee.id === item.employee_id)?.name || "Profissional"}</p>
              <p className="text-xs text-muted-foreground">{item.service_name} · {formatShortDate(String(item.earned_at).slice(0, 10))}</p>
            </div>
            <span className="text-sm font-semibold">{formatBRL(item.amount)}</span>
          </div>
        ))}
      </div>
    </section>
  )
}

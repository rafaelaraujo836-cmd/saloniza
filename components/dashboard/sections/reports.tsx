"use client"

import { useMemo, useState } from "react"
import { Download, FileSpreadsheet } from "lucide-react"
import { toast } from "sonner"
import { DateInput } from "@/components/salon/date-input"
import { PlanLocked } from "@/components/salon/plan-locked"
import { useSalon } from "@/components/salon/salon-provider"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { csvFile, csvMoney, downloadCsv } from "@/lib/csv"
import { formatShortDate, inRange, proratedSalary, resolveRange, textIncludes, toISODate, type PeriodKind } from "@/lib/format"
import { planLabel } from "@/lib/plan-access"
import { saleTotal, dashboardProductTotals } from "@/lib/products"
import { mergeExpensesForRange } from "@/lib/recurring-expenses"

const periods: { id: PeriodKind; label: string }[] = [
  { id: "day", label: "Hoje" },
  { id: "week", label: "Semana" },
  { id: "month", label: "Mês" },
  { id: "custom", label: "Personalizado" },
]

const paymentStatus = { pending: "Pendente", paid: "Pago", unpaid: "Não pago" }

export function FinanceReportsCard() {
  const {
    salon,
    access,
    search,
    appointments,
    clients,
    services,
    employees,
    payments,
    expenses,
    recurringExpenses,
    incomes,
    recurringIncomes,
    commissions,
    products,
    productSales,
    productStock,
  } = useSalon()
  const [open, setOpen] = useState(false)
  const [kind, setKind] = useState<PeriodKind>("month")
  const [from, setFrom] = useState(() => toISODate(new Date()))
  const [to, setTo] = useState(() => toISODate(new Date()))
  const range = useMemo(() => resolveRange(kind, from, to), [kind, from, to])

  const clientName = (id: string) => clients.find((item) => item.id === id)?.name || "Cliente"
  const employeeName = (id: string | null) => employees.find((item) => item.id === id)?.name || "A definir"

  function save(name: string, headers: string[], rows: Array<Array<string | number>>, dated = true) {
    if (rows.length === 0) {
      toast.error("Nada para exportar nesse relatório.")
      return
    }
    downloadCsv(dated ? csvFile(name, range.start, range.end) : csvFile(name), headers, rows)
    toast.success("Planilha baixada. Ela abre no Excel.")
  }

  function exportSummary() {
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
    save("resumo-financeiro", ["Item", "Valor (R$)"], [
      ["Faturamento", csvMoney(revenue)],
      ["Gastos", csvMoney(outgoing)],
      ["Lucro", csvMoney(profit)],
      ["Pagamentos de serviços", csvMoney(paymentTotal)],
      ["Vendas de produtos", csvMoney(product.revenue)],
      ["Entradas lançadas", csvMoney(incomeTotal)],
      ["Saídas lançadas", csvMoney(expenseTotal)],
      ["Salários do período", csvMoney(salary)],
      ["Comissões", csvMoney(commissionTotal)],
      ["Custo de estoque", csvMoney(product.cost)],
    ])
  }

  function exportAppointments() {
    const rows = appointments
      .filter((item) => inRange(String(item.scheduled_at).slice(0, 10), range.start, range.end))
      .sort((a, b) => `${a.scheduled_at}${a.starts_at}`.localeCompare(`${b.scheduled_at}${b.starts_at}`))
      .map((item) => {
        const client = clients.find((entry) => entry.id === item.client_id)
        const service = services.find((entry) => entry.id === item.service_id)
        return [
          formatShortDate(String(item.scheduled_at).slice(0, 10)),
          String(item.starts_at).slice(0, 5),
          client?.name || "Cliente",
          client?.phone || "",
          item.service_name,
          employeeName(item.employee_id),
          csvMoney(service?.price || 0),
          paymentStatus[item.payment_status],
        ]
      })
    save("agendamentos", ["Data", "Horário", "Cliente", "WhatsApp", "Serviço", "Profissional", "Valor (R$)", "Pagamento"], rows)
  }

  function exportPayments() {
    const rows = payments
      .filter((item) => inRange(item.paid_at, range.start, range.end))
      .sort((a, b) => b.paid_at.localeCompare(a.paid_at))
      .map((item) => [
        formatShortDate(item.paid_at),
        clientName(item.client_id),
        item.service_name,
        csvMoney(item.amount),
      ])
    save("pagamentos", ["Data", "Cliente", "Serviço", "Valor (R$)"], rows)
  }

  function exportLedger() {
    const outs = mergeExpensesForRange(expenses, recurringExpenses, range.start, range.end).map((item) => [
      formatShortDate(item.spent_at),
      "Saída",
      item.kind === "monthly" ? "Fixa" : "Avulsa",
      item.name,
      csvMoney(item.amount),
    ])
    const ins = mergeExpensesForRange(
      incomes.map((item) => ({ ...item, spent_at: item.received_at })),
      recurringIncomes,
      range.start,
      range.end,
    ).map((item) => [
      formatShortDate(item.spent_at),
      "Entrada",
      item.kind === "monthly" ? "Fixa" : "Avulsa",
      item.name,
      csvMoney(item.amount),
    ])
    save("lancamentos", ["Data", "Tipo", "Repetição", "Descrição", "Valor (R$)"], [...ins, ...outs])
  }

  function exportCommissions() {
    const rows = commissions
      .filter((item) => inRange(String(item.earned_at).slice(0, 10), range.start, range.end))
      .map((item) => [
        formatShortDate(String(item.earned_at).slice(0, 10)),
        employeeName(item.employee_id),
        item.service_name,
        csvMoney(item.base_amount),
        String(item.percent).replace(".", ","),
        csvMoney(item.amount),
      ])
    save("comissoes", ["Data", "Profissional", "Serviço", "Base (R$)", "Porcentagem", "Comissão (R$)"], rows)
  }

  function exportClients() {
    const rows = [...clients]
      .sort((a, b) => a.name.localeCompare(b.name, "pt-BR"))
      .map((item) => [item.name, item.phone || "", item.tag || ""])
    save("clientes", ["Cliente", "WhatsApp", "Etiqueta"], rows, false)
  }

  function exportProducts() {
    const rows = productSales
      .filter((item) => inRange(item.sold_at, range.start, range.end))
      .map((item) => [
        formatShortDate(item.sold_at),
        products.find((product) => product.id === item.product_id)?.name || "Produto",
        String(item.quantity),
        csvMoney(item.unit_price),
        csvMoney(saleTotal(item)),
      ])
    save("vendas-de-produtos", ["Data", "Produto", "Quantidade", "Preço (R$)", "Total (R$)"], rows)
  }

  const cards = [
    { title: "Resumo financeiro", detail: "Faturamento, gastos e lucro do período, na mesma conta da página Finanças.", run: exportSummary },
    { title: "Agendamentos", detail: "Data, horário, cliente, serviço, profissional e situação do pagamento.", run: exportAppointments },
    { title: "Pagamentos", detail: "Serviços que já foram pagos no período.", run: exportPayments },
    { title: "Lançamentos", detail: "Entradas e saídas avulsas e fixas que caem no período.", run: exportLedger },
    { title: "Comissões", detail: "Quanto cada profissional recebeu de comissão no período.", run: exportCommissions },
    { title: "Clientes", detail: "A lista completa, sem filtro de data.", run: exportClients },
    ...(access.products ? [{ title: "Vendas de produtos", detail: "Produtos vendidos no período.", run: exportProducts }] : []),
  ]

  if (search.trim() && !textIncludes(search, "relatorio", "relatório", "exportar", "planilha", "baixar")) return null

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="flex w-full items-center gap-3 rounded-xl border border-border bg-card p-4 text-left hover:border-accent/50 sm:w-auto sm:min-w-64"
      >
        <FileSpreadsheet className="size-5 shrink-0 text-accent" />
        <span>
          <span className="block text-sm font-semibold">Relatórios</span>
          <span className="mt-1 block text-sm text-muted-foreground">Escolha o período e baixe a planilha.</span>
        </span>
      </button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>Relatórios</DialogTitle>
          </DialogHeader>
          {!access.reports ? (
            <PlanLocked
              title="Exportação de relatórios bloqueada"
              detail={`O plano ${planLabel(salon.subscription_plan)} não inclui a exportação. Esse recurso entra no plano Business.`}
            />
          ) : (
          <div className="space-y-4">
      <p className="text-sm text-muted-foreground">Escolha o período e baixe a planilha. O arquivo abre no Excel.</p>
      <div className="flex flex-wrap gap-2">
        {periods.map((item) => (
          <Button key={item.id} type="button" variant={kind === item.id ? "default" : "outline"} onClick={() => setKind(item.id)}>
            {item.label}
          </Button>
        ))}
      </div>
      {kind === "custom" ? (
        <div className="grid gap-3 sm:grid-cols-2">
          <DateInput value={from} onChange={setFrom} />
          <DateInput value={to} onChange={setTo} />
        </div>
      ) : (
        <p className="text-sm text-muted-foreground">{formatShortDate(range.start)} até {formatShortDate(range.end)}</p>
      )}
      {cards.length === 0 ? <p className="text-sm text-muted-foreground">Nenhum relatório encontrado.</p> : null}
      <div className="grid gap-3">
        {cards.map((card) => (
          <article key={card.title} className="flex flex-col gap-3 rounded-xl border border-border bg-card p-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h3 className="text-sm font-semibold">{card.title}</h3>
              <p className="mt-1 text-sm text-muted-foreground">{card.detail}</p>
            </div>
            <Button type="button" variant="outline" onClick={card.run}>
              <Download className="size-4" />
              Baixar
            </Button>
          </article>
        ))}
      </div>
          </div>
          )}
        </DialogContent>
      </Dialog>
    </>
  )
}

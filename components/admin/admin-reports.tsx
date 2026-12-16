"use client"

import { useMemo, useState } from "react"
import { Download, FileSpreadsheet } from "lucide-react"
import { toast } from "sonner"
import { DateInput } from "@/components/salon/date-input"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { adminCall } from "@/lib/admin"
import { csvFile, csvMoney, downloadCsv } from "@/lib/csv"
import { formatShortDate, resolveRange, textIncludes, toISODate, type PeriodKind } from "@/lib/format"
import { planLabel } from "@/lib/plan-access"
import { asTrafficId, trafficLabel } from "@/lib/traffic"

const periods: { id: PeriodKind; label: string }[] = [
  { id: "day", label: "Hoje" },
  { id: "week", label: "Semana" },
  { id: "month", label: "Mês" },
  { id: "custom", label: "Personalizado" },
]

type FinancePayload = {
  incomes?: Array<{ name: string; amount: number; received_at: string; tag?: string; traffic?: string }>
  expenses?: Array<{ name: string; amount: number; spent_at: string; tag?: string; traffic?: string }>
}

type Lead = {
  kind: "business" | "influencer"
  name: string
  company: string
  niche: string
  phone: string
  call_on: string | null
  call_time: string | null
  instagram: string
  followers: number | null
  traffic: string
}

type Company = {
  name: string
  email: string
  whatsapp: string | null
  subscription_plan: string
  account_active: boolean
  subscription_active: boolean
  trial_ends_at: string | null
}

export function AdminFinanceReportsCard({ token, onExpired, query }: { token: string; onExpired: () => void; query: string }) {
  const [open, setOpen] = useState(false)
  const [kind, setKind] = useState<PeriodKind>("month")
  const [from, setFrom] = useState(() => toISODate(new Date()))
  const [to, setTo] = useState(() => toISODate(new Date()))
  const [pending, setPending] = useState("")
  const range = useMemo(() => resolveRange(kind, from, to), [kind, from, to])

  function fail(error: unknown) {
    const message = error instanceof Error ? error.message : ""
    if (message.toLowerCase().includes("sessão")) onExpired()
    else toast.error(message || "Não foi possível exportar.")
  }

  function save(name: string, headers: string[], rows: Array<Array<string | number>>, dated = true) {
    if (rows.length === 0) {
      toast.error("Nada para exportar nesse relatório.")
      return
    }
    downloadCsv(dated ? csvFile(name, range.start, range.end) : csvFile(name), headers, rows)
    toast.success("Planilha baixada. Ela abre no Excel.")
  }

  async function run(id: string, task: () => Promise<void>) {
    setPending(id)
    try {
      await task()
    } catch (error) {
      fail(error)
    } finally {
      setPending("")
    }
  }

  async function exportPayments() {
    const result = await adminCall<{ payments?: Array<{ salon_name: string; plan_name: string; amount: number; paid_at: string }> }>("admin_dashboard", {
      p_token: token,
      p_start: range.start,
      p_end: range.end,
    })
    const rows = (result?.payments || [])
      .map((item) => [formatShortDate(String(item.paid_at).slice(0, 10)), item.salon_name, item.plan_name, csvMoney(Number(item.amount) || 0)])
    save("pagamentos-de-assinatura", ["Data", "Salão", "Plano", "Valor (R$)"], rows)
  }

  async function exportFinance() {
    const finance = await adminCall<FinancePayload>("admin_platform_finance", {
      p_token: token,
      p_start: range.start,
      p_end: range.end,
    })
    const rows = [
      ...(finance?.incomes || []).map((item) => [
        formatShortDate(String(item.received_at).slice(0, 10)),
        "Entrada",
        item.name,
        item.tag || "",
        item.traffic && item.traffic !== "none" ? trafficLabel(asTrafficId(item.traffic)) : "",
        csvMoney(Number(item.amount) || 0),
      ]),
      ...(finance?.expenses || []).map((item) => [
        formatShortDate(String(item.spent_at).slice(0, 10)),
        "Saída",
        item.name,
        item.tag || "",
        item.traffic && item.traffic !== "none" ? trafficLabel(asTrafficId(item.traffic)) : "",
        csvMoney(Number(item.amount) || 0),
      ]),
    ]
    save("financas", ["Data", "Tipo", "Descrição", "Etiqueta", "Rede", "Valor (R$)"], rows)
  }

  async function exportTraffic() {
    const finance = await adminCall<FinancePayload>("admin_platform_finance", {
      p_token: token,
      p_start: range.start,
      p_end: range.end,
    })
    const rows = (finance?.expenses || [])
      .filter((item) => item.traffic && item.traffic !== "none")
      .map((item) => [
        formatShortDate(String(item.spent_at).slice(0, 10)),
        trafficLabel(asTrafficId(item.traffic)),
        item.name,
        csvMoney(Number(item.amount) || 0),
      ])
    save("trafego", ["Data", "Rede", "Descrição", "Valor (R$)"], rows)
  }

  async function exportLeads() {
    const rows = await adminCall<Lead[]>("admin_platform_leads", { p_token: token })
    const list = (Array.isArray(rows) ? rows : []).map((item) => [
      item.kind === "business" ? "Empresário" : "Influenciador",
      item.name,
      item.company || "",
      item.niche || "",
      item.phone || "",
      item.instagram || "",
      item.followers == null ? "" : String(item.followers),
      trafficLabel(asTrafficId(item.traffic)),
      item.call_on ? formatShortDate(String(item.call_on).slice(0, 10)) : "",
      item.call_time || "",
    ])
    save("leads", ["Tipo", "Nome", "Empresa", "Nicho", "WhatsApp", "Instagram", "Seguidores", "Rede", "Ligação", "Horário"], list, false)
  }

  async function exportCompanies() {
    const result = await adminCall<{ companies?: Company[] }>("admin_companies", { p_token: token })
    const rows = (result?.companies || []).map((item) => [
      item.name,
      planLabel(item.subscription_plan),
      item.account_active ? "Ativa" : "Desativada",
      item.subscription_active ? "Ativa" : "Inativa",
      item.trial_ends_at ? formatShortDate(String(item.trial_ends_at).slice(0, 10)) : "",
      item.email || "",
      item.whatsapp || "",
    ])
    save("empresas", ["Salão", "Plano", "Conta", "Assinatura", "Teste até", "E-mail", "WhatsApp"], rows, false)
  }

  const cards = [
    { id: "payments", title: "Pagamentos de assinatura", detail: "O que os salões pagaram no período.", run: exportPayments },
    { id: "finance", title: "Finanças", detail: "Entradas e saídas lançadas no período.", run: exportFinance },
    { id: "traffic", title: "Tráfego", detail: "Gastos de anúncio do período, separados por rede.", run: exportTraffic },
    { id: "leads", title: "Leads", detail: "A lista completa de empresários e influenciadores.", run: exportLeads },
    { id: "companies", title: "Empresas", detail: "Salões cadastrados, plano e situação da conta.", run: exportCompanies },
  ]

  if (query.trim() && !textIncludes(query, "relatorio", "relatório", "exportar", "planilha", "baixar")) return null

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
          <article key={card.id} className="flex flex-col gap-3 rounded-xl border border-border bg-card p-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="text-sm font-semibold">{card.title}</h2>
              <p className="mt-1 text-sm text-muted-foreground">{card.detail}</p>
            </div>
            <Button type="button" variant="outline" disabled={pending === card.id} onClick={() => void run(card.id, card.run)}>
              <Download className="size-4" />
              {pending === card.id ? "Baixando..." : "Baixar"}
            </Button>
          </article>
        ))}
      </div>
          </div>
        </DialogContent>
      </Dialog>
    </>
  )
}

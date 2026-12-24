"use client"

import { CurrencyValue } from "@/components/currency-value"

import { useEffect, useMemo, useRef, useState } from "react"
import { useRouter } from "next/navigation"
import { eachDayOfInterval, format } from "date-fns"
import { ptBR } from "date-fns/locale"
import { Area, AreaChart, CartesianGrid, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts"
import { ArrowDownRight, ArrowUpRight, Camera, Pencil, Plus, Wallet } from "lucide-react"
import { toast } from "sonner"
import { MetricCard } from "@/components/dashboard/metric-card"
import { PortalShortcuts } from "@/components/dashboard/sections/portal-modules"
import { DonutChart } from "@/components/dashboard/donut-chart"
import { ClientPaymentDialog } from "@/components/salon/client-payment-dialog"
import { MediaImage } from "@/components/salon/media-image"
import { PhotoCropDialog } from "@/components/salon/person-photo"
import { DateInput } from "@/components/salon/date-input"
import { useSalon } from "@/components/salon/salon-provider"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Label } from "@/components/ui/label"
import { sectionHref } from "@/lib/sections"
import {
  formatBRL,
  formatShortDate,
  inRange,
  parseISODate,
  initials,
  percentDelta,
  resolveRange,
  toISODate,
  type PeriodKind,
} from "@/lib/format"
import { isPastStart, windowAround } from "@/lib/booking"
import { attendedEmployeeId } from "@/lib/service-staff"
import { financePeriod } from "@/lib/finance-period"
import { saleTotal } from "@/lib/products"
import { cn } from "@/lib/utils"

const periods: { id: PeriodKind; label: string }[] = [
  { id: "day", label: "Diário" },
  { id: "week", label: "Semanal" },
  { id: "month", label: "Mensal" },
  { id: "custom", label: "Personalizado" },
]

function SalonBanner() {
  const { salon, saveSalon } = useSalon()
  const profileInput = useRef<HTMLInputElement>(null)
  const coverInput = useRef<HTMLInputElement>(null)
  const menuRef = useRef<HTMLDivElement>(null)
  const sourceRef = useRef<string | null>(null)
  const [menuOpen, setMenuOpen] = useState(false)
  const [crop, setCrop] = useState<{ url: string; kind: "profile" | "cover" } | null>(null)
  const [pending, setPending] = useState(false)

  function clearCrop() {
    if (sourceRef.current) URL.revokeObjectURL(sourceRef.current)
    sourceRef.current = null
    setCrop(null)
  }

  useEffect(() => {
    return () => {
      if (sourceRef.current) URL.revokeObjectURL(sourceRef.current)
    }
  }, [])

  useEffect(() => {
    if (!menuOpen) return
    function onPointerDown(event: MouseEvent) {
      if (!menuRef.current?.contains(event.target as Node)) setMenuOpen(false)
    }
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") setMenuOpen(false)
    }
    document.addEventListener("mousedown", onPointerDown)
    document.addEventListener("keydown", onKey)
    return () => {
      document.removeEventListener("mousedown", onPointerDown)
      document.removeEventListener("keydown", onKey)
    }
  }, [menuOpen])

  function chooseFile(kind: "profile" | "cover", file: File | null) {
    if (!file) return
    if (sourceRef.current) URL.revokeObjectURL(sourceRef.current)
    const url = URL.createObjectURL(file)
    sourceRef.current = url
    setCrop({ url, kind })
  }

  async function saveCrop(file: File) {
    if (!crop) return
    const kind = crop.kind
    setPending(true)
    try {
      await saveSalon(
        {
          name: salon.name,
          document_type: salon.document_type,
          document: salon.document || "",
          whatsapp: salon.whatsapp || "",
        },
        kind === "profile" ? file : null,
        false,
        kind === "cover" ? file : null,
        false,
      )
      toast.success(kind === "profile" ? "Foto de perfil atualizada." : "Foto de capa atualizada.")
      clearCrop()
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Não foi possível salvar a foto.")
    } finally {
      setPending(false)
    }
  }

  return (
    <section className="salon-surface overflow-hidden">
      <div className="relative h-36 bg-secondary sm:h-52">
        {salon.cover_url ? <img src={salon.cover_url} alt="" className="h-full w-full object-cover" /> : null}
        <button
          type="button"
          aria-label="Alterar foto de capa"
          title="Alterar foto de capa"
          disabled={pending}
          className="absolute right-3 top-3 flex size-8 items-center justify-center rounded-full border border-border bg-background/90 text-foreground shadow-sm hover:bg-background disabled:opacity-60"
          onClick={() => coverInput.current?.click()}
        >
          <Pencil className="size-3.5" />
        </button>
        <div ref={menuRef} className="absolute bottom-0 left-6 z-10 translate-y-1/2">
          <button
            type="button"
            aria-label="Foto de perfil"
            aria-expanded={menuOpen}
            disabled={pending}
            className="flex h-24 w-24 items-center justify-center overflow-hidden rounded-full border-4 border-card bg-secondary text-lg font-semibold text-muted-foreground"
            onClick={() => setMenuOpen((open) => !open)}
          >
            {salon.logo_url ? <img src={salon.logo_url} alt="" className="h-full w-full object-cover" /> : initials(salon.name)}
          </button>
          {menuOpen ? (
            <div className="absolute left-0 top-full z-20 mt-2 w-56 rounded-lg border border-border bg-popover p-1 shadow-lg">
              <button
                type="button"
                className="flex w-full items-center gap-2 rounded-md px-3 py-2 text-left text-sm text-foreground hover:bg-secondary"
                onClick={() => {
                  setMenuOpen(false)
                  profileInput.current?.click()
                }}
              >
                <Camera className="size-4" />
                Alterar foto de perfil
              </button>
            </div>
          ) : null}
        </div>
      </div>
      <div className="px-6 pb-5 pt-16">
        <h2 className="text-lg font-semibold text-foreground">{salon.name}</h2>
      </div>
      <input
        ref={profileInput}
        type="file"
        accept="image/jpeg,image/png,image/webp,image/gif"
        className="sr-only"
        onChange={(event) => {
          chooseFile("profile", event.target.files?.[0] ?? null)
          event.target.value = ""
        }}
      />
      <input
        ref={coverInput}
        type="file"
        accept="image/jpeg,image/png,image/webp,image/gif"
        className="sr-only"
        onChange={(event) => {
          chooseFile("cover", event.target.files?.[0] ?? null)
          event.target.value = ""
        }}
      />
      <PhotoCropDialog
        source={crop?.url ?? null}
        format={crop?.kind === "cover" ? "cover" : "square"}
        title={crop?.kind === "cover" ? "Ajustar foto de capa" : "Ajustar foto de perfil"}
        onClose={clearCrop}
        onApply={(file) => { void saveCrop(file) }}
      />
    </section>
  )
}

function ChartDayDot({
  cx,
  cy,
  payload,
  fill,
  onPick,
}: {
  cx?: number
  cy?: number
  payload?: { iso?: string }
  fill?: string
  onPick?: (iso: string) => void
}) {
  if (cx == null || cy == null) return null
  return (
    <circle
      cx={cx}
      cy={cy}
      r={4}
      fill={fill}
      style={{ cursor: "pointer" }}
      onClick={(event) => {
        event.stopPropagation()
        if (payload?.iso && onPick) onPick(payload.iso)
      }}
    />
  )
}

export function OverviewSection() {
  const router = useRouter()
  const {
    payments,
    expenses,
    recurringExpenses,
    incomes,
    recurringIncomes,
    employees,
    clients,
    services,
    appointments,
    commissions,
    products,
    productSales,
    productStock,
    search,
    settleAppointmentPayment,
    salon,
  } = useSalon()
  const [period, setPeriod] = useState<PeriodKind>("month")
  const [from, setFrom] = useState(() => toISODate(new Date(new Date().getFullYear(), new Date().getMonth(), 1)))
  const [to, setTo] = useState(() => toISODate(new Date()))
  const [paymentOpen, setPaymentOpen] = useState(false)
  const [now, setNow] = useState(() => new Date())
  const [settlingId, setSettlingId] = useState<string | null>(null)
  const [chartDay, setChartDay] = useState<string | null>(null)
  const [paymentDay, setPaymentDay] = useState<string | null>(null)
  const [chartMotion, setChartMotion] = useState(false)

  function focusChartDay(iso: string) {
    setChartDay(iso || null)
  }

  function openPaymentDay(iso: string) {
    setPaymentDay(iso || null)
  }

  function showChartPayments(iso: string) {
    setChartDay(iso || null)
    setPaymentDay(iso || null)
  }

  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 30_000)
    return () => window.clearInterval(timer)
  }, [])

  useEffect(() => {
    setChartMotion(!window.matchMedia("(prefers-reduced-motion: reduce)").matches)
  }, [])

  const range = useMemo(() => resolveRange(period, from, to), [period, from, to])
  const query = search.trim().toLowerCase()

  const clientName = (clientId: string) => clients.find((client) => client.id === clientId)

  const books = {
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
  }
  const current = financePeriod({ ...books, start: range.start, end: range.end, days: range.days })
  const previous = financePeriod({ ...books, start: range.prevStart, end: range.prevEnd, days: range.prevDays })
  const currentPayments = payments.filter((payment) => inRange(payment.paid_at, range.start, range.end))
  const revenue = current.billing
  const previousRevenue = previous.billing
  const outgoing = current.outgoing
  const previousOutgoing = previous.outgoing
  const profit = current.result
  const previousProfit = previous.result

  const revenueDelta = percentDelta(revenue, previousRevenue)
  const outgoingDelta = percentDelta(outgoing, previousOutgoing)
  const profitDelta = percentDelta(profit, previousProfit)
  const outgoingType =
    outgoingDelta.type === "positive" ? "negative" : outgoingDelta.type === "negative" ? "positive" : "neutral"

  const visibleSales = productSales.filter((sale) => {
    if (!inRange(sale.sold_at, range.start, range.end)) return false
    const product = products.find((item) => item.id === sale.product_id)
    if (!product?.count_revenue) return false
    if (!query) return true
    return product.name.toLowerCase().includes(query)
  })

  const dueAppointments = appointments
    .filter((appointment) => {
      if (appointment.payment_status === "paid") return false
      if (!inRange(appointment.scheduled_at, range.start, range.end)) return false
      if (!isPastStart(appointment.scheduled_at, appointment.starts_at, now)) return false
      if (!query) return true
      const client = clientName(appointment.client_id)
      return (
        appointment.service_name.toLowerCase().includes(query) ||
        (client?.name || "").toLowerCase().includes(query) ||
        (client?.phone || "").toLowerCase().includes(query)
      )
    })
    .sort((a, b) => b.scheduled_at.localeCompare(a.scheduled_at) || b.starts_at.localeCompare(a.starts_at))

  async function onSettle(id: string, paid: boolean) {
    setSettlingId(id)
    try {
      const result = await settleAppointmentPayment(id, paid)
      if (!paid) toast.success("Marcado como não pago.")
      else if (result.employeeName && result.commissionAmount != null) {
        toast.success(`Pagamento confirmado. Comissão de ${formatBRL(result.commissionAmount)} foi para ${result.employeeName}.`)
      } else if (result.employeeName) {
        toast.success(`Pagamento confirmado. Atendida por ${result.employeeName}.`)
      } else toast.success("Pagamento confirmado. O cliente está em Clientes.")
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Não foi possível confirmar.")
    } finally {
      setSettlingId(null)
    }
  }

  const visiblePayments = currentPayments.filter((payment) => {
    if (!query) return true
    const client = clientName(payment.client_id)
    return (
      payment.service_name.toLowerCase().includes(query) ||
      (client?.name || "").toLowerCase().includes(query)
    )
  })

  const chartData = useMemo(() => {
    const start = new Date(`${range.start}T12:00:00`)
    const end = new Date(`${range.end}T12:00:00`)
    return eachDayOfInterval({ start, end }).map((day) => {
      const iso = toISODate(day)
      const dayBooks = financePeriod({ ...books, start: iso, end: iso, days: 1 })
      return {
        label: format(day, range.days > 14 ? "dd/MM" : "EEE", { locale: ptBR }),
        iso,
        faturamento: dayBooks.billing,
        gastos: dayBooks.outgoing,
      }
    })
  }, [books, range.days, range.end, range.start])
  const chartWindow = useMemo(() => windowAround(chartData, chartDay), [chartData, chartDay])
  const visibleChart = chartWindow.rows

  function openFinance() {
    router.push(sectionHref("finance"))
  }

  const ledger = [
    ...dueAppointments.map((appointment) => ({
      key: `due-${appointment.id}`,
      day: appointment.scheduled_at.slice(0, 10),
      sort: `${appointment.scheduled_at}T${appointment.starts_at}`,
      kind: "due" as const,
      appointment,
    })),
    ...visiblePayments.map((payment) => ({
      key: `pay-${payment.id}`,
      day: payment.paid_at.slice(0, 10),
      sort: `${payment.paid_at}T${payment.created_at}`,
      kind: "payment" as const,
      payment,
    })),
    ...visibleSales.map((sale) => ({
      key: `sale-${sale.id}`,
      day: sale.sold_at.slice(0, 10),
      sort: `${sale.sold_at}T${sale.created_at}`,
      kind: "sale" as const,
      sale,
    })),
  ].sort((a, b) => b.sort.localeCompare(a.sort))

  function ledgerEntries(items: typeof ledger) {
    if (items.length === 0) return null
    return items.map((item) => {
      if (item.kind === "due") {
        const appointment = item.appointment
        const client = clientName(appointment.client_id)
        const service = services.find((entry) => entry.id === appointment.service_id)
        const professional = employees.find((entry) => entry.id === attendedEmployeeId(appointment, service))
        const price = service?.price
        const waiting = appointment.payment_status !== "unpaid"
        return (
          <div key={item.key} className="flex items-center justify-between gap-3 rounded-lg p-3 hover:bg-secondary/50">
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <p className="text-sm font-medium text-foreground truncate">{client?.name || "Cliente"}</p>
                <span className="shrink-0 rounded-md bg-secondary px-1.5 py-0.5 text-[0.65rem] font-medium text-muted-foreground">
                  {waiting ? "Pendente" : "Não pago"}
                </span>
              </div>
              <p className="text-xs text-muted-foreground truncate">
                {appointment.service_name}
                {professional ? ` · ${professional.name}` : ""}
                {` · ${formatShortDate(appointment.scheduled_at)} · ${appointment.starts_at}`}
                {client?.phone ? ` · ${client.phone}` : ""}
              </p>
              {waiting ? (
                <div className="mt-2 flex gap-2">
                  <Button size="sm" disabled={settlingId === appointment.id} onClick={() => onSettle(appointment.id, true)}>
                    Já pagou
                  </Button>
                  <Button size="sm" variant="outline" disabled={settlingId === appointment.id} onClick={() => onSettle(appointment.id, false)}>
                    Não pagou
                  </Button>
                </div>
              ) : null}
            </div>
            <p className="text-sm font-semibold text-foreground shrink-0">{price == null ? "—" : formatBRL(price)}</p>
          </div>
        )
      }
      if (item.kind === "payment") {
        const payment = item.payment
        const client = clientName(payment.client_id)
        const linked = appointments.find((entry) => entry.id === payment.appointment_id)
        const service = services.find((entry) => entry.id === (linked?.service_id || payment.service_id))
        const professional = employees.find((entry) => entry.id === attendedEmployeeId(linked, service))
        return (
          <div key={item.key} className="flex items-center justify-between gap-3 rounded-lg p-3 hover:bg-secondary/50">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-10 h-10 rounded-lg overflow-hidden bg-secondary flex items-center justify-center text-sm font-semibold text-muted-foreground shrink-0">
                {client?.photo_url ? (
                  <MediaImage src={client.photo_url} className="w-full h-full object-cover" />
                ) : (
                  initials(client?.name || payment.service_name)
                )}
              </div>
              <div className="min-w-0">
                <p className="text-sm font-medium text-foreground truncate">{client?.name || "Cliente removida"}</p>
                <p className="text-xs text-muted-foreground truncate">
                  {payment.service_name}
                  {professional ? ` · ${professional.name}` : ""}
                </p>
              </div>
            </div>
            <div className="text-right shrink-0">
              <p className="text-sm font-semibold text-foreground">{formatBRL(payment.amount)}</p>
              <p className="text-xs text-muted-foreground">{formatShortDate(payment.paid_at)}</p>
            </div>
          </div>
        )
      }
      const sale = item.sale
      const product = products.find((entry) => entry.id === sale.product_id)
      return (
        <div key={item.key} className="flex items-center justify-between gap-3 rounded-lg p-3 hover:bg-secondary/50">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-lg overflow-hidden bg-secondary flex items-center justify-center text-sm font-semibold text-muted-foreground shrink-0">
              {product?.photo_url ? (
                <img src={product.photo_url} alt="" className="w-full h-full object-cover" />
              ) : (
                initials(product?.name || "Produto")
              )}
            </div>
            <div className="min-w-0">
              <p className="text-sm font-medium text-foreground truncate">{product?.name || "Produto removido"}</p>
              <p className="text-xs text-muted-foreground truncate">{sale.quantity} un. vendida{sale.quantity === 1 ? "" : "s"}</p>
            </div>
          </div>
          <div className="text-right shrink-0">
            <p className="text-sm font-semibold text-foreground">{formatBRL(saleTotal(sale))}</p>
            <p className="text-xs text-muted-foreground">{formatShortDate(sale.sold_at)}</p>
          </div>
        </div>
      )
    })
  }

  const dayLedger = paymentDay ? ledger.filter((item) => item.day === paymentDay) : []

  return (
    <div className="space-y-6">
      <SalonBanner />
      {(services.length === 0 || employees.length === 0 || !salon.booking_slug) ? (
        <section className="salon-surface p-4 sm:p-5">
          <h2 className="text-base font-semibold">Primeiros passos</h2>
          <p className="mt-1 text-sm text-muted-foreground">Cadastre o essencial e compartilhe o link. Você pode fazer isso agora ou depois.</p>
          <div className="mt-3 flex flex-wrap gap-2">
            {services.length === 0 ? <Button type="button" variant="outline" size="sm" onClick={() => router.push(sectionHref("services"))}>Cadastrar serviços</Button> : null}
            {employees.length === 0 ? <Button type="button" variant="outline" size="sm" onClick={() => router.push(sectionHref("people"))}>Cadastrar profissionais</Button> : null}
            {!salon.booking_slug ? <Button type="button" variant="outline" size="sm" onClick={() => router.push(sectionHref("settings"))}>Gerar link de agendamento</Button> : (
              <Button type="button" variant="outline" size="sm" onClick={() => router.push(sectionHref("settings"))}>Ver link de agendamento</Button>
            )}
          </div>
        </section>
      ) : null}
      <PortalShortcuts />
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap gap-2">
          {periods.map((item) => (
            <button
              key={item.id}
              onClick={() => setPeriod(item.id)}
              className={cn(
                "px-3 py-1.5 rounded-lg text-sm font-medium transition-colors",
                period === item.id
                  ? "bg-accent text-accent-foreground"
                  : "bg-secondary text-muted-foreground hover:text-foreground"
              )}
            >
              {item.label}
            </button>
          ))}
        </div>
        {period === "custom" ? (
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <DateInput value={from} onChange={setFrom} className="w-full sm:w-40" />
            <span className="text-sm text-muted-foreground">até</span>
            <DateInput value={to} onChange={setTo} className="w-full sm:w-40" />
          </div>
        ) : (
          <p className="text-sm text-muted-foreground">
            {formatShortDate(range.start)} — {formatShortDate(range.end)}
          </p>
        )}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        <MetricCard title="Faturamento" value={<CurrencyValue amount={revenue} />} change={revenueDelta.label} changeType={revenueDelta.type} icon={ArrowUpRight} delay={0} />
        <MetricCard title="Saídas" value={<CurrencyValue amount={outgoing} />} change={outgoingDelta.label} changeType={outgoingType} icon={ArrowDownRight} delay={1} />
        <MetricCard
          title="Resultado"
          value={<CurrencyValue amount={profit} />}
          change={profitDelta.label}
          changeType={profitDelta.type}
          icon={Wallet}
          delay={2}
          valueClassName={profit < 0 ? "text-destructive" : undefined}
        />
      </div>
      <p className="text-xs text-muted-foreground">
        Mesma conta do Financeiro neste período. O resultado inclui despesas, salários, comissões e produtos. Não é lucro líquido: imposto só entra se estiver lançado. Caixa estimado: {formatBRL(current.cashBalance)}. Cancelamento sem estorno lançado continua no recebido.
      </p>

      <div className="grid items-stretch gap-4 md:grid-cols-2">
        <div className="salon-surface flex h-full min-h-[460px] flex-col p-5">
          <div className="mb-4 space-y-3">
            <div>
              <h3 className="text-base font-semibold text-foreground">Movimento do período</h3>
              <p className="text-sm text-muted-foreground mt-0.5">Serviços, produtos, outras entradas e os gastos lançados no Financeiro.</p>
            </div>
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div className="space-y-1">
                <Label htmlFor="chart-day">Buscar dia</Label>
                <DateInput id="chart-day" value={chartDay || ""} onChange={focusChartDay} className="w-48" />
              </div>
              <div className="flex items-center gap-4 text-xs">
                <div className="flex items-center gap-1.5">
                  <div className="w-2.5 h-2.5 rounded-full bg-chart-1" />
                  <span className="text-muted-foreground">Faturamento</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <div className="w-2.5 h-2.5 rounded-full bg-chart-3" />
                  <span className="text-muted-foreground">Gastos</span>
                </div>
              </div>
            </div>
          </div>
          <p className="mb-3 text-xs text-muted-foreground">
            {chartDay && chartWindow.found ? `Dia no gráfico: ${formatShortDate(chartDay)}.` : chartDay ? "Esse dia está fora do período selecionado." : "Passe o mouse para ver a data. Clique no ponto para ver os pagamentos desse dia."}
          </p>
          <div className="min-h-[280px] flex-1">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart
                data={visibleChart}
                margin={{ top: 10, right: 10, left: 0, bottom: 0 }}
                style={{ cursor: "pointer" }}
                onClick={(state) => {
                  const label = state?.activeLabel
                  if (typeof label === "string" && /^\d{4}-\d{2}-\d{2}$/.test(label)) {
                    showChartPayments(label)
                    return
                  }
                  const index = Number(state?.activeTooltipIndex)
                  const point = visibleChart[index]
                  if (point?.iso) showChartPayments(point.iso)
                }}
              >
                <defs>
                  <linearGradient id="revenueFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="var(--chart-1)" stopOpacity={0.4} />
                    <stop offset="100%" stopColor="var(--chart-1)" stopOpacity={0} />
                  </linearGradient>
                  <linearGradient id="expenseFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="var(--chart-3)" stopOpacity={0.45} />
                    <stop offset="100%" stopColor="var(--chart-3)" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
                <XAxis
                  dataKey="iso"
                  interval={visibleChart.length > 16 ? Math.floor(visibleChart.length / 7) : 0}
                  axisLine={false}
                  tickLine={false}
                  tick={{ fill: "var(--muted-foreground)", fontSize: 12 }}
                  dy={10}
                  tickFormatter={(value) => format(parseISODate(String(value)), "dd/MM", { locale: ptBR })}
                />
                <YAxis
                  axisLine={false}
                  tickLine={false}
                  tick={{ fill: "var(--muted-foreground)", fontSize: 12 }}
                  width={72}
                  tickFormatter={(value) => {
                    const amount = Number(value)
                    if (Math.abs(amount) >= 1000) return `R$ ${(amount / 1000).toFixed(1)}k`
                    return formatBRL(amount)
                  }}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: "var(--card)",
                    border: "1px solid var(--border)",
                    borderRadius: "8px",
                    fontSize: "12px",
                    color: "var(--foreground)",
                  }}
                  formatter={(value) => formatBRL(Number(value))}
                  labelFormatter={(label) => formatShortDate(String(label))}
                />
                {chartDay && chartWindow.found ? <ReferenceLine x={chartDay} stroke="var(--primary)" strokeDasharray="4 4" /> : null}
                <Area type="monotone" dataKey="faturamento" name="Faturamento" stroke="var(--chart-1)" strokeWidth={2} fill="url(#revenueFill)" isAnimationActive={chartMotion} animationDuration={280} dot={<ChartDayDot fill="var(--chart-1)" onPick={showChartPayments} />} activeDot={<ChartDayDot fill="var(--chart-1)" onPick={showChartPayments} />} />
                <Area type="monotone" dataKey="gastos" name="Gastos" stroke="var(--chart-3)" strokeWidth={2} fill="url(#expenseFill)" isAnimationActive={chartMotion} animationDuration={280} dot={<ChartDayDot fill="var(--chart-3)" onPick={showChartPayments} />} activeDot={<ChartDayDot fill="var(--chart-3)" onPick={showChartPayments} />} />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        <DonutChart
          title="Faturamento do período"
          subtitle="Serviços, produtos e outras entradas já recebidos"
          slices={[
            { name: "Serviços", value: current.receivedServices, color: "var(--chart-1)" },
            { name: "Produtos", value: current.receivedProducts, color: "var(--chart-3)" },
            { name: "Outras entradas", value: current.otherIncome, color: "var(--chart-2)" },
          ]}
        />
      </div>

      <div className="salon-surface flex items-center justify-between gap-3 px-4 py-3">
        <div>
          <p className="text-sm font-semibold text-foreground">Financeiro</p>
          <p className="text-xs text-muted-foreground">Lançamentos do estabelecimento. Os totais daqui usam a mesma conta.</p>
        </div>
        <Button size="sm" onClick={openFinance}>
          <Plus className="w-4 h-4" />
          Abrir
        </Button>
      </div>

      <div className="salon-surface">
        <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4">
          <div>
            <h3 className="text-base font-semibold text-foreground">Últimos pagamentos</h3>
            <p className="text-sm text-muted-foreground mt-0.5">Na ordem em que aconteceram, do mais recente para o mais antigo.</p>
          </div>
          <div className="flex flex-wrap items-end gap-2">
            <div className="space-y-1">
              <Label htmlFor="payments-day">Buscar dia</Label>
              <DateInput id="payments-day" value={paymentDay || ""} onChange={openPaymentDay} className="w-48" />
            </div>
            <Button size="sm" onClick={() => setPaymentOpen(true)}>
              <Plus className="w-4 h-4" />
              Pagamento
            </Button>
          </div>
        </div>
        <div className="space-y-2 border-t border-border px-5 py-4">
          {ledger.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              Nenhum pagamento neste período. Quando o horário do cliente passar, ele aparece aqui para você confirmar.
            </p>
          ) : (
            ledgerEntries(ledger)
          )}
        </div>
      </div>

      <Dialog open={Boolean(paymentDay)} onOpenChange={(open) => { if (!open) setPaymentDay(null) }}>
        <DialogContent className="flex max-h-[85vh] flex-col sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>{paymentDay ? formatShortDate(paymentDay) : "Dia"}</DialogTitle>
          </DialogHeader>
          <p className="text-sm text-muted-foreground">Somente o que entrou neste dia.</p>
          <div className="max-h-[60vh] space-y-2 overflow-y-auto pr-1">
            {dayLedger.length === 0 ? (
              <p className="text-sm text-muted-foreground">Ninguém pagou neste dia.</p>
            ) : (
              ledgerEntries(dayLedger)
            )}
          </div>
        </DialogContent>
      </Dialog>

      <ClientPaymentDialog open={paymentOpen} onOpenChange={setPaymentOpen} />
    </div>
  )
}

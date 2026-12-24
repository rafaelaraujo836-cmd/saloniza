"use client"

import { useMemo, useState } from "react"
import { eachDayOfInterval, endOfMonth, endOfWeek, format, isSameMonth, startOfMonth, startOfWeek } from "date-fns"
import { ptBR } from "date-fns/locale"
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts"
import { ArrowDownRight, ArrowUpRight, CalendarDays, LayoutDashboard, Link2, Wallet } from "lucide-react"
import { DonutChart } from "@/components/dashboard/donut-chart"
import { ThemeToggle } from "@/components/theme-toggle"
import { formatBRL, initials } from "@/lib/format"
import { cn } from "@/lib/utils"

const SALON = "Salão Aurora"

function demoAnchor() {
  const stamp = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(new Date())
  const [year, month, dayOfMonth] = stamp.split("-").map(Number)
  const day = new Date(year, month - 1, dayOfMonth, 12)
  if (day.getDay() === 0) day.setDate(day.getDate() - 2)
  if (day.getDay() === 6) day.setDate(day.getDate() - 1)
  return day
}

function isoDay(date: Date) {
  return format(date, "yyyy-MM-dd")
}

const DEMO_DATE = demoAnchor()
const DEMO_DAY = isoDay(DEMO_DATE)

const services = [
  { id: "corte", name: "Corte feminino", price: 80, minutes: 45, staff: ["ana"] },
  { id: "escova", name: "Escova", price: 70, minutes: 40, staff: ["ana"] },
  { id: "coloracao", name: "Coloração", price: 180, minutes: 90, staff: ["carla"] },
  { id: "manicure", name: "Manicure", price: 45, minutes: 40, staff: ["carla"] },
]

const staff = [
  { id: "ana", name: "Ana Costa" },
  { id: "carla", name: "Carla Mendes" },
]

const appointments = [
  { id: "1", time: "09:00", minutes: 45, service: "Corte feminino", client: "Marina Alves", staff: "ana", price: 80 },
  { id: "2", time: "10:30", minutes: 90, service: "Coloração", client: "Juliana Rocha", staff: "carla", price: 180 },
  { id: "3", time: "14:00", minutes: 40, service: "Escova", client: "Beatriz Lima", staff: "ana", price: 70 },
  { id: "4", time: "15:30", minutes: 40, service: "Manicure", client: "Camila Souza", staff: "carla", price: 45 },
]

const movement = [620, 890, 740, 1100, 980, 1260, 1350, 1480].map((faturamento, index) => {
  const date = new Date(DEMO_DATE)
  date.setDate(DEMO_DATE.getDate() - (7 - index))
  return { day: format(date, "dd/MM"), faturamento, gastos: Math.round(faturamento * 0.26) }
})

const menu = [
  { id: "overview", label: "Início", icon: LayoutDashboard },
  { id: "schedule", label: "Agenda", icon: CalendarDays },
  { id: "finance", label: "Financeiro", icon: Wallet },
  { id: "booking", label: "Link", icon: Link2 },
] as const

type Panel = (typeof menu)[number]["id"]

const tabs: { id: Panel; label: string }[] = [
  { id: "overview", label: "Painel inicial" },
  { id: "schedule", label: "Agenda digital" },
  { id: "finance", label: "Gestão financeira" },
  { id: "booking", label: "Link de agendamento" },
]

export function PlatformDemo({ variant = "tour", initialPanel = "overview", hideTabs = false }: { variant?: "hero" | "tour"; initialPanel?: Panel; hideTabs?: boolean }) {
  const [panel, setPanel] = useState<Panel>(initialPanel)
  const active = variant === "hero" ? "overview" : panel

  if (variant === "hero") {
    return (
      <div className="relative mx-auto w-full">
        <DemoFrame panel="overview" compact />
        <div className="mt-4 w-[11rem] overflow-hidden rounded-[1.4rem] border border-border bg-background shadow-[0_18px_40px_-24px_rgb(0_0_0_/_0.45)] sm:absolute sm:-bottom-4 sm:right-3 sm:mt-0">
          <div className="flex justify-center bg-card py-1.5">
            <span className="h-1 w-10 rounded-full bg-border" />
          </div>
          <div className="max-h-56 overflow-hidden px-2 pb-3">
            <p className="px-1 text-[10px] font-semibold text-primary">Agendamento</p>
            <p className="px-1 text-xs font-semibold">{SALON}</p>
            <ul className="mt-2 space-y-1.5">
              {appointments.slice(0, 3).map((item) => (
                <li key={item.id} className="rounded-lg bg-secondary/70 px-2 py-1.5">
                  <p className="truncate text-[11px] font-medium">{item.time} · {item.service}</p>
                  <p className="truncate text-[10px] text-muted-foreground">{item.client}</p>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>
    )
  }

  return (
    <figure className="mx-auto w-full">
      {variant === "tour" && !hideTabs ? (
        <div className="mb-4 flex gap-2 overflow-x-auto pb-1" role="group" aria-label="Demonstração da plataforma">
          {tabs.map((tab) => (
            <button
              key={tab.id}
              type="button"
              aria-pressed={active === tab.id}
              onClick={() => setPanel(tab.id)}
              className={cn(
                "shrink-0 rounded-full px-4 py-2 text-sm font-medium transition-colors",
                active === tab.id ? "bg-primary text-primary-foreground" : "bg-secondary text-muted-foreground hover:text-foreground",
              )}
            >
              {tab.label}
            </button>
          ))}
        </div>
      ) : null}
      <DemoFrame panel={active} compact={false} onPanel={setPanel} />
      <figcaption className="mt-3 text-center text-xs text-muted-foreground">Demonstração da plataforma com dados ilustrativos.</figcaption>
    </figure>
  )
}

function DemoFrame({
  panel,
  compact,
  onPanel,
}: {
  panel: Panel
  compact: boolean
  onPanel?: (panel: Panel) => void
}) {
  return (
    <div className="overflow-hidden rounded-2xl border border-border bg-background shadow-[0_24px_60px_-36px_var(--primary)]">
      <div className="flex items-center gap-2 border-b border-border bg-card px-4 py-2.5">
        <span className="h-2.5 w-2.5 rounded-full bg-primary/80" />
        <span className="h-2.5 w-2.5 rounded-full bg-warning/80" />
        <span className="h-2.5 w-2.5 rounded-full bg-success/80" />
        <span className="ml-2 truncate text-xs text-muted-foreground">Painel · {SALON}</span>
      </div>
      <div className={cn("grid", compact ? "grid-cols-1 sm:grid-cols-[8rem_minmax(0,1fr)]" : "grid-cols-[6.75rem_minmax(0,1fr)] sm:grid-cols-[10.5rem_minmax(0,1fr)]")}>
        <aside className={cn("border-r border-sidebar-border bg-sidebar p-2 sm:p-3", compact && "hidden sm:block")}>
          <p className="truncate px-2 pb-3 text-xs font-semibold text-sidebar-foreground sm:text-sm">{SALON}</p>
          <ul className="space-y-1">
            {menu.map((item) => {
              const Icon = item.icon
              const on = panel === item.id
              return (
                <li key={item.id}>
                  <button
                    type="button"
                    disabled={!onPanel}
                    onClick={() => onPanel?.(item.id)}
                    className={cn(
                      "flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-xs",
                      on ? "bg-sidebar-accent font-medium text-sidebar-foreground" : "text-muted-foreground",
                      !onPanel && "pointer-events-none",
                    )}
                  >
                    <Icon className={cn("h-3.5 w-3.5 shrink-0", on && "text-accent")} />
                    <span className="truncate">{item.label}</span>
                  </button>
                </li>
              )
            })}
          </ul>
        </aside>
        <div key={panel} className={cn("min-w-0 bg-background", !compact && "demo-enter max-h-[40rem] overflow-y-auto")}>
          {panel === "overview" ? <OverviewPanel compact={compact} /> : null}
          {panel === "schedule" ? <SchedulePanel /> : null}
          {panel === "finance" ? <FinancePanel /> : null}
          {panel === "booking" ? <BookingPanel /> : null}
        </div>
      </div>
    </div>
  )
}

function OverviewPanel({ compact }: { compact: boolean }) {
  return (
    <div className="space-y-3 p-3 sm:p-4">
      <div className="flex items-center justify-between gap-2">
        <p className="text-sm font-semibold">Início</p>
        <p className="text-xs text-muted-foreground">Mensal</p>
      </div>
      <div className={cn("grid gap-2", compact ? "grid-cols-2 [&>div:first-child]:col-span-2" : "md:grid-cols-3")}>
        <Metric title="Faturamento" value={formatBRL(8420)} icon={ArrowUpRight} />
        <Metric title="Saídas" value={formatBRL(2140)} icon={ArrowDownRight} />
        <Metric title="Resultado" value={formatBRL(6280)} icon={Wallet} />
      </div>
      <MovementChart compact={compact} chartId={compact ? "hero" : "tour"} />
      {compact ? null : (
        <DonutChart
          className="min-h-0"
          title="Faturamento do período"
          subtitle="Serviços e produtos que já entraram"
          slices={[
            { name: "Serviços", value: 7780, color: "var(--chart-1)" },
            { name: "Produtos", value: 640, color: "var(--chart-3)" },
          ]}
        />
      )}
      <div className="rounded-xl border border-border bg-card">
        <div className="border-b border-border px-4 py-3">
          <p className="text-sm font-semibold">Próximos atendimentos</p>
          <p className="text-xs text-muted-foreground">{format(DEMO_DATE, "EEEE, d 'de' MMMM", { locale: ptBR })}</p>
        </div>
        <ul className="divide-y divide-border">
          {(compact ? appointments.slice(0, 2) : appointments).map((item) => (
            <li key={item.id} className="flex items-center justify-between gap-3 px-4 py-2.5">
              <div className="min-w-0">
                <p className="truncate text-sm font-medium">{item.client}</p>
                <p className="truncate text-xs text-muted-foreground">
                  {item.time} · {item.service} · {staff.find((person) => person.id === item.staff)?.name}
                </p>
              </div>
              <p className="shrink-0 text-sm font-semibold">{formatBRL(item.price)}</p>
            </li>
          ))}
        </ul>
      </div>
    </div>
  )
}

function Metric({ title, value, icon: Icon }: { title: string; value: string; icon: typeof Wallet }) {
  return (
    <div className="rounded-xl border border-border bg-card p-3 sm:p-4">
      <div className="mb-2 flex items-start justify-between gap-2">
        <span className="text-xs text-muted-foreground sm:text-sm">{title}</span>
        <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-secondary">
          <Icon className="h-4 w-4 text-muted-foreground" />
        </span>
      </div>
      <p className="text-base font-semibold tracking-tight sm:text-lg">{value}</p>
    </div>
  )
}

function MovementChart({ compact, chartId }: { compact: boolean; chartId: string }) {
  return (
    <div className="rounded-xl border border-border bg-card p-3 sm:p-4">
      <div className="mb-2 flex items-center justify-between gap-3">
        <p className="text-sm font-semibold">Movimento do período</p>
        <div className="flex gap-3 text-[11px] text-muted-foreground">
          <span className="flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-chart-1" />Faturamento</span>
          <span className="flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-chart-3" />Gastos</span>
        </div>
      </div>
      <div className={compact ? "h-28" : "h-44"}>
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={movement} margin={{ top: 8, right: 4, left: 0, bottom: 0 }}>
            <defs>
              <linearGradient id={`${chartId}-rev`} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="var(--chart-1)" stopOpacity={0.4} />
                <stop offset="100%" stopColor="var(--chart-1)" stopOpacity={0} />
              </linearGradient>
              <linearGradient id={`${chartId}-out`} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="var(--chart-3)" stopOpacity={0.4} />
                <stop offset="100%" stopColor="var(--chart-3)" stopOpacity={0} />
              </linearGradient>
            </defs>
            <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
            <XAxis dataKey="day" axisLine={false} tickLine={false} tick={{ fill: "var(--muted-foreground)", fontSize: 11 }} dy={6} />
            <YAxis hide={compact} axisLine={false} tickLine={false} width={48} tick={{ fill: "var(--muted-foreground)", fontSize: 11 }} tickFormatter={(value) => `${Math.round(Number(value) / 100) / 10}k`} />
            <Tooltip
              contentStyle={{ backgroundColor: "var(--card)", border: "1px solid var(--border)", borderRadius: 8, fontSize: 12, color: "var(--foreground)" }}
              formatter={(value) => formatBRL(Number(value))}
            />
            <Area type="monotone" dataKey="faturamento" name="Faturamento" stroke="var(--chart-1)" strokeWidth={2} fill={`url(#${chartId}-rev)`} />
            <Area type="monotone" dataKey="gastos" name="Gastos" stroke="var(--chart-3)" strokeWidth={2} fill={`url(#${chartId}-out)`} />
          </AreaChart>
        </ResponsiveContainer>
      </div>
    </div>
  )
}

function SchedulePanel() {
  const [day, setDay] = useState(DEMO_DAY)
  const month = useMemo(() => {
    const start = startOfWeek(startOfMonth(DEMO_DATE), { weekStartsOn: 1 })
    const end = endOfWeek(endOfMonth(DEMO_DATE), { weekStartsOn: 1 })
    return eachDayOfInterval({ start, end })
  }, [])
  const rows = day === DEMO_DAY ? appointments : []

  return (
    <div className="space-y-3 p-3 sm:p-4">
      <p className="text-sm font-semibold">Agenda</p>
      <div className="rounded-2xl border border-border bg-card p-3">
        <p className="mb-2 text-center text-sm font-medium">{format(DEMO_DATE, "MMMM yyyy", { locale: ptBR })}</p>
        <div className="grid grid-cols-7 gap-1 text-center text-[11px] text-muted-foreground">
          {["seg", "ter", "qua", "qui", "sex", "sáb", "dom"].map((label) => (
            <span key={label} className="py-1">{label}</span>
          ))}
          {month.map((date) => {
            const iso = format(date, "yyyy-MM-dd")
            const inMonth = isSameMonth(date, DEMO_DATE)
            const selected = iso === day
            const count = iso === DEMO_DAY ? appointments.length : 0
            return (
              <button
                key={iso}
                type="button"
                disabled={!inMonth}
                onClick={() => setDay(iso)}
                className={cn(
                  "flex h-8 flex-col items-center justify-center rounded-md text-xs",
                  !inMonth && "invisible",
                  selected ? "bg-primary text-primary-foreground" : "hover:bg-secondary",
                )}
              >
                {format(date, "d", { locale: ptBR })}
                {count > 0 ? <span className={cn("mt-0.5 h-1 w-1 rounded-full", selected ? "bg-primary-foreground" : "bg-primary")} /> : null}
              </button>
            )
          })}
        </div>
      </div>
      <div className="overflow-hidden rounded-xl border border-border bg-card">
        <div className="border-b border-border px-4 py-3">
          <p className="text-sm font-semibold">{format(new Date(`${day}T12:00:00`), "EEEE, d 'de' MMMM", { locale: ptBR })}</p>
          <p className="text-xs text-muted-foreground">{rows.length === 0 ? "Nenhum horário neste exemplo." : `${rows.length} horários · 09:00–18:00`}</p>
        </div>
        <div className="overflow-x-auto">
          <div className="grid min-w-[28rem] grid-cols-2">
            {staff.map((person) => (
              <div key={person.id} className="border-l border-border first:border-l-0">
                <div className="border-b border-border px-3 py-2">
                  <p className="truncate text-sm font-semibold">{person.name}</p>
                  <p className="text-xs text-muted-foreground">{rows.filter((item) => item.staff === person.id).length} neste dia</p>
                </div>
                <div className="space-y-2 p-2">
                  {rows.filter((item) => item.staff === person.id).map((item) => (
                    <div key={item.id} className="rounded-md bg-primary px-2 py-1.5 text-xs text-primary-foreground">
                      <p className="truncate font-semibold">{item.client}</p>
                      <p className="truncate opacity-90">{item.service}</p>
                      <p className="opacity-80">{item.time} · {item.minutes} min · {formatBRL(item.price)}</p>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  )
}

function FinancePanel() {
  return (
    <div className="space-y-3 p-3 sm:p-4">
      <div>
        <p className="text-sm font-semibold">Financeiro</p>
        <p className="text-xs text-muted-foreground">Serviços, produtos e comissões deste mês ilustrativo.</p>
      </div>
      <div className="grid gap-2 sm:grid-cols-3">
        <Metric title="Faturamento do mês" value={formatBRL(8420)} icon={ArrowUpRight} />
        <Metric title="Gastos do mês" value={formatBRL(2140)} icon={ArrowDownRight} />
        <Metric title="Lucro do mês" value={formatBRL(6280)} icon={Wallet} />
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <FinanceList
          title="Comissões"
          rows={[
            ["Ana Costa", "Cortes e escovas", 980],
            ["Carla Mendes", "Coloração e manicure", 700],
          ]}
        />
        <FinanceList
          title="Saídas"
          rows={[["Reposição de produtos", "Custo do estoque vendido", 460]]}
        />
        <FinanceList
          title="Últimos pagamentos"
          rows={appointments.map((item) => [item.client, `${item.service} · ${item.time}`, item.price])}
        />
      </div>
    </div>
  )
}

function FinanceList({ title, rows }: { title: string; rows: [string, string, number][] }) {
  return (
    <section className="rounded-xl border border-border bg-card p-4">
      <h3 className="text-sm font-semibold">{title}</h3>
      <ul className="mt-3 space-y-2">
        {rows.map(([name, detail, amount]) => (
          <li key={`${title}-${name}-${detail}`} className="flex items-center justify-between gap-3 rounded-lg bg-secondary/40 px-3 py-2">
            <div className="min-w-0">
              <p className="truncate text-sm font-medium">{name}</p>
              <p className="truncate text-xs text-muted-foreground">{detail}</p>
            </div>
            <span className="shrink-0 text-sm font-semibold">{formatBRL(amount)}</span>
          </li>
        ))}
      </ul>
    </section>
  )
}

function BookingPanel() {
  const [serviceId, setServiceId] = useState("corte")
  const [staffId, setStaffId] = useState("ana")
  const [time, setTime] = useState("")
  const [name, setName] = useState("")
  const [done, setDone] = useState(false)
  const service = services.find((item) => item.id === serviceId) || services[0]
  const choices = staff.filter((person) => service.staff.includes(person.id))
  const professional = choices.find((person) => person.id === staffId) || choices[0]
  const slots = useMemo(() => openSlots(professional?.id || "", service.minutes), [professional?.id, service.minutes])

  function chooseService(id: string) {
    const next = services.find((item) => item.id === id) || services[0]
    const nextStaff = staff.find((person) => next.staff.includes(person.id))
    setServiceId(id)
    setStaffId(nextStaff?.id || "")
    setTime("")
    setDone(false)
  }

  return (
    <div className="bg-background p-3 sm:p-5">
      <div className="mx-auto max-w-md overflow-hidden rounded-xl border border-border bg-card">
        <div className="relative h-16 bg-secondary">
          <div className="absolute bottom-0 left-5 translate-y-1/2">
            <div className="flex h-16 w-16 items-center justify-center rounded-full border-4 border-card bg-secondary text-sm font-semibold text-muted-foreground">
              {initials(SALON)}
            </div>
          </div>
        </div>
        <div className="flex items-start justify-between gap-3 px-5 pt-10">
          <div>
            <p className="text-sm text-primary">Agendamento</p>
            <p className="text-lg font-semibold">{SALON}</p>
          </div>
          <ThemeToggle className="h-8 w-8" />
        </div>
        <div className="space-y-4 p-5">
          <p className="text-sm text-muted-foreground">Neste dia, 09:00–18:00</p>
          <label className="block space-y-1.5 text-sm">
            <span className="font-medium">Serviço</span>
            <select
              value={service.id}
              onChange={(event) => chooseService(event.target.value)}
              className="h-9 w-full rounded-md border border-input bg-transparent px-3"
            >
              {services.map((item) => (
                <option key={item.id} value={item.id}>{item.name} · {formatBRL(item.price)}</option>
              ))}
            </select>
            <span className="block text-xs text-muted-foreground">{service.minutes} min · {formatBRL(service.price)}</span>
          </label>
          <label className="block space-y-1.5 text-sm">
            <span className="font-medium">Profissional</span>
            <select
              value={professional?.id || ""}
              onChange={(event) => {
                setStaffId(event.target.value)
                setTime("")
                setDone(false)
              }}
              className="h-9 w-full rounded-md border border-input bg-transparent px-3"
            >
              {choices.map((person) => (
                <option key={person.id} value={person.id}>{person.name}</option>
              ))}
            </select>
          </label>
          <div className="space-y-1.5 text-sm">
            <p className="font-medium">Data</p>
            <p className="rounded-md border border-border bg-background px-3 py-2">{format(DEMO_DATE, "EEEE, dd/MM/yyyy", { locale: ptBR })}</p>
          </div>
          <div className="space-y-2">
            <p className="text-sm font-medium">Horários livres</p>
            <div className="flex flex-wrap gap-2">
              {slots.map((slot) => (
                <button
                  key={slot}
                  type="button"
                  onClick={() => {
                    setTime(slot)
                    setDone(false)
                  }}
                  className={cn(
                    "rounded-lg border px-3 py-1.5 text-sm",
                    time === slot ? "border-primary bg-primary text-primary-foreground" : "border-border bg-background",
                  )}
                >
                  {slot}
                </button>
              ))}
            </div>
          </div>
          <label className="block space-y-1.5 text-sm">
            <span className="font-medium">Nome</span>
            <input
              value={name}
              onChange={(event) => setName(event.target.value)}
              className="h-9 w-full rounded-md border border-input bg-transparent px-3 outline-none focus-visible:border-ring"
              placeholder="Só nesta tela"
            />
          </label>
          <button
            type="button"
            disabled={!time}
            onClick={() => setDone(true)}
            className="h-9 w-full rounded-lg bg-primary text-sm font-medium text-primary-foreground disabled:opacity-50"
          >
            Confirmar horário
          </button>
          {done && time ? (
            <p className="text-sm text-muted-foreground">
              {service.name} às {time} com {professional?.name}. Nesta demonstração o horário não é salvo.
            </p>
          ) : null}
        </div>
      </div>
    </div>
  )
}

function openSlots(staffId: string, minutes: number) {
  const busy = appointments
    .filter((item) => item.staff === staffId)
    .map((item) => ({ start: clock(item.time), end: clock(item.time) + item.minutes }))
  const slots: string[] = []
  for (let minute = 9 * 60; minute + minutes <= 18 * 60; minute += 30) {
    const end = minute + minutes
    const taken = busy.some((block) => minute < block.end && end > block.start)
    if (!taken) slots.push(pad(minute))
  }
  return slots
}

function clock(value: string) {
  const [hour, minute] = value.split(":").map(Number)
  return hour * 60 + minute
}

function pad(total: number) {
  return `${String(Math.floor(total / 60)).padStart(2, "0")}:${String(total % 60).padStart(2, "0")}`
}

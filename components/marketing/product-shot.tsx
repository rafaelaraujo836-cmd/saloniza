import { CalendarDays, LayoutDashboard, Scissors, Users, Wallet } from "lucide-react"

const menu = [
  { label: "Início", icon: LayoutDashboard, active: true },
  { label: "Financeiro", icon: Wallet, active: false },
  { label: "Agenda", icon: CalendarDays, active: false },
  { label: "Serviços", icon: Scissors, active: false },
  { label: "Clientes", icon: Users, active: false },
]

const appointments = [
  { time: "09:00", service: "Corte", client: "Marina", staff: "Ana" },
  { time: "10:30", service: "Coloração", client: "Juliana", staff: "Carla" },
  { time: "14:00", service: "Escova", client: "Beatriz", staff: "Ana" },
]

export function ProductShot() {
  return (
    <figure className="mx-auto w-full max-w-xl lg:max-w-none">
      <div className="overflow-hidden rounded-2xl border border-border bg-background shadow-[0_30px_80px_-36px_var(--primary)]">
        <div className="flex items-center gap-2 border-b border-border bg-card px-4 py-2.5">
          <span className="h-2.5 w-2.5 rounded-full bg-primary/80" />
          <span className="h-2.5 w-2.5 rounded-full bg-warning/80" />
          <span className="h-2.5 w-2.5 rounded-full bg-success/80" />
          <span className="ml-2 truncate text-xs text-muted-foreground">Painel · Salão Aurora</span>
        </div>
        <div className="grid grid-cols-[7.25rem_minmax(0,1fr)] sm:grid-cols-[9.5rem_minmax(0,1fr)]">
          <aside className="border-r border-sidebar-border bg-sidebar p-2 sm:p-3">
            <p className="truncate px-2 pb-3 text-xs font-semibold text-sidebar-foreground sm:text-sm">Salão Aurora</p>
            <ul className="space-y-1">
              {menu.map((item) => {
                const Icon = item.icon
                return (
                  <li
                    key={item.label}
                    className={item.active
                      ? "flex items-center gap-2 rounded-lg bg-sidebar-accent px-2 py-1.5 text-xs font-medium text-sidebar-foreground"
                      : "flex items-center gap-2 rounded-lg px-2 py-1.5 text-xs text-muted-foreground"}
                  >
                    <Icon className={item.active ? "h-3.5 w-3.5 shrink-0 text-accent" : "h-3.5 w-3.5 shrink-0"} />
                    <span className="truncate">{item.label}</span>
                  </li>
                )
              })}
            </ul>
          </aside>
          <div className="space-y-3 p-3 sm:p-4">
            <div className="flex items-center justify-between gap-2">
              <p className="text-sm font-semibold">Início</p>
              <p className="text-[11px] text-muted-foreground">Este mês</p>
            </div>
            <div className="grid gap-2">
              {[
                ["Faturamento", "R$ 8.420"],
                ["Saídas", "R$ 2.140"],
                ["Lucro", "R$ 6.280"],
              ].map(([label, value]) => (
                <div key={label} className="flex items-center justify-between rounded-lg border border-border bg-card px-3 py-2">
                  <span className="text-[11px] text-muted-foreground">{label}</span>
                  <span className="text-sm font-semibold">{value}</span>
                </div>
              ))}
            </div>
            <div className="rounded-lg border border-border bg-card px-3 py-2 text-primary">
              <svg viewBox="0 0 240 56" className="h-12 w-full" aria-hidden="true">
                <path
                  d="M0 40 C 24 42, 36 18, 64 24 S 104 46, 132 28 S 176 8, 240 16 V 56 H 0 Z"
                  fill="currentColor"
                  opacity="0.18"
                />
                <path
                  d="M0 40 C 24 42, 36 18, 64 24 S 104 46, 132 28 S 176 8, 240 16"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.5"
                />
              </svg>
            </div>
            <ul className="space-y-1.5">
              {appointments.map((item) => (
                <li key={item.time} className="flex items-center gap-2 rounded-lg border border-border bg-card px-2.5 py-1.5">
                  <span className="w-10 shrink-0 text-[11px] font-medium text-primary">{item.time}</span>
                  <span className="min-w-0 truncate text-[11px]">
                    {item.service}
                    <span className="text-muted-foreground"> · {item.client}</span>
                  </span>
                </li>
              ))}
            </ul>
            <p className="truncate rounded-lg bg-secondary px-2.5 py-1.5 text-[11px] text-muted-foreground">
              Link da cliente · /agendar/aurora
            </p>
          </div>
        </div>
      </div>
      <figcaption className="mt-3 text-center text-xs text-muted-foreground">
        Exemplo do painel. Nomes e valores não são de um salão real.
      </figcaption>
    </figure>
  )
}

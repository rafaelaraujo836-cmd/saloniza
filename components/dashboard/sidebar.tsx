"use client"

import type { ElementType } from "react"
import { cn } from "@/lib/utils"
import type { Section } from "@/lib/types"
import { useSalon } from "@/components/salon/salon-provider"
import { toast } from "sonner"
import {
  LayoutDashboard,
  Users,
  UserRound,
  Settings,
  ChevronLeft,
  ChevronRight,
  Scissors,
  Package,
  Wallet,
  CalendarDays,
  Images,
  CreditCard,
  Lock,
  X,
  MessageCircle,
  Bell,
  Clock,
  Gift,
  Copy,
  Repeat,
  Download,
  BarChart3,
  ListTodo,
  CalendarCheck,
  MessagesSquare,
  CircleUser,
} from "lucide-react"
import { useInstallSaloniza } from "@/components/pwa/install-saloniza"

interface SidebarProps {
  activeSection: Section
  onSectionChange: (section: Section) => void
  collapsed: boolean
  onCollapsedChange: (collapsed: boolean) => void
  mobileOpen: boolean
  onMobileClose: () => void
}

const groups: { label: string; items: { id: Section; label: string; icon: ElementType }[] }[] = [
  {
    label: "Dia a dia",
    items: [
      { id: "overview", label: "Início", icon: LayoutDashboard },
      { id: "schedule", label: "Agenda", icon: CalendarDays },
      { id: "whatsapp", label: "WhatsApp", icon: MessageCircle },
      { id: "clients", label: "Clientes", icon: UserRound },
      { id: "reminders", label: "Lembretes", icon: Bell },
    ],
  },
  {
    label: "Gestão",
    items: [
      { id: "finance", label: "Financeiro", icon: Wallet },
      { id: "services", label: "Serviços", icon: Scissors },
      { id: "people", label: "Equipe", icon: Users },
      { id: "hours", label: "Horários", icon: Clock },
      { id: "loyalty", label: "Fidelidade", icon: Gift },
      { id: "plans", label: "Planos", icon: Repeat },
      { id: "products", label: "Produtos", icon: Package },
      { id: "gallery", label: "Galeria", icon: Images },
    ],
  },
  {
    label: "Equipe e análise",
    items: [
      { id: "operations", label: "Gestão", icon: Users },
      { id: "intelligence", label: "Inteligência", icon: BarChart3 },
      { id: "tools", label: "Ferramentas", icon: ListTodo },
      { id: "presence", label: "Presença", icon: CalendarCheck },
      { id: "room", label: "Sala", icon: MessagesSquare },
      { id: "profile", label: "Perfil", icon: CircleUser },
    ],
  },
  {
    label: "Conta",
    items: [
      { id: "subscription", label: "Assinatura", icon: CreditCard },
      { id: "settings", label: "Configurações", icon: Settings },
    ],
  },
]

export function Sidebar({ activeSection, onSectionChange, collapsed, onCollapsedChange, mobileOpen, onMobileClose }: SidebarProps) {
  const { salon, access } = useSalon()
  const { installed } = useInstallSaloniza()
  const locked = new Set<Section>([
    ...(access.products ? [] : ["products" as const]),
    ...(access.gallery ? [] : ["gallery" as const]),
  ])

  return (
    <aside
      className={cn(
        "fixed left-0 top-0 z-40 flex h-dvh w-[260px] flex-col border-r border-sidebar-border bg-sidebar transition-all duration-300 ease-out lg:h-screen",
        mobileOpen ? "translate-x-0" : "-translate-x-full lg:translate-x-0",
        collapsed ? "lg:w-[72px]" : "lg:w-[260px]"
      )}
    >
      <div className={cn("flex h-16 items-center border-b border-sidebar-border px-4", collapsed && "lg:justify-center lg:px-3")}>
        {collapsed ? (
          <button
            onClick={() => onCollapsedChange(false)}
            aria-label="Ampliar menu"
            title="Ampliar"
            className="hidden h-9 w-9 items-center justify-center rounded-lg border border-accent/60 text-accent hover:bg-sidebar-accent/50 lg:flex"
          >
            <ChevronRight className="w-5 h-5" />
          </button>
        ) : null}
        <div className={cn("flex min-w-0 flex-1 items-center gap-3", collapsed && "lg:hidden")}>
          <div className="flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-white">
            {salon.logo_url ? (
              <img src={salon.logo_url} alt="" className="h-full w-full object-cover" />
            ) : (
              <Scissors className="h-5 w-5 text-accent" />
            )}
          </div>
          <span className="truncate whitespace-nowrap text-base font-semibold text-sidebar-foreground">
            {salon.name || "Salão"}
          </span>
          <button
            type="button"
            className="ml-auto flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-sidebar-foreground hover:bg-sidebar-accent/50 lg:hidden"
            aria-label="Fechar menu"
            onClick={onMobileClose}
          >
            <X className="h-5 w-5" />
          </button>
        </div>
      </div>

      <nav className="flex-1 space-y-4 overflow-y-auto px-3 py-4">
        <div className={cn("rounded-lg border border-sidebar-border bg-sidebar-accent/40 px-3 py-2.5", collapsed && "lg:px-2")}>
          <p className={cn("text-[10px] font-semibold uppercase tracking-wide text-muted-foreground", collapsed && "lg:hidden")}>Seu site</p>
          <p className={cn("mt-1 truncate font-mono text-[11px] text-sidebar-foreground", collapsed && "lg:hidden")}>
            {salon.booking_slug ? `/agendar/${salon.booking_slug}` : "Salve o horário para gerar o link"}
          </p>
          <button
            type="button"
            disabled={!salon.booking_slug}
            onClick={async () => {
              if (!salon.booking_slug) return
              const link = `${window.location.origin}/agendar/${salon.booking_slug}`
              await navigator.clipboard.writeText(link)
              toast.success("Link do agendamento copiado")
            }}
            className={cn(
              "mt-2 inline-flex h-8 items-center gap-1.5 rounded-md border border-sidebar-border px-2 text-xs text-sidebar-foreground hover:bg-sidebar-accent disabled:opacity-50",
              collapsed && "lg:mt-0 lg:w-full lg:justify-center lg:px-0",
            )}
          >
            <Copy className="size-3.5" />
            <span className={cn(collapsed && "lg:hidden")}>Copiar link</span>
          </button>
        </div>
        {groups.map((group) => (
          <div key={group.label} className="space-y-1">
            <p className={cn("px-3 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground", collapsed && "lg:hidden")}>
              {group.label}
            </p>
            {group.items.map((item) => {
              const Icon = item.icon
              const isActive = activeSection === item.id
              return (
                <button
                  key={item.id}
                  onClick={() => onSectionChange(item.id)}
                  className={cn(
                    "group relative flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-all duration-200",
                    isActive
                      ? "bg-sidebar-accent text-sidebar-foreground"
                      : "text-muted-foreground hover:bg-sidebar-accent/50 hover:text-sidebar-foreground"
                  )}
                >
                  <span
                    className={cn(
                      "absolute left-0 top-1/2 h-6 w-1 -translate-y-1/2 rounded-r-full bg-accent transition-all duration-300",
                      isActive ? "opacity-100" : "opacity-0"
                    )}
                  />
                  <Icon className={cn("h-5 w-5 shrink-0 transition-transform duration-200", isActive ? "text-accent" : "group-hover:scale-110")} />
                  <span className={cn("inline-flex items-center gap-2 whitespace-nowrap", collapsed && "lg:w-0 lg:overflow-hidden lg:opacity-0")}>
                    {item.label}
                    {locked.has(item.id) ? <Lock className="size-3.5 text-muted-foreground" /> : null}
                  </span>
                </button>
              )
            })}
          </div>
        ))}
        {installed ? null : (
          <button
            type="button"
            onClick={() => {
              onSectionChange("settings")
              onMobileClose()
              window.setTimeout(() => {
                document.getElementById("instalar-saloniza")?.scrollIntoView({ block: "start" })
              }, 50)
            }}
            className="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium text-muted-foreground transition-all duration-200 hover:bg-sidebar-accent/50 hover:text-sidebar-foreground"
          >
            <Download className="h-5 w-5 shrink-0 text-accent" />
            <span className={cn("whitespace-nowrap", collapsed && "lg:w-0 lg:overflow-hidden lg:opacity-0")}>Instalar Saloniza</span>
          </button>
        )}
      </nav>

      <div className="hidden border-t border-sidebar-border p-3 lg:block">
        <button
          onClick={() => onCollapsedChange(!collapsed)}
          aria-label={collapsed ? "Ampliar menu" : "Recolher menu"}
          className="flex w-full items-center justify-center gap-2 rounded-lg border border-sidebar-border px-3 py-2 text-sm text-sidebar-foreground transition-all duration-200 hover:bg-sidebar-accent/50"
        >
          {collapsed ? (
            <span className="flex flex-col items-center gap-1">
              <ChevronRight className="w-5 h-5 text-accent" />
              <span className="text-[11px] leading-none">Abrir</span>
            </span>
          ) : (
            <>
              <ChevronLeft className="w-5 h-5" />
              <span>Recolher</span>
            </>
          )}
        </button>
      </div>
    </aside>
  )
}

"use client"

import { cn } from "@/lib/utils"
import type { Section } from "@/lib/types"
import { useSalon } from "@/components/salon/salon-provider"
import { formatBRL, formatShortDate } from "@/lib/format"
import { saleTotal } from "@/lib/products"
import { Bell, LogOut, Menu, Search } from "lucide-react"
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react"
import { SignOutDialog } from "@/components/salon/sign-out-dialog"
import { ThemeToggle } from "@/components/theme-toggle"
import { toast } from "sonner"

const SEEN_KEY = "salon-notifications-seen"

interface HeaderProps {
  activeSection: Section
  onOpenMenu: () => void
}

const sectionTitles: Record<Section, string> = {
  overview: "Início",
  people: "Equipe",
  clients: "Clientes",
  services: "Serviços",
  products: "Produtos",
  finance: "Financeiro",
  schedule: "Agenda",
  whatsapp: "WhatsApp e Lembretes",
  reminders: "Lembretes",
  hours: "Horários",
  loyalty: "Fidelidade",
  plans: "Planos",
  gallery: "Galeria",
  subscription: "Assinatura",
  settings: "Configurações",
  operations: "Gestão",
  intelligence: "Inteligência",
  tools: "Ferramentas",
  presence: "Presença",
  room: "Sala",
  profile: "Perfil",
}

const searchPlaceholders: Record<Section, string> = {
  overview: "Buscar pagamentos e gastos...",
  people: "Buscar na equipe...",
  clients: "Buscar por nome, telefone ou e-mail",
  services: "Buscar serviços...",
  products: "Buscar produtos...",
  finance: "Buscar lançamentos...",
  schedule: "Buscar agendamentos...",
  whatsapp: "Buscar mensagem e WhatsApp...",
  reminders: "Buscar lembretes...",
  hours: "Buscar horários...",
  loyalty: "Buscar clientes...",
  plans: "Buscar planos...",
  gallery: "Buscar galeria (cliente, serviço)...",
  subscription: "Buscar planos...",
  settings: "Buscar configurações...",
  operations: "Buscar na gestão...",
  intelligence: "Buscar indicadores...",
  tools: "Buscar tarefas e documentos...",
  presence: "Buscar presença...",
  room: "Buscar na sala...",
  profile: "Buscar perfil...",
}

export function Header({ activeSection, onOpenMenu }: HeaderProps) {
  const { search, setSearch, saveTheme } = useSalon()
  const [searchFocused, setSearchFocused] = useState(false)

  return (
    <header className="pwa-safe-header sticky top-0 z-30 border-b border-border bg-background/80 px-4 py-3 backdrop-blur-sm lg:flex lg:h-16 lg:items-center lg:justify-between lg:gap-4 lg:px-6 lg:py-0">
      <div className="flex min-w-0 items-center gap-2">
        <button
          type="button"
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-border bg-secondary text-foreground lg:hidden"
          aria-label="Abrir menu"
          onClick={onOpenMenu}
        >
          <Menu className="h-4 w-4" />
        </button>
        <h1 className="min-w-0 flex-1 truncate text-lg font-semibold text-foreground lg:flex-none lg:shrink-0 lg:text-xl">{sectionTitles[activeSection]}</h1>
      </div>

      <div className="mt-3 flex min-w-0 items-center gap-2 lg:mt-0">
        <div className={cn("relative flex min-w-0 flex-1 items-center transition-all duration-300 lg:flex-none", searchFocused ? "lg:w-80" : "lg:w-64")}>
          <Search className="absolute left-3 w-4 h-4 text-muted-foreground pointer-events-none" />
          <input
            type="text"
            placeholder={searchPlaceholders[activeSection]}
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            onFocus={() => setSearchFocused(true)}
            onBlur={() => setSearchFocused(false)}
            className="w-full h-9 pl-9 pr-4 rounded-lg bg-secondary border border-border text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-ring/20 focus:border-accent transition-all duration-200"
          />
        </div>
        <NotificationsButton />
        <ThemeToggle
          persist="account"
          onPersist={(theme) => {
            void saveTheme(theme).catch((error: unknown) => {
              toast.error(error instanceof Error ? error.message : "Não foi possível salvar o tema.")
            })
          }}
        />
        <SignOutButton />
      </div>
    </header>
  )
}

function HeaderIconButton({
  label,
  onClick,
  children,
}: {
  label: string
  onClick: () => void
  children: ReactNode
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={onClick}
      className="relative flex h-9 w-9 items-center justify-center rounded-lg border border-border bg-secondary text-foreground hover:border-accent/50"
    >
      {children}
    </button>
  )
}

function SignOutButton() {
  const [open, setOpen] = useState(false)

  return (
    <>
      <HeaderIconButton label="Sair" onClick={() => setOpen(true)}>
        <LogOut className="w-4 h-4" />
      </HeaderIconButton>
      <SignOutDialog open={open} onOpenChange={setOpen} />
    </>
  )
}

function NotificationsButton() {
  const { payments, expenses, clients, products, productSales } = useSalon()
  const [open, setOpen] = useState(false)
  const [seenAt, setSeenAt] = useState("")
  const panelRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    setSeenAt(localStorage.getItem(SEEN_KEY) || "")
  }, [])

  const notes = useMemo(() => {
    const paymentNotes = payments.map((payment) => {
      const client = clients.find((item) => item.id === payment.client_id)
      return {
        id: `payment-${payment.id}`,
        at: payment.created_at,
        title: `${client?.name || "Cliente"} pagou ${formatBRL(payment.amount)}`,
        detail: `${payment.service_name} · ${formatShortDate(payment.paid_at)}`,
      }
    })
    const expenseNotes = expenses.map((expense) => ({
      id: `expense-${expense.id}`,
      at: expense.created_at,
      title: `Gasto de ${formatBRL(expense.amount)}`,
      detail: `${expense.name} · ${formatShortDate(expense.spent_at)}`,
    }))
    const saleNotes = productSales.map((sale) => {
      const product = products.find((item) => item.id === sale.product_id)
      return {
        id: `sale-${sale.id}`,
        at: sale.created_at,
        title: `${product?.name || "Produto"} vendeu ${formatBRL(saleTotal(sale))}`,
        detail: `${sale.quantity} un. · ${formatShortDate(sale.sold_at)}`,
      }
    })
    const sorted = [...paymentNotes, ...expenseNotes, ...saleNotes].sort((a, b) => b.at.localeCompare(a.at)).slice(0, 12)
    if (sorted.length < 4) return sorted
    const groups = [
      { id: "payments", title: `${paymentNotes.length} pagamentos recentes`, detail: paymentNotes[0]?.title || "", items: paymentNotes },
      { id: "expenses", title: `${expenseNotes.length} gastos recentes`, detail: expenseNotes[0]?.title || "", items: expenseNotes },
      { id: "sales", title: `${saleNotes.length} vendas recentes`, detail: saleNotes[0]?.title || "", items: saleNotes },
    ].filter((group) => group.items.length > 1)
    if (groups.length === 0) return sorted
    const groupedIds = new Set(groups.flatMap((group) => group.items.map((item) => item.id)))
    return [
      ...groups.map((group) => ({ id: group.id, at: group.items[0].at, title: group.title, detail: group.detail })),
      ...sorted.filter((note) => !groupedIds.has(note.id)),
    ].slice(0, 12)
  }, [clients, expenses, payments, productSales, products])

  const unread = notes.filter((note) => !seenAt || note.at > seenAt).length

  useEffect(() => {
    if (!open) return
    const now = new Date().toISOString()
    localStorage.setItem(SEEN_KEY, now)
    setSeenAt(now)
    function onPointerDown(event: MouseEvent) {
      if (!panelRef.current?.contains(event.target as Node)) setOpen(false)
    }
    document.addEventListener("mousedown", onPointerDown)
    return () => document.removeEventListener("mousedown", onPointerDown)
  }, [open])

  return (
    <div className="relative" ref={panelRef}>
      <HeaderIconButton label="Notificações" onClick={() => setOpen((value) => !value)}>
        <Bell className="w-4 h-4" />
        {unread > 0 ? (
          <span className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-destructive px-1 text-[10px] font-semibold text-destructive-foreground">
            {unread > 9 ? "9+" : unread}
          </span>
        ) : null}
      </HeaderIconButton>
      {open ? (
        <div className="absolute right-0 top-11 z-40 max-h-96 w-[min(20rem,calc(100vw-2rem))] overflow-auto rounded-xl border border-border bg-popover p-2 shadow-lg">
          <p className="px-2 py-1.5 text-sm font-medium text-foreground">Notificações</p>
          {notes.length === 0 ? (
            <p className="px-2 py-3 text-sm text-muted-foreground">Nenhum pagamento ou gasto ainda.</p>
          ) : (
            notes.map((note) => (
              <div key={note.id} className="rounded-lg px-2 py-2 hover:bg-secondary">
                <p className="text-sm text-foreground">{note.title}</p>
                <p className="text-xs text-muted-foreground">{note.detail}</p>
              </div>
            ))
          )}
        </div>
      ) : null}
    </div>
  )
}

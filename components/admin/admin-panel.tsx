"use client"

import { CurrencyValue } from "@/components/currency-value"

import { useEffect, useRef, useState } from "react"
import { useRouter } from "next/navigation"
import dynamic from "next/dynamic"
import { eachDayOfInterval, format } from "date-fns"
import { ptBR } from "date-fns/locale"
import { Area, AreaChart, CartesianGrid, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts"
import { Bell, ChevronDown, CreditCard, Crown, Gem, Gift, LayoutDashboard, LogOut, Megaphone, Menu, ScrollText, Search, Settings, SlidersHorizontal, Sprout, Store, Users, Wallet, X } from "lucide-react"
import { BrandLogo } from "@/components/brand-logo"
import { PrivacyLink } from "@/components/legal/privacy-link"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { PasswordInput } from "@/components/ui/password-input"
import { AdminProfilePhoto } from "@/components/admin/admin-profile-photo"
import { Label } from "@/components/ui/label"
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
import { adminCall, clearAdminToken } from "@/lib/admin"
import { createClient } from "@/lib/supabase/client"
import { getSupabaseEnv } from "@/lib/supabase/env"
import { adminPageHref, parseAdminPage, type AdminPageId } from "@/lib/admin-page"
import { ActivityNotices, type ActivityNotice } from "@/components/activity-notices"
import { DonutChart } from "@/components/dashboard/donut-chart"
import { DateInput } from "@/components/salon/date-input"
import { windowAround } from "@/lib/booking"
import { formatBRL, formatShortDate, initials, maskPhone, parseISODate, textIncludes, toISODate, whatsappHref } from "@/lib/format"
import { parseCatalog, type CatalogPlan } from "@/lib/plan-access"
import { asTrafficId } from "@/lib/traffic"
import { ThemeToggle } from "@/components/theme-toggle"
import { cn } from "@/lib/utils"
import { InstallSalonizaButton } from "@/components/pwa/install-saloniza"

function AdminSectionLoading() {
  return <p className="text-sm text-muted-foreground" role="status">Carregando...</p>
}

const AdminEventsPage = dynamic(() => import("@/components/admin/admin-events").then(m => m.AdminEventsPage), { loading: AdminSectionLoading })
const AdminSecurity = dynamic(() => import("@/components/admin/admin-security").then(m => m.AdminSecurity), { loading: AdminSectionLoading })
const AdminFinancePage = dynamic(() => import("@/components/admin/admin-finance").then(m => m.AdminFinancePage), { loading: AdminSectionLoading })
const AdminReferralsPage = dynamic(() => import("@/components/admin/admin-referrals").then(m => m.AdminReferralsPage), { loading: AdminSectionLoading })
const AdminLeadsPage = dynamic(() => import("@/components/admin/admin-leads").then(m => m.AdminLeadsPage), { loading: AdminSectionLoading })
const AdminTrafficPage = dynamic(() => import("@/components/admin/admin-traffic").then(m => m.AdminTrafficPage), { loading: AdminSectionLoading })

type PageId = AdminPageId
type RangeId = "today" | "week" | "month" | "days90" | "custom"

type DashboardData = {
  totals: { plan_id: string; plan_name: string; amount: number }[]
  total: number
  payments: { id: string; salon_name: string; plan_name: string; amount: number; paid_at: string }[]
  company_count: number
  company_value: number
}

type Company = {
  demo_plan?: string | null
  id: string
  name: string
  email: string
  logo_url: string | null
  cover_url: string | null
  whatsapp: string | null
  subscription_plan: string
  account_active: boolean
  subscription_active: boolean
  trial_ends_at: string | null
  trial_plan: string | null
}

type Feature = { id: string; label: string }

const NOTICE_MS = 40_000

const searchPlaceholders: Record<PageId, string> = {
  home: "Buscar pagamentos...",
  finance: "Buscar lançamentos...",
  traffic: "Buscar redes e gastos...",
  leads: "Buscar leads...",
  companies: "Buscar empresas...",
  subscriptions: "Buscar empresas...",
  referrals: "Buscar indicações...",
  plans: "Buscar planos e funções...",
  settings: "Buscar configurações...",
  events: "Buscar eventos...",
}

type PayNotice = {
  id: string
  salon_name: string
  plan_name: string
  amount: number
  created_at: string
  paid_at?: string
  whatsapp?: string | null
}

type AdminFeedItem = ActivityNotice & { at: string; paidAt: string }

function paymentFeed(row: PayNotice): AdminFeedItem {
  const phone = row.whatsapp ? maskPhone(String(row.whatsapp)) : "Sem WhatsApp"
  const value = formatBRL(Number(row.amount) || 0)
  const when = formatShortDate(String(row.paid_at || row.created_at).slice(0, 10))
  return {
    id: row.id,
    at: row.created_at,
    paidAt: String(row.paid_at || row.created_at).slice(0, 10),
    title: "Novo pagamento",
    detail: `${row.salon_name} · ${phone} · ${value}`,
    lines: [row.salon_name, phone, `${row.plan_name} · ${value}`, when],
  }
}

const pages: { id: PageId; label: string; icon: typeof LayoutDashboard }[] = [
  { id: "home", label: "Início", icon: LayoutDashboard },
  { id: "finance", label: "Finanças", icon: Wallet },
  { id: "traffic", label: "Tráfego", icon: Megaphone },
  { id: "leads", label: "Leads", icon: Users },
  { id: "companies", label: "Empresas", icon: Store },
  { id: "subscriptions", label: "Assinaturas", icon: CreditCard },
  { id: "referrals", label: "Indicações", icon: Gift },
  { id: "plans", label: "Planos", icon: SlidersHorizontal },
  { id: "settings", label: "Configurações", icon: Settings },
  { id: "events", label: "Eventos", icon: ScrollText },
]

function rangeFor(kind: RangeId, customStart: string, customEnd: string) {
  const today = new Date()
  const end = toISODate(today)
  if (kind === "today") return { start: end, end }
  if (kind === "week") {
    const start = new Date(today)
    start.setDate(start.getDate() - 6)
    return { start: toISODate(start), end }
  }
  if (kind === "month") return { start: toISODate(new Date(today.getFullYear(), today.getMonth(), 1)), end }
  if (kind === "days90") {
    const start = new Date(today)
    start.setDate(start.getDate() - 89)
    return { start: toISODate(start), end }
  }
  return { start: customStart || end, end: customEnd || end }
}

type ConfirmRequest = {
  title: string
  description: string
  confirmLabel: string
  run: () => void
}

function money(value: unknown) {
  return Number(value) || 0
}

type SpendRow = { amount: number; date: string; tag: string; traffic: string }

function spendGroup(row: SpendRow) {
  if (asTrafficId(row.traffic) !== "none") return "traffic" as const
  const tag = row.tag.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase()
  if (tag.includes("influenciador") || tag.includes("lead")) return "leads" as const
  return "finance" as const
}

function ConfirmAction({ request, onClose }: { request: ConfirmRequest | null; onClose: () => void }) {
  return (
    <AlertDialog open={request !== null} onOpenChange={(open) => { if (!open) onClose() }}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{request?.title}</AlertDialogTitle>
          <AlertDialogDescription>{request?.description}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Cancelar</AlertDialogCancel>
          <AlertDialogAction
            onClick={(event) => {
              event.preventDefault()
              request?.run()
              onClose()
            }}
          >
            {request?.confirmLabel || "Confirmar"}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}

export function AdminPanel({ initialPage }: { initialPage: PageId }) {
  const router = useRouter()
  const [ready, setReady] = useState(false)
  const [sessionUnavailable, setSessionUnavailable] = useState(false)
  const [token, setToken] = useState("")
  const [googleChallenge, setGoogleChallenge] = useState("")
  const [page, setPage] = useState<PageId>(initialPage)
  const [paymentNotices, setPaymentNotices] = useState<ActivityNotice[]>([])
  const [feed, setFeed] = useState<AdminFeedItem[]>([])
  const [paymentPulse, setPaymentPulse] = useState(0)
  const [menuOpen, setMenuOpen] = useState(false)
  const [search, setSearch] = useState("")
  const [searchFocused, setSearchFocused] = useState(false)
  const [confirmExit, setConfirmExit] = useState(false)
  const paidSince = useRef(new Date().toISOString())

  useEffect(() => {
    setPage(initialPage)
  }, [initialPage])

  useEffect(() => {
    function onPop() {
      const params = new URLSearchParams(window.location.search)
      setPage(parseAdminPage(params.get("secao")))
    }
    window.addEventListener("popstate", onPop)
    return () => window.removeEventListener("popstate", onPop)
  }, [])

  function openPage(next: PageId, options?: { keepSearch?: boolean }) {
    setMenuOpen(false)
    if (!options?.keepSearch) setSearch("")
    setPage(next)
    const href = adminPageHref(next)
    const current = `${window.location.pathname}${window.location.search}`
    if (current !== href) router.push(href)
  }

  useEffect(() => {
    clearAdminToken()
    let active = true
    fetch("/api/admin/session", { cache: "no-store", credentials: "same-origin" })
      .then((response) => {
        if (!response.ok) throw new Error("Sessão indisponível.")
        return response.json()
      })
      .then(async (data: { authenticated?: boolean }) => {
        if (!active) return
        if (data.authenticated) {
          setToken("session")
          setReady(true)
          return
        }
        const google = await fetch("/api/admin/google", {
          method: "POST",
          credentials: "same-origin",
          headers: { "content-type": "application/json" },
          body: "{}",
        })
        const payload = await google.json().catch(() => ({})) as { ok?: boolean; challenge?: string; error?: string }
        if (!active) return
        if (google.status >= 500) throw new Error("Sessão indisponível.")
        if (payload.challenge) setGoogleChallenge(payload.challenge)
        if (payload.error) toast.error(payload.error)
        setToken(payload.ok ? "session" : "")
        setReady(true)
      })
      .catch(() => {
        if (!active) return
        setToken("")
        setSessionUnavailable(true)
        setReady(true)
      })
    return () => {
      active = false
    }
  }, [])

  useEffect(() => {
    if (!token) return
    let last = 0
    function activity(event: Event) {
      if (!event.isTrusted || document.hidden || Date.now() - last < 15000) return
      last = Date.now()
      void fetch("/api/admin/session", { method: "PATCH" }).then(r => {
        if (r.status === 401) setToken("")
        else if (!r.ok) {
          setSessionUnavailable(true)
          setToken("")
        }
      }).catch(() => {
        setSessionUnavailable(true)
        setToken("")
      })
    }
    function restore(event: PageTransitionEvent) {
      if (event.persisted) window.location.reload()
    }
    const events = ["pointerdown", "keydown", "wheel", "touchmove"]
    events.forEach(name => window.addEventListener(name, activity, { passive: true }))
    window.addEventListener("pageshow", restore)
    return () => {
      events.forEach(name => window.removeEventListener(name, activity))
      window.removeEventListener("pageshow", restore)
    }
  }, [token])

  function signOut() {
    setToken("")
    clearAdminToken()
    setFeed([])
    setPaymentNotices([])
    void fetch("/api/admin/session", { method: "DELETE", credentials: "same-origin" })
      .then(r => { if (!r.ok) throw new Error() })
      .catch(() => toast.error("Não foi possível confirmar a saída. Reconecte e tente novamente."))
  }

  useEffect(() => {
    if (!token) return
    paidSince.current = new Date().toISOString()
    let stopped = false
    function remember(rows: PayNotice[], popup: boolean) {
      const incoming = rows.map(paymentFeed)
      setFeed((current) => {
        const known = new Map(current.map((item) => [item.id, item]))
        for (const item of incoming) known.set(item.id, item)
        return [...known.values()].sort((a, b) => b.paidAt.localeCompare(a.paidAt) || b.at.localeCompare(a.at)).slice(0, 12)
      })
      if (!popup || incoming.length === 0) return
      setPaymentNotices((current) => {
        const known = new Set(current.map((item) => item.id))
        return [...current, ...incoming.filter((item) => !known.has(item.id))]
      })
      for (const item of incoming) {
        window.setTimeout(() => {
          setPaymentNotices((current) => current.filter((notice) => notice.id !== item.id))
        }, NOTICE_MS)
      }
    }
    async function loadHistory() {
      try {
        const rows = await adminCall<PayNotice[]>("admin_new_payments", {
          p_token: token,
          p_after: "1970-01-01T00:00:00.000Z",
        })
        if (!stopped && Array.isArray(rows)) remember(rows, false)
      } catch (error) {
        const message = error instanceof Error ? error.message : ""
        if (!stopped && message.toLowerCase().includes("sessão")) signOut()
      }
    }
    async function lookForPayments() {
      try {
        const rows = await adminCall<PayNotice[]>("admin_new_payments", {
          p_token: token,
          p_after: paidSince.current,
        })
        if (stopped || !Array.isArray(rows) || rows.length === 0) return
        paidSince.current = rows[rows.length - 1].created_at
        remember(rows, true)
      } catch (error) {
        const message = error instanceof Error ? error.message : ""
        if (!stopped && message.toLowerCase().includes("sessão")) signOut()
      }
    }
    void loadHistory()
    const timer = window.setInterval(() => { void lookForPayments() }, 8000)
    return () => {
      stopped = true
      window.clearInterval(timer)
    }
    // The poll starts after login and stops when the token is cleared.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token])

  if (!ready) {
    return <p className="min-h-screen bg-background p-8 text-sm text-muted-foreground">Carregando o painel...</p>
  }

  if (sessionUnavailable) {
    return (
      <main className="flex min-h-dvh items-center justify-center bg-background p-6 text-foreground">
        <section className="w-full max-w-sm space-y-4 rounded-xl border border-border bg-card p-6" role="alert">
          <h1 className="text-lg font-semibold">Não foi possível confirmar sua sessão</h1>
          <p className="text-sm text-muted-foreground">Verifique sua conexão e tente novamente. Seu login não foi encerrado por esta falha.</p>
          <Button className="w-full" onClick={() => window.location.reload()}>Tentar novamente</Button>
        </section>
      </main>
    )
  }

  if (!token) {
    return <AdminLogin onSuccess={setToken} initialChallenge={googleChallenge} />
  }

  return (
    <div className="flex min-h-screen bg-background text-foreground">
      {menuOpen ? (
        <button
          type="button"
          className="fixed inset-0 z-30 bg-black/50 lg:hidden"
          aria-label="Fechar menu"
          onClick={() => setMenuOpen(false)}
        />
      ) : null}
      <aside
        className={cn(
          "pwa-safe-sidebar fixed left-0 top-0 z-40 flex h-dvh w-[260px] flex-col border-r border-sidebar-border bg-sidebar transition-transform duration-300 lg:h-screen lg:translate-x-0",
          menuOpen ? "translate-x-0" : "-translate-x-full",
        )}
      >
        <div className="flex h-16 items-center gap-3 border-b border-sidebar-border px-4">
          <AdminProfilePhoto />
          <div className="min-w-0 flex-1">
            <BrandLogo className="h-8" />
          </div>
          <button
            type="button"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-sidebar-foreground hover:bg-sidebar-accent/50 lg:hidden"
            aria-label="Fechar menu"
            onClick={() => setMenuOpen(false)}
          >
            <X className="h-5 w-5" />
          </button>
        </div>
        <nav className="flex-1 space-y-1 overflow-y-auto p-3">
          {pages.map((item) => {
            const Icon = item.icon
            const active = page === item.id
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => openPage(item.id)}
                className={cn(
                  "flex w-full items-center gap-3 rounded-lg px-3 py-2 text-sm",
                  active ? "bg-sidebar-accent text-sidebar-accent-foreground" : "text-sidebar-foreground hover:bg-sidebar-accent/50",
                )}
              >
                <Icon className="h-4 w-4" />
                {item.label}
              </button>
            )
          })}
        </nav>
        <div className="border-t border-sidebar-border p-3">
          <InstallSalonizaButton app="admin" className="mb-3 w-full" />
          <Button type="button" variant="outline" className="w-full" onClick={() => setConfirmExit(true)}>
            <LogOut className="h-4 w-4" />
            Sair
          </Button>
          <PrivacyLink className="mt-3 block text-center text-xs" />
        </div>
      </aside>
      <div className="flex min-w-0 flex-1 flex-col lg:ml-[260px]">
        <header className="pwa-safe-header sticky top-0 z-30 border-b border-border bg-background/80 px-4 py-3 backdrop-blur-sm lg:flex lg:h-16 lg:items-center lg:justify-between lg:gap-4 lg:px-6 lg:py-0">
          <div className="flex min-w-0 items-center gap-2">
            <button
              type="button"
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-border bg-secondary text-foreground lg:hidden"
              aria-label="Abrir menu"
              onClick={() => setMenuOpen(true)}
            >
              <Menu className="h-4 w-4" />
            </button>
            <h1 className="min-w-0 flex-1 truncate text-lg font-semibold text-foreground lg:flex-none lg:shrink-0 lg:text-xl">
              {pages.find((item) => item.id === page)?.label}
            </h1>
          </div>
          <div className="mt-3 flex min-w-0 items-center gap-2 lg:mt-0">
            <div className={cn("relative flex min-w-0 flex-1 items-center transition-all duration-300 lg:flex-none", searchFocused ? "lg:w-80" : "lg:w-64")}>
              <Search className="pointer-events-none absolute left-3 h-4 w-4 text-muted-foreground" />
              <input
                type="text"
                placeholder={searchPlaceholders[page]}
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                onFocus={() => setSearchFocused(true)}
                onBlur={() => setSearchFocused(false)}
                className="h-9 w-full rounded-lg border border-border bg-secondary pl-9 pr-4 text-sm text-foreground placeholder:text-muted-foreground focus:border-accent focus:outline-none focus:ring-2 focus:ring-ring/20"
              />
            </div>
            <AdminNotifications
              items={feed}
              onOpen={(item) => {
                setSearch(item.lines?.[0] || "")
                openPage("home", { keepSearch: true })
                setPaymentPulse((value) => value + 1)
              }}
            />
            <AdminProfilePhoto />
            <ThemeToggle persist="admin" />
            <button
              type="button"
              aria-label="Sair"
              title="Sair"
              onClick={() => setConfirmExit(true)}
              className="relative flex h-9 w-9 items-center justify-center rounded-lg border border-border bg-secondary text-foreground hover:border-accent/50"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </header>
        <main key={page} className="area-enter min-w-0 flex-1 p-4 lg:p-6">
        {page === "home" ? <DashboardPage token={token} onExpired={signOut} pulse={paymentPulse} query={search} /> : null}
        {page === "finance" ? <AdminFinancePage token={token} onExpired={signOut} query={search} /> : null}
        {page === "traffic" ? <AdminTrafficPage token={token} onExpired={signOut} query={search} /> : null}
        {page === "leads" ? <AdminLeadsPage token={token} onExpired={signOut} query={search} /> : null}
        {page === "companies" ? <CompaniesPage token={token} onExpired={signOut} query={search} /> : null}
        {page === "subscriptions" ? <SubscriptionsPage token={token} onExpired={signOut} query={search} /> : null}
        {page === "referrals" ? <AdminReferralsPage token={token} onExpired={signOut} query={search} /> : null}
        {page === "plans" ? <PlansPage token={token} onExpired={signOut} query={search} /> : null}
        {page === "settings" ? <SettingsPage token={token} onExpired={signOut} query={search} /> : null}
        {page === "events" ? <AdminEventsPage token={token} onExpired={signOut} /> : null}
        </main>
      </div>
      <ActivityNotices
        notices={paymentNotices}
        onOpen={(id) => {
          const notice = paymentNotices.find((item) => item.id === id)
          setPaymentNotices((current) => current.filter((item) => item.id !== id))
          if (notice?.lines?.[0]) setSearch(notice.lines[0])
          openPage("home", { keepSearch: true })
          setPaymentPulse((value) => value + 1)
        }}
        onDismiss={(id) => setPaymentNotices((current) => current.filter((item) => item.id !== id))}
      />
      <AlertDialog open={confirmExit} onOpenChange={setConfirmExit}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Sair do painel?</AlertDialogTitle>
            <AlertDialogDescription>Tem certeza que deseja sair? Você volta para a tela de entrada.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction onClick={(event) => { event.preventDefault(); setConfirmExit(false); signOut() }}>Sair</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}

function AdminNotifications({
  items,
  onOpen,
}: {
  items: AdminFeedItem[]
  onOpen: (item: AdminFeedItem) => void
}) {
  const [open, setOpen] = useState(false)
  const [seenAt, setSeenAt] = useState("")
  const panelRef = useRef<HTMLDivElement>(null)
  const unread = items.filter((item) => !seenAt || item.at > seenAt).length

  useEffect(() => {
    setSeenAt("")
  }, [])

  useEffect(() => {
    if (!open) return
    const now = new Date().toISOString()
    setSeenAt(now)
    function onPointerDown(event: MouseEvent) {
      if (!panelRef.current?.contains(event.target as Node)) setOpen(false)
    }
    document.addEventListener("mousedown", onPointerDown)
    return () => document.removeEventListener("mousedown", onPointerDown)
  }, [open])

  return (
    <div className="relative" ref={panelRef}>
      <button
        type="button"
        aria-label="Notificações"
        title="Notificações"
        onClick={() => setOpen((value) => !value)}
        className="relative flex h-9 w-9 items-center justify-center rounded-lg border border-border bg-secondary text-foreground hover:border-accent/50"
      >
        <Bell className="h-4 w-4" />
        {unread > 0 ? (
          <span className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-destructive px-1 text-[10px] font-semibold text-destructive-foreground">
            {unread > 9 ? "9+" : unread}
          </span>
        ) : null}
      </button>
      {open ? (
        <div className="absolute right-0 top-11 z-40 max-h-96 w-[min(20rem,calc(100vw-2rem))] overflow-auto rounded-xl border border-border bg-popover p-2 shadow-lg">
          <p className="px-2 py-1.5 text-sm font-medium text-foreground">Notificações</p>
          {items.length === 0 ? (
            <p className="px-2 py-3 text-sm text-muted-foreground">Nenhum pagamento ainda.</p>
          ) : (
            items.map((item) => (
              <button
                key={item.id}
                type="button"
                className="block w-full rounded-lg px-2 py-2 text-left hover:bg-secondary"
                onClick={() => {
                  setOpen(false)
                  onOpen(item)
                }}
              >
                <p className="text-sm text-foreground">{item.lines?.[0] || item.title} · {item.lines?.[2]}</p>
                <p className="text-xs text-muted-foreground">{item.lines?.[1]} · {item.lines?.[3]}</p>
              </button>
            ))
          )}
        </div>
      ) : null}
    </div>
  )
}

function AdminLogin({ onSuccess, initialChallenge = "" }: { onSuccess: (token: string) => void; initialChallenge?: string }) {
  const [email, setEmail] = useState("")
  const [password, setPassword] = useState("")
  const [pending, setPending] = useState(false)
  const [googlePending, setGooglePending] = useState(false)
  const [mode, setMode] = useState<"login" | "recover" | "mfa">(initialChallenge ? "mfa" : "login")
  const [challengeId, setChallengeId] = useState(initialChallenge)
  const [mfaCode, setMfaCode] = useState("")
  const [useRecovery, setUseRecovery] = useState(false)
  const [recoverySent, setRecoverySent] = useState(false)

  useEffect(() => {
    const params = new URLSearchParams(window.location.search)
    if (params.get("erro") === "google") toast.error("Não foi possível entrar com o Google.")
  }, [])

  async function onSubmit(event: React.FormEvent) {
    event.preventDefault()
    setPending(true)
    try {
      const response = await fetch("/api/admin/session", {
        method: "POST",
        credentials: "same-origin",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ email, password }),
      })
      const payload = await response.json().catch(() => ({})) as { error?: string; ok?: boolean; challenge?: string }
      if (payload.challenge) {
        setChallengeId(payload.challenge)
        setMfaCode("")
        setUseRecovery(false)
        setMode("mfa")
        return
      }
      if (!response.ok || !payload.ok) throw new Error(payload.error || "E-mail ou senha inválidos.")
      clearAdminToken()
      onSuccess("session")
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Não foi possível entrar.")
    } finally {
      setPending(false)
    }
  }

  async function onMfa(event: React.FormEvent) {
    event.preventDefault()
    setPending(true)
    try {
      const response = await fetch("/api/admin/mfa", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          action: useRecovery ? "recover" : "verify",
          challengeId,
          code: mfaCode,
        }),
      })
      const payload = await response.json().catch(() => ({})) as { error?: string; ok?: boolean }
      if (!response.ok || !payload.ok) throw new Error(payload.error || "Código inválido.")
      clearAdminToken()
      onSuccess("session")
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Não foi possível confirmar o código.")
    } finally {
      setPending(false)
    }
  }

  async function onGoogle() {
    if (!getSupabaseEnv()) {
      toast.error("Preencha o .env.local com a URL e a chave do Supabase.")
      return
    }
    setGooglePending(true)
    try {
      const supabase = createClient("adminGoogle")
      const { error } = await supabase.auth.signInWithOAuth({
        provider: "google",
        options: { redirectTo: `${window.location.origin}/auth/callback?next=${encodeURIComponent("/admin")}` },
      })
      if (error) throw error
    } catch (error) {
      const message = error instanceof Error ? error.message : "Não foi possível entrar com o Google."
      toast.error(message)
      setGooglePending(false)
    }
  }

  async function onRecover(event: React.FormEvent) {
    event.preventDefault()
    if (!getSupabaseEnv()) {
      toast.error("Preencha o .env.local com a URL e a chave do Supabase.")
      return
    }
    const trimmedEmail = email.trim()
    if (!trimmedEmail.includes("@")) {
      toast.error("Informe o e-mail do administrador.")
      return
    }
    setPending(true)
    try {
      await adminCall("admin_prepare_recovery", { p_email: trimmedEmail })
      const supabase = createClient("recovery")
      const { error } = await supabase.auth.resetPasswordForEmail(trimmedEmail, {
        redirectTo: `${window.location.origin}/auth/callback?next=/admin/redefinir-senha`,
      })
      if (error) throw error
      setRecoverySent(true)
    } catch (error) {
      const message = error instanceof Error ? error.message : ""
      const undeliverable = /invalid|não recebe|unable to send/i.test(message)
      toast.error(undeliverable
        ? "Esse endereço ainda não recebe e-mail. O link sai quando a caixa estiver ligada, ou quando o administrador usar um e-mail que já abre."
        : message || "Não foi possível enviar o e-mail agora.")
    } finally {
      setPending(false)
    }
  }

  return (
    <div className="relative flex min-h-screen items-center justify-center bg-background p-4 sm:p-6">
      <div className="absolute right-4 top-4">
        <ThemeToggle />
      </div>
      <div className="flex w-full max-w-md flex-col items-center gap-4">
      <form method="post" onSubmit={mode === "recover" ? onRecover : mode === "mfa" ? onMfa : onSubmit} className="w-full space-y-5 salon-surface p-5 sm:p-6">
        <div className="flex flex-col items-start gap-4">
          <AdminProfilePhoto className="h-14 w-14" />
          <BrandLogo className="h-10" />
          <h1 className="mt-4 text-2xl font-semibold">{mode === "recover" ? "Recuperar senha" : mode === "mfa" ? "Segundo fator" : "Entrar como administrador"}</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            {mode === "recover"
              ? "A senha do painel só muda depois que você abrir o link enviado ao e-mail do administrador."
              : mode === "mfa"
                ? "Digite o código do aplicativo. A sessão do painel só abre depois dessa confirmação."
                : "Este acesso é separado do login dos salões."}
          </p>
        </div>
        {mode === "mfa" ? (
          <>
            <div className="space-y-2">
              <Label htmlFor="admin-mfa">{useRecovery ? "Código de recuperação" : "Código de 6 dígitos"}</Label>
              <Input id="admin-mfa" inputMode={useRecovery ? "text" : "numeric"} autoComplete="one-time-code" value={mfaCode} onChange={(event) => setMfaCode(event.target.value)} required />
            </div>
            <button type="button" className="text-sm text-muted-foreground hover:text-foreground" onClick={() => setUseRecovery((value) => !value)}>
              {useRecovery ? "Usar o aplicativo" : "Perdi o celular"}
            </button>
            <Button type="submit" className="w-full" disabled={pending}>{pending ? "Aguarde..." : "Confirmar"}</Button>
          </>
        ) : mode === "recover" && recoverySent ? (
          <p className="text-sm text-muted-foreground">Se esse e-mail for o do administrador, enviamos um link. A senha só muda depois que você abrir essa mensagem.</p>
        ) : (
          <>
            <div className="space-y-2">
              <Label htmlFor="admin-email">E-mail</Label>
              <Input id="admin-email" type="email" autoComplete="username" value={email} onChange={(event) => setEmail(event.target.value)} required />
            </div>
            {mode === "login" ? (
              <>
                <div className="space-y-2">
                  <Label htmlFor="admin-password">Senha</Label>
                  <PasswordInput id="admin-password" autoComplete="current-password" value={password} onChange={(event) => setPassword(event.target.value)} required />
                </div>
                <button
                  type="button"
                  className="text-sm text-muted-foreground hover:text-foreground"
                  onClick={() => {
                    setRecoverySent(false)
                    setMode("recover")
                  }}
                >
                  Esqueci a senha
                </button>
              </>
            ) : null}
            <Button type="submit" className="w-full" disabled={pending || googlePending}>
              {pending ? "Aguarde..." : mode === "recover" ? "Enviar link" : "Entrar"}
            </Button>
            {mode === "login" ? (
              <Button type="button" variant="outline" className="w-full" disabled={googlePending || pending} onClick={() => void onGoogle()}>
                <AdminGoogleMark />
                {googlePending ? "Abrindo o Google..." : "Continuar com o Google"}
              </Button>
            ) : null}
          </>
        )}
        {mode === "recover" || mode === "mfa" ? (
          <button
            type="button"
            className="text-sm text-muted-foreground hover:text-foreground"
            onClick={() => {
              setRecoverySent(false)
              setMode("login")
              setChallengeId("")
            }}
          >
            Voltar ao login
          </button>
        ) : null}
      </form>
      <InstallSalonizaButton app="admin" className="w-full" />
      <PrivacyLink />
      </div>
    </div>
  )
}

function AdminGoogleMark() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className="size-4">
      <path fill="#4285F4" d="M23.49 12.27c0-.79-.07-1.54-.2-2.27H12v4.3h6.46a5.52 5.52 0 0 1-2.4 3.62v3h3.88c2.27-2.09 3.55-5.17 3.55-8.65Z" />
      <path fill="#34A853" d="M12 24c3.24 0 5.96-1.07 7.95-2.91l-3.88-3c-1.08.72-2.45 1.15-4.07 1.15-3.13 0-5.78-2.11-6.73-4.95H1.26v3.09A12 12 0 0 0 12 24Z" />
      <path fill="#FBBC05" d="M5.27 14.29A7.2 7.2 0 0 1 4.89 12c0-.79.14-1.56.38-2.29V6.62H1.26a12 12 0 0 0 0 10.76l4.01-3.09Z" />
      <path fill="#EA4335" d="M12 4.77c1.76 0 3.34.61 4.59 1.8l3.44-3.44C17.95 1.14 15.24 0 12 0A12 12 0 0 0 1.26 6.62l4.01 3.09C6.22 6.88 8.87 4.77 12 4.77Z" />
    </svg>
  )
}

function useExpired(onExpired: () => void) {
  return (error: unknown) => {
    const message = error instanceof Error ? error.message : "Não foi possível concluir."
    if (message.toLowerCase().includes("sessão")) {
      onExpired()
      toast.error("A sessão do painel expirou. Entre novamente.")
      return
    }
    toast.error(message)
  }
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

function DashboardPage({ token, onExpired, pulse, query }: { token: string; onExpired: () => void; pulse: number; query: string }) {
  const fail = useExpired(onExpired)
  const [kind, setKind] = useState<RangeId>("month")
  const [customStart, setCustomStart] = useState(toISODate(new Date()))
  const [customEnd, setCustomEnd] = useState(toISODate(new Date()))
  const [valueKind, setValueKind] = useState<RangeId | "all">("month")
  const [valueStart, setValueStart] = useState(toISODate(new Date()))
  const [valueEnd, setValueEnd] = useState(toISODate(new Date()))
  const [companyValue, setCompanyValue] = useState(0)
  const [valueLoading, setValueLoading] = useState(true)
  const [data, setData] = useState<DashboardData | null>(null)
  const [span, setSpan] = useState<{ start: string; end: string } | null>(null)
  const [loading, setLoading] = useState(true)
  const [chartDay, setChartDay] = useState<string | null>(null)
  const [paymentDay, setPaymentDay] = useState<string | null>(null)
  const [expenses, setExpenses] = useState<SpendRow[]>([])
  const dashboardInFlight = useRef(new Map<string, Promise<DashboardData>>())

  // The two initial cards use the same range. Share only in-flight reads,
  // never cache administrative data persistently or across sessions.
  function requestDashboard(range: { start: string; end: string }) {
    const key = `${token}:${range.start}:${range.end}`
    const existing = dashboardInFlight.current.get(key)
    if (existing) return existing
    const pending = adminCall<DashboardData>("admin_dashboard", {
      p_token: token,
      p_start: range.start,
      p_end: range.end,
    })
    dashboardInFlight.current.set(key, pending)
    const clear = () => {
      if (dashboardInFlight.current.get(key) === pending) dashboardInFlight.current.delete(key)
    }
    void pending.then(clear, clear)
    return pending
  }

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

  async function load(nextKind = kind, start = customStart, end = customEnd) {
    const range = rangeFor(nextKind, start, end)
    setSpan(range)
    setLoading(true)
    try {
      const [result, finance] = await Promise.all([
        requestDashboard(range),
        adminCall<{ expenses?: Array<{ amount: number; spent_at: string; tag?: string; traffic?: string }> }>("admin_platform_finance", {
          p_token: token,
          p_start: range.start,
          p_end: range.end,
        }),
      ])
      setData({
        totals: Array.isArray(result?.totals) ? result.totals.map((item) => ({ ...item, amount: money(item.amount) })) : [],
        total: money(result?.total),
        payments: Array.isArray(result?.payments) ? result.payments.map((item) => ({ ...item, amount: money(item.amount) })) : [],
        company_count: Number(result?.company_count) || 0,
        company_value: money(result?.company_value),
      })
      setExpenses(
        (finance?.expenses || [])
          .map((item) => ({
            amount: money(item.amount),
            date: String(item.spent_at).slice(0, 10),
            tag: item.tag || "",
            traffic: item.traffic || "none",
          }))
          .filter((item) => item.date >= range.start && item.date <= range.end),
      )
    } catch (error) {
      fail(error)
    } finally {
      setLoading(false)
    }
  }

  async function loadCompanyValue(next = valueKind, start = valueStart, end = valueEnd) {
    const range = next === "all" ? { start: "2000-01-01", end: "2100-12-31" } : rangeFor(next, start, end)
    setValueLoading(true)
    try {
      const result = await requestDashboard(range)
      setCompanyValue(next === "all" ? money(result?.company_value) : money(result?.total))
    } catch (error) {
      fail(error)
    } finally {
      setValueLoading(false)
    }
  }

  useEffect(() => {
    setKind("month")
    void load("month", customStart, customEnd)
    // The first view is the current month. A payment notice reloads this month.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token, pulse])

  useEffect(() => {
    if (valueKind === "custom") return
    void loadCompanyValue(valueKind)
    // The card period is independent from the chart period.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token, valueKind])

  const filters: { id: RangeId; label: string }[] = [
    { id: "today", label: "Hoje" },
    { id: "week", label: "Última semana" },
    { id: "month", label: "Este mês" },
    { id: "days90", label: "Últimos 90 dias" },
    { id: "custom", label: "Personalizado" },
  ]
  const payments = data?.payments || []
  const spend = expenses.reduce(
    (total, row) => {
      const group = spendGroup(row)
      total[group] += row.amount
      total.all += row.amount
      return total
    },
    { traffic: 0, finance: 0, leads: 0, all: 0 },
  )
  const chartData = span && span.start <= span.end
    ? eachDayOfInterval({
        start: new Date(`${span.start}T12:00:00`),
        end: new Date(`${span.end}T12:00:00`),
      }).map((day) => {
        const iso = toISODate(day)
        return {
          iso,
          label: format(day, "dd/MM", { locale: ptBR }),
          entradas: payments
            .filter((payment) => String(payment.paid_at).slice(0, 10) === iso)
            .reduce((total, payment) => total + payment.amount, 0),
          gastos: expenses
            .filter((row) => row.date === iso)
            .reduce((total, row) => total + row.amount, 0),
        }
      })
    : []
  const chartWindow = windowAround(chartData, chartDay)
  const visibleChart = chartWindow.rows
  const recentPayments = [...payments]
    .filter((payment) => textIncludes(query, payment.salon_name, payment.plan_name, formatBRL(payment.amount)))
    .sort((a, b) => String(b.paid_at).localeCompare(String(a.paid_at)))
  const dayPayments = paymentDay
    ? recentPayments.filter((payment) => String(payment.paid_at).slice(0, 10) === paymentDay)
    : []
  const planColors = ["var(--chart-1)", "var(--chart-2)", "var(--chart-3)", "var(--chart-4)", "var(--chart-5)"]

  function paymentRow(payment: (typeof recentPayments)[number]) {
    return (
      <div key={payment.id} className="flex items-center justify-between gap-4 rounded-lg px-3 py-2 text-sm">
        <div>
          <p className="font-medium">{payment.salon_name}</p>
          <p className="text-muted-foreground">{payment.plan_name} · {formatShortDate(String(payment.paid_at).slice(0, 10))}</p>
        </div>
        <p className="font-semibold">{formatBRL(payment.amount)}</p>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold">Entradas de assinatura</h1>
        <p className="mt-1 text-sm text-muted-foreground">Valores pagos pelos salões, separados por plano.</p>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <article className="salon-surface p-5">
          <p className="text-sm text-muted-foreground">Empresas cadastradas</p>
          <p className="mt-2 text-2xl font-semibold">{loading && !data ? "..." : data?.company_count || 0}</p>
          <p className="mt-1 text-xs text-muted-foreground">Quantas empresas existem agora na plataforma.</p>
        </article>
        <article className="salon-surface p-5">
          <p className="text-sm text-muted-foreground">Valor das empresas</p>
          <p className="mt-2 text-2xl font-semibold">{valueLoading ? "..." : <CurrencyValue amount={companyValue} />}</p>
          <p className="mt-1 text-xs text-muted-foreground">
            {valueKind === "today" ? "Pago hoje." : valueKind === "week" ? "Pago na última semana." : valueKind === "month" ? "Pago neste mês." : valueKind === "days90" ? "Pago nos últimos 90 dias." : valueKind === "custom" ? "Pago no período escolhido." : "Total já pago, em qualquer período."}
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            {([
              ["today", "Hoje"],
              ["week", "Semana"],
              ["month", "Mês"],
              ["days90", "90 dias"],
              ["all", "Tudo"],
              ["custom", "Personalizado"],
            ] as const).map(([id, label]) => (
              <Button
                key={id}
                type="button"
                size="sm"
                variant={valueKind === id ? "default" : "outline"}
                onClick={() => setValueKind(id)}
              >
                {label}
              </Button>
            ))}
          </div>
          {valueKind === "custom" ? (
            <form
              className="mt-3 flex flex-wrap items-end gap-2"
              onSubmit={(event) => {
                event.preventDefault()
                void loadCompanyValue("custom")
              }}
            >
              <div className="space-y-1">
                <Label htmlFor="value-start">De</Label>
                <DateInput id="value-start" value={valueStart} onChange={setValueStart} className="w-44" />
              </div>
              <div className="space-y-1">
                <Label htmlFor="value-end">Até</Label>
                <DateInput id="value-end" value={valueEnd} onChange={setValueEnd} className="w-44" />
              </div>
              <Button type="submit" size="sm">Aplicar</Button>
            </form>
          ) : null}
        </article>
      </div>
      <div className="flex flex-wrap gap-2">
        {filters.map((item) => (
          <Button
            key={item.id}
            type="button"
            variant={kind === item.id ? "default" : "outline"}
            onClick={() => {
              setKind(item.id)
              if (item.id !== "custom") void load(item.id)
            }}
          >
            {item.label}
          </Button>
        ))}
      </div>
      {kind === "custom" ? (
        <form
          className="flex flex-wrap items-end gap-3"
          onSubmit={(event) => {
            event.preventDefault()
            void load("custom")
          }}
        >
          <div className="space-y-2">
            <Label htmlFor="range-start">De</Label>
            <DateInput id="range-start" value={customStart} onChange={setCustomStart} className="w-48" />
          </div>
          <div className="space-y-2">
            <Label htmlFor="range-end">Até</Label>
            <DateInput id="range-end" value={customEnd} onChange={setCustomEnd} className="w-48" />
          </div>
          <Button type="submit">Aplicar</Button>
        </form>
      ) : null}
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        {(data?.totals || []).map((item) => (
          <article key={item.plan_id} className="salon-surface p-5">
            <p className="text-sm text-muted-foreground">{item.plan_name}</p>
            <p className="mt-2 text-2xl font-semibold">{formatBRL(item.amount)}</p>
          </article>
        ))}
        <article className="salon-surface p-5">
          <p className="text-sm text-muted-foreground">Total</p>
          <p className="mt-2 text-2xl font-semibold"><CurrencyValue amount={data?.total || 0} /></p>
        </article>
      </div>
      <section className="salon-surface px-5 py-4">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-sm text-muted-foreground">Gastos gerais</p>
            <p className="mt-1 text-2xl font-semibold">{loading && expenses.length === 0 && !data ? "..." : formatBRL(spend.all)}</p>
          </div>
          <ul className="flex flex-wrap gap-x-6 gap-y-1 text-sm">
            <li className="text-muted-foreground">Tráfego <span className="font-medium text-foreground">{formatBRL(spend.traffic)}</span></li>
            <li className="text-muted-foreground">Finanças <span className="font-medium text-foreground">{formatBRL(spend.finance)}</span></li>
            <li className="text-muted-foreground">Leads <span className="font-medium text-foreground">{formatBRL(spend.leads)}</span></li>
          </ul>
        </div>
        <p className="mt-2 text-xs text-muted-foreground">Entram sozinhos quando você lança em Tráfego ou em Finanças. O valor das assinaturas não muda.</p>
      </section>
      <div className="grid items-stretch gap-4 md:grid-cols-2">
      <section className="flex h-full min-h-[460px] flex-col salon-surface p-5">
        <div className="mb-4 space-y-3">
          <div>
            <h2 className="text-base font-semibold">Entradas do período</h2>
            <p className="mt-0.5 text-sm text-muted-foreground">
              {chartDay && chartWindow.found ? `Dia no gráfico: ${formatShortDate(chartDay)}.` : chartDay ? "Esse dia está fora do período selecionado." : "Passe o mouse para ver entradas e gastos. Clique no ponto para ver os pagamentos desse dia."}
            </p>
            <div className="flex gap-4 text-xs text-muted-foreground">
              <span className="inline-flex items-center gap-1.5"><span className="size-2 rounded-full" style={{ backgroundColor: "var(--chart-1)" }} /> Entradas</span>
              <span className="inline-flex items-center gap-1.5"><span className="size-2 rounded-full" style={{ backgroundColor: "var(--chart-3)" }} /> Gastos</span>
            </div>
          </div>
          <div className="space-y-1">
            <Label htmlFor="admin-chart-day">Buscar dia</Label>
            <DateInput id="admin-chart-day" value={chartDay || ""} onChange={focusChartDay} className="w-48" />
          </div>
        </div>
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
                <linearGradient id="adminRevenueFill" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="var(--chart-1)" stopOpacity={0.4} />
                  <stop offset="100%" stopColor="var(--chart-1)" stopOpacity={0} />
                </linearGradient>
                <linearGradient id="adminSpendFill" x1="0" y1="0" x2="0" y2="1">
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
              <Area type="monotone" dataKey="entradas" name="Entradas" stroke="var(--chart-1)" strokeWidth={2.5} fill="url(#adminRevenueFill)" dot={<ChartDayDot fill="var(--chart-1)" onPick={showChartPayments} />} activeDot={<ChartDayDot fill="var(--chart-1)" onPick={showChartPayments} />} />
              <Area type="monotone" dataKey="gastos" name="Gastos" stroke="var(--chart-3)" strokeWidth={2.5} fill="url(#adminSpendFill)" dot={false} activeDot={{ r: 5, fill: "var(--chart-3)", stroke: "var(--card)", strokeWidth: 2 }} />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </section>
      <DonutChart
        title="Entradas por plano"
        subtitle="Quanto cada plano recebeu neste período"
        slices={(data?.totals || []).map((item, index) => ({
          name: item.plan_name,
          value: item.amount,
          color: planColors[index % planColors.length],
        }))}
      />
      </div>
      <section className="salon-surface">
        <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4">
          <div>
            <h2 className="text-base font-semibold">Últimos pagamentos</h2>
            <p className="mt-0.5 text-sm text-muted-foreground">Na ordem em que aconteceram, do mais recente para o mais antigo.</p>
          </div>
          <div className="space-y-1">
            <Label htmlFor="admin-payments-day">Buscar dia</Label>
            <DateInput id="admin-payments-day" value={paymentDay || ""} onChange={openPaymentDay} className="w-48" />
          </div>
        </div>
        <div className="space-y-2 border-t border-border px-5 py-4">
          {loading ? (
            <div className="space-y-2" aria-live="polite">
              <div className="salon-skeleton h-12" />
              <div className="salon-skeleton h-12" />
              <p className="text-sm text-muted-foreground">Carregando...</p>
            </div>
          ) : null}
          {!loading && recentPayments.length === 0 ? (
            <p className="text-sm text-muted-foreground">{query.trim() ? "Nenhum pagamento encontrado." : "Nenhum pagamento de assinatura neste período."}</p>
          ) : null}
          {!loading ? recentPayments.map((payment) => paymentRow(payment)) : null}
        </div>
      </section>
      <Dialog open={Boolean(paymentDay)} onOpenChange={(open) => { if (!open) setPaymentDay(null) }}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>{paymentDay ? formatShortDate(paymentDay) : "Dia"}</DialogTitle>
          </DialogHeader>
          <p className="text-sm text-muted-foreground">Somente os pagamentos deste dia.</p>
          <div className="max-h-[60vh] space-y-2 overflow-y-auto pr-1">
            {dayPayments.length === 0 ? (
              <p className="text-sm text-muted-foreground">Ninguém pagou neste dia.</p>
            ) : (
              dayPayments.map((payment) => paymentRow(payment))
            )}
          </div>
        </DialogContent>
      </Dialog>
    </div>
  )
}

function matchesCompany(company: Company, query: string) {
  return textIncludes(query, company.name, company.email, company.whatsapp, company.subscription_plan)
}

function useCompanyAdmin(token: string, onExpired: () => void) {
  const fail = useExpired(onExpired)
  const [companies, setCompanies] = useState<Company[]>([])
  const [plans, setPlans] = useState<CatalogPlan[]>([])
  const [trialDays, setTrialDays] = useState("0")
  const [trialPlan, setTrialPlan] = useState("professional")
  const [requirePlan, setRequirePlan] = useState(false)
  const [loading, setLoading] = useState(true)

  async function load() {
    setLoading(true)
    try {
      const result = await adminCall<{
        global_trial_days: number
        global_trial_plan: string
        require_subscription: boolean
        companies: Company[]
        catalog: unknown
      }>("admin_companies", { p_token: token })
      setTrialDays(String(result.global_trial_days || 0))
      setTrialPlan(result.global_trial_plan || "professional")
      setRequirePlan(result.require_subscription === true)
      setCompanies(Array.isArray(result.companies) ? result.companies : [])
      setPlans(parseCatalog(result.catalog))
    } catch (error) {
      fail(error)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    void load()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token])

  return { fail, companies, plans, trialDays, setTrialDays, trialPlan, setTrialPlan, requirePlan, setRequirePlan, loading, load }
}

function CompaniesPage({ token, onExpired, query }: { token: string; onExpired: () => void; query: string }) {
  const { companies, plans, loading, load } = useCompanyAdmin(token, onExpired)
  const visibleCompanies = companies.filter((company) => matchesCompany(company, query))

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold">Empresas</h1>
        <p className="mt-1 text-sm text-muted-foreground">Ative ou desative o acesso de cada salão. Plano e teste ficam em Assinaturas.</p>
      </div>
      {loading ? <p className="text-sm text-muted-foreground">Carregando empresas...</p> : null}
      {!loading && visibleCompanies.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          {companies.length === 0 ? "Nenhuma empresa cadastrada." : "Nenhuma empresa encontrada."}
        </p>
      ) : null}
      <div className="space-y-4">
        {visibleCompanies.map((company) => (
          <CompanyCard key={`${company.id}-${company.account_active}`} mode="company" company={company} plans={plans} token={token} onSaved={load} onExpired={onExpired} />
        ))}
      </div>
    </div>
  )
}

function SubscriptionsPage({ token, onExpired, query }: { token: string; onExpired: () => void; query: string }) {
  const { fail, companies, plans, trialDays, setTrialDays, trialPlan, setTrialPlan, requirePlan, setRequirePlan, loading, load } = useCompanyAdmin(token, onExpired)
  const [confirm, setConfirm] = useState<ConfirmRequest | null>(null)
  const visibleCompanies = companies.filter((company) => matchesCompany(company, query))
  const globalPlanName = plans.find((item) => item.id === trialPlan)?.name || trialPlan

  async function saveGlobalTrial(event: React.FormEvent) {
    event.preventDefault()
    const days = Number(trialDays)
    if (!Number.isInteger(days) || days < 0) {
      toast.error("Informe um número inteiro de dias.")
      return
    }
    setConfirm({
      title: days === 0 ? "Desligar o teste global?" : `Salvar o teste global de ${days} dias?`,
      description: days === 0
        ? "Nenhuma empresa entra mais no teste automático."
        : `O prazo vale para todas as empresas, a partir da criação de cada salão. Quem ainda não tem assinatura ativa usa o plano ${globalPlanName}.`,
      confirmLabel: "Salvar trial global",
      run: () => {
        void (async () => {
          try {
            await adminCall("admin_set_global_trial", { p_token: token, p_days: days, p_plan: trialPlan })
            toast.success(days === 0 ? "Trial global desligado." : `Trial global de ${days} dias no plano ${globalPlanName} salvo.`)
            await load()
          } catch (error) {
            fail(error)
          }
        })()
      },
    })
  }

  function toggleRequired() {
    const next = !requirePlan
    setConfirm({
      title: next ? "Exigir assinatura depois do cadastro?" : "Desligar a exigência de assinatura?",
      description: next
        ? "Quem se cadastrar só usa a plataforma depois de assinar um plano."
        : "As contas podem usar a plataforma sem assinar um plano.",
      confirmLabel: next ? "Ligar opção" : "Desligar opção",
      run: () => {
        void (async () => {
          try {
            await adminCall("admin_set_require_subscription", { p_token: token, p_enabled: next })
            setRequirePlan(next)
            toast.success(next ? "Novas contas precisam assinar para usar a plataforma." : "As contas podem usar a plataforma sem assinar.")
          } catch (error) {
            fail(error)
          }
        })()
      },
    })
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold">Assinaturas</h1>
        <p className="mt-1 text-sm text-muted-foreground">Trial global, exigência de plano e a assinatura de cada empresa.</p>
      </div>
      <section className="grid gap-4 lg:grid-cols-2">
        <form onSubmit={saveGlobalTrial} className="space-y-3 salon-surface p-5">
          <h2 className="text-base font-semibold">Trial para todas as empresas</h2>
          <p className="text-sm text-muted-foreground">Conta os dias a partir da criação de cada salão. Zero desliga o trial global. O plano escolhido vale para quem ainda não tem assinatura ativa. Quem já assinou continua no plano da assinatura.</p>
          <div className="flex flex-wrap items-end gap-3">
            <div className="space-y-2">
              <Label htmlFor="global-trial">Dias</Label>
              <Input id="global-trial" inputMode="numeric" value={trialDays} onChange={(event) => setTrialDays(event.target.value)} className="w-28" />
            </div>
            <div className="space-y-2">
              <Label htmlFor="global-trial-plan">Plano do trial</Label>
              <select id="global-trial-plan" className="h-9 rounded-md border border-input bg-background px-3 text-sm" value={trialPlan} onChange={(event) => setTrialPlan(event.target.value)}>
                {plans.map((item) => (
                  <option key={item.id} value={item.id}>{item.name}</option>
                ))}
              </select>
            </div>
          </div>
          <Button type="submit">Salvar trial global</Button>
        </form>
        <div className="space-y-3 salon-surface p-5">
          <h2 className="text-base font-semibold">Exigir assinatura depois do cadastro</h2>
          <p className="text-sm text-muted-foreground">Desligada por padrão. Ligada, a conta nova só usa a plataforma depois de ativar um plano. Assinatura e configurações continuam acessíveis.</p>
          <Button type="button" variant={requirePlan ? "default" : "outline"} onClick={toggleRequired}>
            {requirePlan ? "Opção ligada" : "Opção desligada"}
          </Button>
        </div>
      </section>
      {loading ? <p className="text-sm text-muted-foreground">Carregando empresas...</p> : null}
      {!loading && visibleCompanies.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          {companies.length === 0 ? "Nenhuma empresa cadastrada." : "Nenhuma empresa encontrada."}
        </p>
      ) : null}
      <div className="space-y-4">
        {visibleCompanies.map((company) => (
          <CompanyCard key={`${company.id}-${company.trial_ends_at || ""}-${company.subscription_plan}-${company.subscription_active}`} mode="subscription" company={company} plans={plans} token={token} onSaved={load} onExpired={onExpired} />
        ))}
      </div>
      <ConfirmAction request={confirm} onClose={() => setConfirm(null)} />
    </div>
  )
}

function PlanMark({ planId }: { planId: string }) {
  const Icon = planId === "business" ? Crown : planId === "professional" ? Gem : Sprout
  const tone = planId === "business" ? "text-amber-700" : planId === "professional" ? "text-primary" : "text-emerald-700"
  return <Icon className={cn("size-4 shrink-0", tone)} aria-hidden="true" />
}

function CompanyBanner({ cover, logo, name }: { cover: string | null; logo: string | null; name: string }) {
  return (
    <div className="relative h-20 w-full shrink-0 self-stretch bg-secondary sm:h-auto sm:w-32">
      {cover ? <img src={cover} alt="" className="absolute inset-0 h-full w-full object-cover" /> : null}
      <div className="absolute bottom-2 left-2">
        <div className="flex h-10 w-10 items-center justify-center overflow-hidden rounded-full border-2 border-card bg-secondary text-xs font-semibold text-muted-foreground">
          {logo ? <img src={logo} alt="" className="h-full w-full object-cover" /> : initials(name)}
        </div>
      </div>
    </div>
  )
}

function WhatsAppIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className || "size-5"} aria-hidden="true" fill="currentColor">
      <path d="M20.5 3.5A11 11 0 0 0 2.1 16.8L1 23l6.4-1.1A11 11 0 0 0 20.5 3.5zM12 20.2a8.2 8.2 0 0 1-4.2-1.1l-.3-.2-3.8.7.7-3.7-.2-.3A8.2 8.2 0 1 1 12 20.2zm4.5-6.1c-.2-.1-1.4-.7-1.6-.8s-.4-.1-.5.1-.6.8-.7.9-.3.2-.5.1a6.7 6.7 0 0 1-2-1.2 7.4 7.4 0 0 1-1.4-1.7c-.1-.2 0-.4.1-.5l.4-.4.2-.3a.5.5 0 0 0 0-.5c0-.1-.5-1.3-.7-1.7s-.4-.4-.5-.4h-.5a1 1 0 0 0-.7.3 2.9 2.9 0 0 0-.9 2.2 5 5 0 0 0 1.1 2.7 11.5 11.5 0 0 0 4.4 3.9c.6.2 1.1.4 1.5.5a3.6 3.6 0 0 0 1.6.1 2.7 2.7 0 0 0 1.8-1.3 2.2 2.2 0 0 0 .2-1.3c-.1-.1-.2-.1-.4-.2z" />
    </svg>
  )
}

function CompanyCard({
  mode,
  company,
  plans,
  token,
  onSaved,
  onExpired,
}: {
  mode: "company" | "subscription"
  company: Company
  plans: CatalogPlan[]
  token: string
  onSaved: () => Promise<void>
  onExpired: () => void
}) {
  const fail = useExpired(onExpired)
  const [account, setAccount] = useState(company.account_active)
  const [subscription, setSubscription] = useState(company.subscription_active)
  const [plan, setPlan] = useState(company.subscription_plan)
  const [days, setDays] = useState("7")
  const [trialPlan, setTrialPlan] = useState(company.trial_plan || "professional")
  const [pending, setPending] = useState(false)
  const [confirm, setConfirm] = useState<ConfirmRequest | null>(null)
  const currentPlanName = plans.find((item) => item.id === (company.demo_plan || company.subscription_plan))?.name || company.subscription_plan
  const planName = plans.find((item) => item.id === plan)?.name || plan
  const trialPlanName = plans.find((item) => item.id === trialPlan)?.name || trialPlan

  async function update(trialDays: number | null, nextTrialPlan: string, recordPayment: boolean) {
    setPending(true)
    try {
      await adminCall("admin_update_company", {
        p_token: token,
        p_salon_id: company.id,
        p_account_active: mode === "company" ? account : company.account_active,
        p_subscription_active: mode === "subscription" ? subscription : company.subscription_active,
        p_plan: mode === "subscription" ? plan : company.subscription_plan,
        p_trial_days: trialDays,
        p_trial_plan: nextTrialPlan,
        p_record_payment: recordPayment,
      })
      toast.success(mode === "company" ? "Empresa atualizada." : "Assinatura atualizada.")
      await onSaved()
    } catch (error) {
      fail(error)
    } finally {
      setPending(false)
    }
  }

  const recordPayment =
    (subscription && !company.subscription_active) ||
    (subscription && plan !== company.subscription_plan)

  return (
    <article className={cn("overflow-hidden salon-surface", mode === "company" && "flex flex-col sm:flex-row sm:flex-wrap")}>
      {mode === "company" && <label className="grid w-full gap-2 border-b bg-secondary/40 p-3 text-sm font-medium sm:flex sm:items-center sm:justify-between">Estabelecimento de demonstração
        <select className="rounded-lg border bg-background p-2" disabled={pending} value={company.demo_plan || ""} onChange={async e => {
          const next = e.target.value
          if (!window.confirm(next ? "Ativar simulação sem cobranças nem disparos de WhatsApp?" : "Sair da demonstração e restaurar as regras comerciais?")) return
          setPending(true)
          try {
            await adminCall("admin_demo", { p_id: company.id, p_plan: next || null })
            await onSaved()
            toast.success("Condição atualizada.")
          } catch (error) { fail(error) } finally { setPending(false) }
        }}>
          <option value="">Conta comercial</option>
          {plans.map(p => <option key={p.id} value={p.id}>Simular {p.name}</option>)}
        </select>
      </label>}
      {mode === "company" ? <CompanyBanner cover={company.cover_url} logo={company.logo_url} name={company.name} /> : null}
      <div className={cn("min-w-0 flex-1", mode === "company" ? "flex flex-wrap items-center justify-between gap-3 p-3" : "space-y-4 p-5")}>
      <div className="flex w-full flex-wrap items-start justify-between gap-3">
        <div className="flex min-w-0 gap-3">
          <div className="min-w-0">
            <h2 className="text-base font-semibold">{company.name}</h2>
            <p className="text-sm text-muted-foreground [overflow-wrap:anywhere]">{company.email || "Sem e-mail"}</p>
            {mode === "company" ? (
              <div className="mt-2 space-y-2">
                <p className="flex items-center gap-2 text-sm text-muted-foreground">
                  <PlanMark planId={company.demo_plan || company.subscription_plan} />
                  Plano {currentPlanName} · {company.demo_plan ? "Demonstração" : company.subscription_active ? "Assinatura ativa" : "Sem assinatura"}
                </p>
                <p className="text-sm text-muted-foreground">{company.whatsapp ? maskPhone(company.whatsapp) : "Sem WhatsApp"}</p>
                {!company.demo_plan && whatsappHref(company.whatsapp || "") ? (
                  <a
                    href={whatsappHref(company.whatsapp || "") || undefined}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex h-8 items-center justify-center gap-2 rounded-md bg-[#2f6b4a] px-2.5 text-xs font-medium text-white"
                  >
                    <WhatsAppIcon className="size-4" />
                    Chamar no WhatsApp
                  </a>
                ) : null}
              </div>
            ) : null}
          {company.trial_ends_at ? (
            <p className="mt-1 text-sm text-muted-foreground">
              Trial até {formatShortDate(String(company.trial_ends_at).slice(0, 10))}
              {company.trial_plan ? ` · plano ${plans.find((item) => item.id === company.trial_plan)?.name || company.trial_plan}` : ""}
            </p>
          ) : null}
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          {mode === "company" ? (
            <>
            <Button
              type="button"
              size="sm"
              variant={account ? "default" : "outline"}
              onClick={() => setConfirm({
                title: account ? `Desativar ${company.name}?` : `Ativar ${company.name}?`,
                description: account
                  ? "A empresa deixa de usar a plataforma. A mudança vale depois de Salvar."
                  : "A empresa volta a usar a plataforma. A mudança vale depois de Salvar.",
                confirmLabel: account ? "Desativar empresa" : "Ativar empresa",
                run: () => setAccount((value) => !value),
              })}
            >
              {account ? "Empresa ativa" : "Empresa desativada"}
            </Button>
            <Button
              type="button"
              size="sm"
              disabled={pending}
              onClick={() => setConfirm({
                title: `Salvar ${company.name}?`,
                description: account ? "A empresa continua ativa." : "A empresa fica desativada.",
                confirmLabel: "Salvar",
                run: () => { void update(null, "", false) },
              })}
            >
              Salvar
            </Button>
            </>
          ) : (
            <Button
              type="button"
              variant={subscription ? "default" : "outline"}
              onClick={() => setConfirm({
                title: subscription ? `Desativar a assinatura de ${company.name}?` : `Ativar a assinatura de ${company.name}?`,
                description: subscription
                  ? "Sem assinatura, o salão só continua se estiver em teste. A mudança vale depois de Salvar."
                  : "A assinatura desta empresa volta a valer depois de Salvar.",
                confirmLabel: subscription ? "Desativar assinatura" : "Ativar assinatura",
                run: () => setSubscription((value) => !value),
              })}
            >
              {subscription ? "Assinatura ativa" : "Assinatura desativada"}
            </Button>
          )}
        </div>
      </div>
      {mode === "company" ? null : (
        <>
          <div className="flex flex-wrap items-end gap-3">
            <div className="space-y-2">
              <Label>Plano da assinatura</Label>
              <select
                className="h-9 rounded-md border border-input bg-background px-3 text-sm"
                value={plan}
                onChange={(event) => {
                  const next = event.target.value
                  if (next === plan) return
                  const nextName = plans.find((item) => item.id === next)?.name || next
                  setConfirm({
                    title: `Trocar o plano de ${company.name}?`,
                    description: `O plano passa de ${planName} para ${nextName}. A troca vale depois de Salvar.`,
                    confirmLabel: "Trocar plano",
                    run: () => setPlan(next),
                  })
                }}
              >
                {plans.map((item) => (
                  <option key={item.id} value={item.id}>{item.name}</option>
                ))}
              </select>
            </div>
            <Button
              type="button"
              disabled={pending}
              onClick={() => setConfirm({
                title: `Salvar a assinatura de ${company.name}?`,
                description: `${subscription ? "Assinatura ativa" : "Assinatura desativada"}. Plano ${planName}.`,
                confirmLabel: "Salvar",
                run: () => { void update(null, "", recordPayment) },
              })}
            >
              Salvar
            </Button>
          </div>
          <div className="flex flex-wrap items-end gap-3 border-t border-border pt-4">
            <div className="space-y-2">
              <Label>Dias de trial desta empresa</Label>
              <Input inputMode="numeric" value={days} onChange={(event) => setDays(event.target.value)} className="w-28" />
            </div>
            <div className="space-y-2">
              <Label>Plano do trial</Label>
              <select className="h-9 rounded-md border border-input bg-background px-3 text-sm" value={trialPlan} onChange={(event) => setTrialPlan(event.target.value)}>
                {plans.map((item) => (
                  <option key={item.id} value={item.id}>{item.name}</option>
                ))}
              </select>
            </div>
            <Button
              type="button"
              variant="outline"
              disabled={pending}
              onClick={() => {
                const count = Number(days)
                if (!Number.isInteger(count) || count <= 0) {
                  toast.error("Informe pelo menos 1 dia.")
                  return
                }
                setConfirm({
                  title: `Aplicar ${count} dias de teste em ${company.name}?`,
                  description: `O teste usa o plano ${trialPlanName}.`,
                  confirmLabel: "Aplicar trial",
                  run: () => { void update(count, trialPlan, false) },
                })
              }}
            >
              Aplicar trial
            </Button>
            <Button
              type="button"
              variant="outline"
              disabled={pending}
              onClick={() => setConfirm({
                title: `Encerrar o teste de ${company.name}?`,
                description: "O teste acaba agora, antes do prazo terminar.",
                confirmLabel: "Encerrar trial",
                run: () => { void update(0, "", false) },
              })}
            >
              Encerrar trial
            </Button>
          </div>
        </>
      )}
      <ConfirmAction request={confirm} onClose={() => setConfirm(null)} />
      </div>
    </article>
  )
}

function PlansPage({ token, onExpired, query }: { token: string; onExpired: () => void; query: string }) {
  const fail = useExpired(onExpired)
  const [features, setFeatures] = useState<Feature[]>([])
  const [plans, setPlans] = useState<CatalogPlan[]>([])
  const [featureName, setFeatureName] = useState("")
  const [featuresOpen, setFeaturesOpen] = useState(false)
  const [confirm, setConfirm] = useState<ConfirmRequest | null>(null)

  async function load() {
    try {
      const result = await adminCall<{ features: Feature[]; plans: unknown }>("admin_plans", { p_token: token })
      setFeatures(Array.isArray(result.features) ? result.features : [])
      setPlans(parseCatalog(result.plans))
    } catch (error) {
      fail(error)
    }
  }

  useEffect(() => {
    void load()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token])

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold">Planos</h1>
        <p className="mt-1 text-sm text-muted-foreground">Valores e funções de cada plano. A mudança vale para os salões na hora.</p>
      </div>
      <section className="space-y-4 salon-surface p-5">
        <p className="text-sm text-muted-foreground">Adicione uma função e marque, em cada plano, se ela entra ou não. Retirar tira a função de todos os planos.</p>
        <form
          className="flex flex-wrap items-end gap-3"
          onSubmit={(event) => {
            event.preventDefault()
            const label = featureName.trim()
            if (!label) {
              toast.error("Informe o nome da função.")
              return
            }
            void (async () => {
              try {
                await adminCall("admin_add_feature", { p_token: token, p_label: label })
                setFeatureName("")
                toast.success("Função adicionada. Marque ela nos planos em que ela entra.")
                await load()
              } catch (error) {
                fail(error)
              }
            })()
          }}
        >
          <div className="space-y-2">
            <Label htmlFor="new-feature">Nova função</Label>
            <Input id="new-feature" value={featureName} onChange={(event) => setFeatureName(event.target.value)} placeholder="Nome da função" className="w-72" />
          </div>
          <Button type="submit">Adicionar</Button>
        </form>
        <div className="rounded-lg border border-border">
          <button
            type="button"
            className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left"
            aria-expanded={featuresOpen}
            onClick={() => setFeaturesOpen((open) => !open)}
          >
            <span className="text-sm font-semibold">Funções</span>
            <ChevronDown className={cn("h-4 w-4 shrink-0 text-muted-foreground transition-transform", featuresOpen && "rotate-180")} />
          </button>
          <div className={cn("grid transition-[grid-template-rows] duration-200", featuresOpen ? "grid-rows-[1fr]" : "grid-rows-[0fr]")}>
            <div className="overflow-hidden">
              <div className="space-y-2 border-t border-border px-4 py-3">
                {features.filter((feature) => textIncludes(query, feature.label, "função")).map((feature) => (
                  <div key={feature.id} className="flex items-center justify-between gap-3 text-sm">
                    <span>{feature.label}</span>
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => setConfirm({
                        title: `Retirar a função ${feature.label}?`,
                        description: "Ela sai de todos os planos.",
                        confirmLabel: "Retirar função",
                        run: () => {
                          void (async () => {
                            try {
                              await adminCall("admin_remove_feature", { p_token: token, p_feature_id: feature.id })
                              toast.success("Função retirada.")
                              await load()
                            } catch (error) {
                              fail(error)
                            }
                          })()
                        },
                      })}
                    >
                      Retirar
                    </Button>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </section>
      <div className="grid gap-4 xl:grid-cols-3">
        {plans.filter((plan) => textIncludes(query, plan.name, plan.tagline, ...plan.features.map((feature) => feature.label))).map((plan) => (
          <PlanEditor key={JSON.stringify(plan)} plan={plan} features={features} token={token} onSaved={load} onExpired={onExpired} />
        ))}
      </div>
      <ConfirmAction request={confirm} onClose={() => setConfirm(null)} />
    </div>
  )
}

function PlanEditor({
  plan,
  features,
  token,
  onSaved,
  onExpired,
}: {
  plan: CatalogPlan
  features: Feature[]
  token: string
  onSaved: () => Promise<void>
  onExpired: () => void
}) {
  const fail = useExpired(onExpired)
  const [name, setName] = useState(plan.name)
  const [tagline, setTagline] = useState(plan.tagline)
  const [price, setPrice] = useState(plan.price.toFixed(2).replace(".", ","))
  const [enabled, setEnabled] = useState(new Set(plan.features.map(f => f.id)))
  const [staff, setStaff] = useState(String(plan.employee_limit ?? ""))
  const [clients, setClients] = useState(String(plan.client_limit ?? ""))
  const [order, setOrder] = useState(plan.sort_order)
  const [available, setAvailable] = useState(plan.available)
  const [portal, setPortal] = useState(plan.portal)
  const [highlight, setHighlight] = useState(plan.highlighted)

  async function save(event: React.FormEvent) {
    event.preventDefault()
    const amount = Number(price.replace(",", "."))
    if (!name.trim() || !Number.isFinite(amount) || amount <= 0 || (!available && highlight)) {
      toast.error("Revise nome e preço. Somente um plano disponível pode ser recomendado.")
      return
    }
    const preview = [name, tagline, formatBRL(amount) + "/mês", "Profissionais: " + (staff || "ilimitados"), "Clientes: " + (clients || "ilimitados"), available ? "Disponível" : "Fora de venda", portal ? "Com portal" : "Sem portal", ...features.filter(f => enabled.has(f.id) && !/^(funcionarios_|clientes_)/.test(f.id)).map(f => f.label)]
    if (!window.confirm(preview.join("\n") + "\n\nPublicar para novas contratações?")) return
    try {
      await adminCall("admin_publish_offer", {
        p_id: plan.id,
        p_data: { name, tagline, price: amount, employee_limit: staff || null, client_limit: clients || null, sort_order: order, highlighted: highlight, available, portal, ids: [...enabled] },
      })
      toast.success("Plano salvo.")
      await onSaved()
    } catch (error) {
      fail(error)
    }
  }

  function toggle(featureId: string, next: boolean) {
    const ids = new Set(enabled)
    if (next) ids.add(featureId)
    else ids.delete(featureId)
    setEnabled(ids)
  }

  return (
    <form onSubmit={save} className="space-y-4 salon-surface p-5">
      <div className="space-y-2">
        <Label>Nome</Label>
        <Input value={name} onChange={(event) => setName(event.target.value)} />
      </div>
      <div className="space-y-2">
        <Label>Descrição</Label>
        <Input value={tagline} onChange={(event) => setTagline(event.target.value)} />
      </div>
      <div className="space-y-2">
        <Label>Valor mensal</Label>
        <Input value={price} onChange={(event) => setPrice(event.target.value)} />
      </div>
      <label className="grid gap-1 text-sm">Profissionais<Input type="number" min={0} placeholder="Ilimitados" value={staff} onChange={e=>setStaff(e.target.value)} /></label>
      <label className="grid gap-1 text-sm">Clientes<Input type="number" min={0} placeholder="Ilimitados" value={clients} onChange={e=>setClients(e.target.value)} /></label>
      <p className="text-xs text-muted-foreground">Deixe o limite vazio para permitir quantidade ilimitada.</p>
      <label className="grid gap-1 text-sm">Ordem<Input type="number" min={0} value={order} onChange={e=>setOrder(Number(e.target.value))} /></label>
      <label className="block text-sm"><input type="checkbox" checked={portal} onChange={e=>setPortal(e.target.checked)} /> Portal dos profissionais</label>
      <label className="block text-sm"><input type="checkbox" checked={highlight} onChange={e=>setHighlight(e.target.checked)} /> Recomendado</label>
      <label className="block text-sm"><input type="checkbox" checked={available} onChange={e=>setAvailable(e.target.checked)} /> Disponível para contratação</label>
      <div className="space-y-2 border-t border-border pt-4">
        <p className="text-sm font-medium">Funções</p>
        {features.filter(f => !/^(funcionarios_|clientes_)/.test(f.id)).map((feature) => (
          <label key={feature.id} className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={enabled.has(feature.id)}
              onChange={(event) => toggle(feature.id, event.target.checked)}
            />
            {feature.label}
          </label>
        ))}
        <Button type="submit">Revisar e publicar</Button>
      </div>
    </form>
  )
}

function SettingsPage({ token, onExpired, query }: { token: string; onExpired: () => void; query: string }) {
  const fail = useExpired(onExpired)
  const [email, setEmail] = useState("")
  const [ownerName, setOwnerName] = useState("")
  const [companyName, setCompanyName] = useState("")
  const [phone, setPhone] = useState("")
  const [supportEmail, setSupportEmail] = useState("")
  const [password, setPassword] = useState("")
  const [confirm, setConfirm] = useState("")

  useEffect(() => {
    adminCall<{
      email: string
      owner_name: string
      company_name: string
      support_phone: string
      support_email: string
    }>("admin_settings", { p_token: token })
      .then((result) => {
        setEmail(result.email || "")
        setOwnerName(result.owner_name || "")
        setCompanyName(result.company_name || "")
        setPhone(result.support_phone || "")
        setSupportEmail(result.support_email || "")
      })
      .catch(fail)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token])

  async function saveCompany(event: React.FormEvent) {
    event.preventDefault()
    try {
      await adminCall("admin_save_settings", {
        p_token: token,
        p_owner_name: ownerName,
        p_company_name: companyName,
        p_phone: phone,
        p_email: supportEmail,
      })
      toast.success("Dados de suporte salvos. Eles aparecem na configuração de cada salão.")
    } catch (error) {
      fail(error)
    }
  }

  async function saveEmail(event: React.FormEvent) {
    event.preventDefault()
    try {
      await adminCall("admin_change_email", { p_token: token, p_email: email })
      toast.success("E-mail de entrada alterado. Use esse e-mail na próxima vez.")
    } catch (error) {
      fail(error)
    }
  }

  async function savePassword(event: React.FormEvent) {
    event.preventDefault()
    if (password !== confirm) {
      toast.error("As senhas não coincidem.")
      return
    }
    try {
      await adminCall("admin_change_password", { p_token: token, p_password: password })
      setPassword("")
      setConfirm("")
      toast.success("Senha alterada. Entre novamente.")
      onExpired()
    } catch (error) {
      fail(error)
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold">Configurações</h1>
        <p className="mt-1 text-sm text-muted-foreground">Dados da sua empresa e o contato que os salões veem para suporte.</p>
      </div>
      {query.trim() && !textIncludes(query, "contato suporte nome empresa telefone whatsapp email e-mail foto logo") && !textIncludes(query, "acesso painel email e-mail senha entrar") ? (
        <p className="text-sm text-muted-foreground">Nenhuma configuração encontrada para “{query.trim()}”.</p>
      ) : null}
      <div className="grid items-start gap-6 lg:grid-cols-2">
      {textIncludes(query, "contato suporte nome empresa telefone whatsapp email e-mail foto logo") ? (
      <form onSubmit={saveCompany} className={`space-y-4 salon-surface p-5 ${textIncludes(query, "acesso painel email e-mail senha entrar") ? "" : "lg:col-span-2"}`}>
        <div className="flex items-center gap-4">
          <AdminProfilePhoto className="h-16 w-16" />
          <p className="text-sm text-muted-foreground">Foto do perfil. No tema claro ela fica preta. No tema escuro, branca.</p>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-2">
            <Label>Seu nome</Label>
            <Input value={ownerName} onChange={(event) => setOwnerName(event.target.value)} />
          </div>
          <div className="space-y-2">
            <Label>Nome da empresa</Label>
            <Input value={companyName} onChange={(event) => setCompanyName(event.target.value)} />
          </div>
          <div className="space-y-2">
            <Label>Telefone de suporte</Label>
            <Input value={phone} onChange={(event) => setPhone(event.target.value)} placeholder="(00) 00000-0000" />
          </div>
          <div className="space-y-2">
            <Label>E-mail de suporte</Label>
            <Input type="email" value={supportEmail} onChange={(event) => setSupportEmail(event.target.value)} />
          </div>
        </div>
        <Button type="submit">Salvar contato</Button>
      </form>
      ) : null}
      {textIncludes(query, "acesso painel email e-mail senha entrar") ? (
      <section className={`space-y-6 salon-surface p-5 ${textIncludes(query, "contato suporte nome empresa telefone whatsapp email e-mail foto logo") ? "" : "lg:col-span-2"}`}>
        <div>
          <h2 className="text-base font-semibold">Acesso do painel</h2>
          <p className="mt-1 text-sm text-muted-foreground">Este e-mail e esta senha servem só para entrar em /admin. O e-mail de suporte, acima, é o que os salões veem.</p>
        </div>
        <form onSubmit={saveEmail} className="space-y-4">
          <div className="space-y-2">
            <Label>E-mail de entrada</Label>
            <Input type="email" value={email} onChange={(event) => setEmail(event.target.value)} required />
          </div>
          <Button type="submit" variant="outline">Salvar e-mail</Button>
        </form>
        <form onSubmit={savePassword} className="space-y-4 border-t border-border pt-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label>Nova senha</Label>
              <PasswordInput value={password} onChange={(event) => setPassword(event.target.value)} autoComplete="new-password" />
            </div>
            <div className="space-y-2">
              <Label>Confirmar senha</Label>
              <PasswordInput value={confirm} onChange={(event) => setConfirm(event.target.value)} autoComplete="new-password" />
            </div>
          </div>
          <Button type="submit" variant="outline">Alterar senha</Button>
        </form>
      </section>
      ) : null}
      {textIncludes(query, "seguranca segurança fator autenticador codigo código") || !query.trim() ? (
        <AdminSecurity token={token} onExpired={fail} />
      ) : null}
      </div>
    </div>
  )
}

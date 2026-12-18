"use client"

import { useEffect, useState } from "react"
import { useRouter } from "next/navigation"
import { differenceInCalendarDays, startOfDay } from "date-fns"
import { X } from "lucide-react"
import { ActivityNotices, type ActivityNotice } from "@/components/activity-notices"
import { PrivacyLink } from "@/components/legal/privacy-link"
import { Sidebar } from "@/components/dashboard/sidebar"
import { Header } from "@/components/dashboard/header"
import { OverviewSection } from "@/components/dashboard/sections/overview"
import { PeopleSection } from "@/components/dashboard/sections/people"
import { ServicesSection } from "@/components/dashboard/sections/services"
import { ProductsSection } from "@/components/dashboard/sections/products"
import { FinanceSection } from "@/components/dashboard/sections/finance"
import { ScheduleSection } from "@/components/dashboard/sections/schedule"
import { WhatsAppSection } from "@/components/dashboard/sections/whatsapp"
import { RemindersSection } from "@/components/dashboard/sections/reminders"
import { LoyaltySection } from "@/components/dashboard/sections/loyalty"
import { PlansSection } from "@/components/dashboard/sections/plans"
import { BookingLinkCard } from "@/components/salon/booking-link-card"
import { GallerySection } from "@/components/dashboard/sections/gallery"
import { SettingsSection } from "@/components/dashboard/sections/settings"
import { IntelligenceSection, OperationsSection, PresenceSection, ToolsSection } from "@/components/dashboard/sections/portal-modules"
import { SubscriptionSection } from "@/components/dashboard/sections/subscription"
import { SalonSetupDialog } from "@/components/salon/salon-setup-dialog"
import { useSalon } from "@/components/salon/salon-provider"
import { Button } from "@/components/ui/button"
import { formatBRL, formatShortDate, maskPhone, whatsappHref } from "@/lib/format"
import { parseSection, sectionHref } from "@/lib/sections"
import { isLocalAppointment } from "@/lib/local-appointment"
import { createClient } from "@/lib/supabase/client"
import { rememberPwaHome } from "@/components/pwa/pwa-home"
import type { Section } from "@/lib/types"

function trialNotice(iso: string | null) {
  if (!iso) return null
  const end = new Date(iso)
  if (Number.isNaN(end.getTime())) return null
  const days = differenceInCalendarDays(startOfDay(end), startOfDay(new Date()))
  if (days < 0 || days > 2) return null
  if (days === 0) {
    return {
      title: "Hoje é o último dia do seu período de teste",
      detail: "Quando o dia acabar, o teste encerra.",
    }
  }
  if (days === 1) {
    return {
      title: "Seu período de teste acaba amanhã",
      detail: "Amanhã é o último dia.",
    }
  }
  return {
    title: "Seu período de teste está acabando",
    detail: "Faltam 2 dias.",
  }
}

type BookingNotice = ActivityNotice & { clientName: string; day: string }

export function DashboardShell({ initialSection }: { initialSection: Section }) {
  const router = useRouter()
  const { setSearch, accountBlocked, support, trialEndsAt, salon, user, reload } = useSalon()
  const [activeSection, setActiveSection] = useState<Section>(initialSection)
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false)
  const [mobileMenu, setMobileMenu] = useState(false)
  const [noticeClosed, setNoticeClosed] = useState(false)
  const [bookingNotices, setBookingNotices] = useState<BookingNotice[]>([])
  const [agendaFocus, setAgendaFocus] = useState<{ day: string; token: number } | null>(null)
  const noticeKey = trialEndsAt ? `salon-trial-notice:${salon.id}:${trialEndsAt}` : ""

  useEffect(() => {
    rememberPwaHome("salon")
  }, [])

  useEffect(() => {
    setNoticeClosed(noticeKey ? window.localStorage.getItem(noticeKey) === "1" : false)
  }, [noticeKey])

  useEffect(() => {
    setActiveSection(initialSection)
  }, [initialSection])

  useEffect(() => {
    function onPop() {
      const params = new URLSearchParams(window.location.search)
      setActiveSection(parseSection(params.get("secao")))
      setSearch("")
    }
    window.addEventListener("popstate", onPop)
    return () => window.removeEventListener("popstate", onPop)
  }, [setSearch])

  function rememberSection(section: Section) {
    const href = sectionHref(section)
    const current = `${window.location.pathname}${window.location.search}`
    if (current !== href) router.push(href)
  }

  function changeSection(section: Section) {
    setMobileMenu(false)
    setActiveSection(section)
    setSearch("")
    rememberSection(section)
  }

  function dismissBooking(id: string) {
    setBookingNotices((current) => current.filter((item) => item.id !== id))
  }

  function openBooking(id: string) {
    const notice = bookingNotices.find((item) => item.id === id)
    if (!notice) return
    setMobileMenu(false)
    setSearch(notice.clientName)
    setAgendaFocus({ day: notice.day, token: Date.now() })
    setActiveSection("schedule")
    rememberSection("schedule")
    dismissBooking(id)
  }

  useEffect(() => {
    const supabase = createClient()
    const channel = supabase
      .channel(`salon-appointments-${user.id}`)
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "service_appointments", filter: `owner_id=eq.${user.id}` },
        (payload) => {
          const row = payload.new as { id?: string; client_id?: string; service_id?: string; scheduled_at?: string; starts_at?: string; service_name?: string }
          if (!row.id || isLocalAppointment(row.id)) return
          void (async () => {
            const { data } = await supabase.from("clients").select("name, phone").eq("id", row.client_id || "").maybeSingle()
            const clientName = data?.name?.trim() || "Uma cliente"
            const phone = data?.phone ? maskPhone(data.phone) : "Sem WhatsApp"
            let amount = ""
            if (row.service_id) {
              const { data: service } = await supabase.from("services").select("price").eq("id", row.service_id).maybeSingle()
              if (service?.price != null) amount = formatBRL(Number(service.price))
            }
            await reload()
            const day = String(row.scheduled_at || "").slice(0, 10)
            const when = [day ? formatShortDate(day) : "", row.starts_at ? String(row.starts_at).slice(0, 5) : ""].filter(Boolean).join(" · ")
            const notice: BookingNotice = {
              id: row.id!,
              title: "Novo agendamento",
              detail: `${clientName} · ${phone}${amount ? ` · ${amount}` : ""}`,
              lines: [clientName, phone, [row.service_name, amount].filter(Boolean).join(" · "), when].filter(Boolean),
              clientName,
              day,
            }
            setBookingNotices((current) => current.some((item) => item.id === notice.id) ? current : [...current, notice])
            window.setTimeout(() => {
              setBookingNotices((current) => current.filter((item) => item.id !== notice.id))
            }, 40000)
          })()
        },
      )
      .subscribe()
    return () => {
      void supabase.removeChannel(channel)
    }
  }, [user.id, reload])

  const supportPhone = whatsappHref(support.phone)

  if (accountBlocked === "inactive") {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background p-6">
        <section className="w-full max-w-lg space-y-3 rounded-xl border border-border bg-card p-6">
          <h1 className="text-xl font-semibold">Esta empresa está desativada</h1>
          <p className="text-sm text-muted-foreground">O acesso à plataforma foi pausado. Fale com o suporte para reativar.</p>
          {support.company_name || support.owner_name ? <p className="text-sm">{[support.owner_name, support.company_name].filter(Boolean).join(" · ")}</p> : null}
          {support.phone ? <p className="text-sm">{supportPhone ? <a className="text-primary" href={supportPhone} target="_blank" rel="noreferrer">{maskPhone(support.phone)}</a> : maskPhone(support.phone)}</p> : null}
          {support.email ? <a className="block text-sm text-primary" href={`mailto:${support.email}`}>{support.email}</a> : null}
        </section>
      </div>
    )
  }

  const notice = noticeClosed ? null : trialNotice(trialEndsAt)

  function closeNotice() {
    if (noticeKey) window.localStorage.setItem(noticeKey, "1")
    setNoticeClosed(true)
  }

  const renderSection = () => {
    if (accountBlocked === "subscription" && activeSection !== "subscription" && activeSection !== "settings") {
      return (
        <section className="mx-auto max-w-lg space-y-4 rounded-xl border border-border bg-card p-6">
          <h2 className="text-xl font-semibold">Assine um plano para usar a conta</h2>
          <p className="text-sm text-muted-foreground">A plataforma está pedindo uma assinatura ativa antes de liberar o salão.</p>
          <Button type="button" onClick={() => changeSection("subscription")}>Ver planos</Button>
        </section>
      )
    }
    switch (activeSection) {
      case "people":
        return <PeopleSection mode="employees" />
      case "clients":
        return <PeopleSection mode="clients" />
      case "whatsapp":
        return <WhatsAppSection />
      case "reminders":
        return <RemindersSection />
      case "hours":
        return <BookingLinkCard />
      case "loyalty":
        return <LoyaltySection />
      case "plans":
        return <PlansSection />
      case "services":
        return <ServicesSection />
      case "products":
        return <ProductsSection />
      case "finance":
        return <FinanceSection />
      case "schedule":
        return <ScheduleSection focusDay={agendaFocus?.day || null} focusToken={agendaFocus?.token || 0} />
      case "gallery":
        return <GallerySection />
      case "subscription":
        return <SubscriptionSection />
      case "settings":
        return <SettingsSection />
      case "operations":
        return <OperationsSection />
      case "intelligence":
        return <IntelligenceSection />
      case "tools":
        return <ToolsSection />
      case "presence":
        return <PresenceSection />
      default:
        return <OverviewSection />
    }
  }

  return (
    <div className="flex min-h-screen bg-background">
      {mobileMenu ? (
        <button
          type="button"
          className="fixed inset-0 z-30 bg-black/50 lg:hidden"
          aria-label="Fechar menu"
          onClick={() => setMobileMenu(false)}
        />
      ) : null}
      <Sidebar
        activeSection={activeSection}
        onSectionChange={changeSection}
        collapsed={sidebarCollapsed}
        onCollapsedChange={setSidebarCollapsed}
        mobileOpen={mobileMenu}
        onMobileClose={() => setMobileMenu(false)}
      />
      <div
        className={`flex min-w-0 flex-1 flex-col transition-all duration-300 ease-out ${
          sidebarCollapsed ? "lg:ml-[72px]" : "lg:ml-[260px]"
        }`}
      >
        <Header activeSection={activeSection} onOpenMenu={() => setMobileMenu(true)} />
        <SalonSetupDialog onOpenSettings={() => changeSection("settings")} />
        <main className="flex-1 overflow-auto p-4 lg:p-6">
          {salon.demo && <div className="mb-4 rounded-xl border border-primary/30 bg-primary/5 px-4 py-3 text-sm"><strong>Estabelecimento de demonstração</strong> · Use dados fictícios. Cobranças e envios automáticos estão desativados.</div>}
          {notice ? (
            <section className="relative mb-6 rounded-xl border border-warning/40 bg-warning/10 px-5 py-4 pr-12">
              <button
                type="button"
                className="absolute top-3 right-3 flex size-8 items-center justify-center rounded-md text-muted-foreground hover:text-foreground"
                onClick={closeNotice}
                aria-label="Fechar aviso"
              >
                <X className="size-4" />
              </button>
              <h2 className="text-base font-semibold text-foreground">{notice.title}</h2>
              <p className="mt-1 text-sm text-muted-foreground">{notice.detail}</p>
              {activeSection !== "subscription" ? (
                <Button type="button" className="mt-3" onClick={() => changeSection("subscription")}>Ver planos</Button>
              ) : null}
            </section>
          ) : null}
          <div key={activeSection} className="animate-in fade-in slide-in-from-bottom-4 duration-500">
            {renderSection()}
          </div>
          <footer className="mt-8 border-t border-border pt-4">
            <PrivacyLink />
            <a href="/termos" className="ml-4 text-sm text-muted-foreground hover:text-foreground">Termos de uso</a>
          </footer>
        </main>
      </div>
      <ActivityNotices notices={bookingNotices} onOpen={openBooking} onDismiss={dismissBooking} />
    </div>
  )
}

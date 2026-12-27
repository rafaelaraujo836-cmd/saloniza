"use client"

import { useEffect, useMemo, useRef, useState } from "react"
import { ChevronDown } from "lucide-react"
import { createPublicBookingClient } from "@/lib/supabase/client"
import { availableChainSlots, availableSlots, chainStarts, hoursForDate, isPastStart, normalizeDayHours, saoPauloClock, type BusyBlock } from "@/lib/booking"
import type { DayHours } from "@/lib/types"
import { CpfInput } from "@/components/salon/cpf-input"
import { bookingCodeIsComplete, normalizeBookingCode } from "@/lib/booking-access"
import { digitsOnly, formatBRL, formatDuration, initials, maskPhone, whatsappHref } from "@/lib/format"
import { DateInput } from "@/components/salon/date-input"
import { PrivacyLink } from "@/components/legal/privacy-link"
import { ThemeToggle } from "@/components/theme-toggle"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { cn } from "@/lib/utils"

type CatalogService = {
  id: string
  name: string
  price: number
  duration_minutes: number
  employee_id: string | null
  employee_name: string | null
  employee_ids?: string[]
}

type CatalogEmployee = { id: string; name: string; highlight?: boolean; tags?: string[] }
type CatalogProduct = { id: string; name: string; description: string; price: number; photo_url: string | null }
type CatalogShot = { id: string; service: string; before_url: string; after_url: string }

type Catalog = {
  name: string
  logo_url: string | null
  cover_url: string | null
  enabled: boolean
  opens_at: string
  closes_at: string
  open_days: number[]
  day_hours: DayHours[]
  services: CatalogService[]
  employees: CatalogEmployee[]
  address?: string
  highlights?: string
  whatsapp?: string | null
  products?: CatalogProduct[]
  portfolio?: CatalogShot[]
}

type HeldBooking = {
  id: string
  token: string
  date: string
  time: string
  employeeId: string | null
  durationMinutes: number
}

const fieldClass =
  "h-9 w-full rounded-md border border-input bg-transparent px-3 text-sm outline-none focus-visible:border-ring focus-visible:ring-ring/50 focus-visible:ring-[3px]"

function staffIds(service: CatalogService | null) {
  const listed = (service?.employee_ids || []).filter(Boolean)
  if (listed.length > 0) return [...new Set(listed)]
  return service?.employee_id ? [service.employee_id] : []
}

function asBusyRows(data: unknown) {
  let value = data
  if (typeof value === "string") {
    try {
      value = JSON.parse(value)
    } catch {
      return []
    }
  }
  if (Array.isArray(value)) return value
  if (value && typeof value === "object" && "starts_at" in value) return [value]
  return []
}

export function PublicBooking({ slug }: { slug: string }) {
  const [catalog, setCatalog] = useState<Catalog | null>(null)
  const [missing, setMissing] = useState(false)
  const [servicesOpen, setServicesOpen] = useState(false)
  const [serviceCount, setServiceCount] = useState<"one" | "many" | null>(null)
  const [serviceId, setServiceId] = useState("")
  const [picked, setPicked] = useState<{ id: string; employeeId: string }[]>([])
  const [employeeId, setEmployeeId] = useState("")
  const [now, setNow] = useState(() => new Date())
  const [date, setDate] = useState(() => saoPauloClock().date)
  const [blocks, setBlocks] = useState<BusyBlock[]>([])
  const [busyState, setBusyState] = useState<"loading" | "ready" | "error">("loading")
  const [time, setTime] = useState("")
  const [name, setName] = useState("")
  const [cpf, setCpf] = useState("")
  const [ddd, setDdd] = useState("")
  const phoneRef = useRef<HTMLInputElement>(null)
  const [phoneNumber, setPhoneNumber] = useState("")
  const [accessCode, setAccessCode] = useState("")
  const [confirmationCodes, setConfirmationCodes] = useState<{ id: string; service: string; token: string }[]>([])
  const [mine, setMine] = useState<{ id: string; service: string; scheduled_at: string; starts_at: string; employee: string | null }[]>([])
  const [mineNote, setMineNote] = useState("")
  const [refreshKey, setRefreshKey] = useState(0)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState("")
  const [done, setDone] = useState(false)
  const [held, setHeld] = useState<HeldBooking | null>(null)

  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 30_000)
    return () => window.clearInterval(timer)
  }, [])

  const service = catalog?.services.find((item) => item.id === serviceId) || null
  const staff = staffIds(service)
  const lockedEmployee = staff.length === 1 ? staff[0] : ""
  const chosenEmployee = lockedEmployee || employeeId
  const employeeChoices = staff.length > 1 ? (catalog?.employees || []).filter((item) => staff.includes(item.id)) : catalog?.employees || []

  useEffect(() => {
    const supabase = createPublicBookingClient()
    supabase.rpc("public_booking_catalog", { p_slug: slug }).then(({ data, error: loadError }) => {
      if (loadError || !data) {
        setMissing(true)
        return
      }
      const page = data as Catalog
      page.day_hours = normalizeDayHours(page.day_hours, page.opens_at, page.closes_at, page.open_days)
      page.services = (page.services || []).map((item) => ({
        ...item,
        employee_ids: Array.isArray(item.employee_ids) ? item.employee_ids : item.employee_id ? [item.employee_id] : [],
      }))
      setCatalog(page)
      const params = new URLSearchParams(window.location.search)
      const wantedService = params.get("servico")
      const wantedStaff = params.get("profissional")
      if (wantedService && page.services.some((item) => item.id === wantedService)) {
        setServiceId(wantedService)
        setServiceCount("one")
      }
      if (wantedStaff && page.employees.some((item) => item.id === wantedStaff)) setEmployeeId(wantedStaff)
    })
  }, [slug])

  useEffect(() => {
    if (!catalog?.enabled || !date) return
    let cancelled = false
    setBusyState("loading")
    setBlocks([])
    setTime("")
    const supabase = createPublicBookingClient()
    supabase.rpc("public_booking_busy", { p_slug: slug, p_date: date }).then(({ data, error: loadError }) => {
      if (cancelled) return
      if (loadError) {
        setBlocks([])
        setBusyState("error")
        return
      }
      const rows = asBusyRows(data) as { employee_id: string | null; starts_at: string; duration_minutes: number }[]
      setBlocks(
        rows.map((row) => ({
          employeeId: row.employee_id,
          startsAt: String(row.starts_at || "").slice(0, 5),
          durationMinutes: Number(row.duration_minutes) || 0,
        })),
      )
      setBusyState("ready")
    })
    return () => {
      cancelled = true
    }
  }, [catalog?.enabled, date, slug, refreshKey])

  const phoneDigits = `${digitsOnly(ddd)}${digitsOnly(phoneNumber)}`

  const bookingCode = normalizeBookingCode(accessCode)
  const codeReady = bookingCodeIsComplete(accessCode)

  useEffect(() => {
    if (phoneDigits.length < 10 || !codeReady) {
      setMine([])
      if (phoneDigits.length < 10) setMineNote("")
      return
    }
    let cancelled = false
    const timer = window.setTimeout(() => {
      const supabase = createPublicBookingClient()
      supabase.rpc("public_my_bookings", { p_slug: slug, p_phone: phoneDigits, p_code: bookingCode }).then(({ data, error: loadError }) => {
        if (cancelled) return
        if (loadError) {
          setMine([])
          setMineNote("Não foi possível consultar o horário.")
          return
        }
        const rows = Array.isArray(data) ? data : []
        setMine(rows)
        setMineNote(rows.length === 0 ? "Não encontrei horário com este telefone e este código." : "")
      })
    }, 400)
    return () => {
      cancelled = true
      window.clearTimeout(timer)
    }
  }, [bookingCode, codeReady, phoneDigits, slug, refreshKey])

  const daySchedule = catalog ? hoursForDate(catalog.day_hours, date) : null

  const chain = held
    ? service ? [{ service, employeeId: chosenEmployee }] : []
    : picked.flatMap((item) => {
        const found = catalog?.services.find((entry) => entry.id === item.id)
        if (!found) return []
        const ids = staffIds(found)
        const employee = ids.length === 1 ? ids[0] : ids.length > 1 ? (ids.includes(item.employeeId) ? item.employeeId : "") : item.employeeId
        return [{ service: found, employeeId: employee }]
      })
  const chainReady = chain.length > 0 && chain.every((item) => !catalog?.employees.length || item.employeeId)

  const slotsState = useMemo(() => {
    if (!catalog || !daySchedule || busyState !== "ready" || !chainReady) return { visible: [], pastOnly: false }
    let skippedHeld = false
    const visibleBlocks = blocks.filter((block) => {
      if (skippedHeld || !held || held.date !== date) return true
      const sameSlot =
        block.startsAt.slice(0, 5) === held.time.slice(0, 5) &&
        block.durationMinutes === held.durationMinutes &&
        (block.employeeId || null) === (held.employeeId || null)
      if (!sameSlot) return true
      skippedHeld = true
      return false
    })
    const offered = held
      ? availableSlots({
          opensAt: daySchedule.opens_at,
          closesAt: daySchedule.closes_at,
          durationMinutes: chain[0].service.duration_minutes,
          employeeId: chain[0].employeeId || null,
          blocks: visibleBlocks,
        })
      : availableChainSlots({
          opensAt: daySchedule.opens_at,
          closesAt: daySchedule.closes_at,
          segments: chain.map((item) => ({
            employeeId: item.employeeId || null,
            durationMinutes: item.service.duration_minutes,
          })),
          blocks: visibleBlocks,
        })
    const visible = offered.filter((slot) => !isPastStart(date, slot, now))
    return { visible, pastOnly: offered.length > 0 && visible.length === 0 }
  }, [blocks, busyState, catalog, chain, chainReady, date, daySchedule, held, now])

  const slots = slotsState.visible

  function onDateChange(value: string) {
    setDate(value)
    setBlocks([])
    setTime("")
    setBusyState("loading")
  }

  async function onSubmit(event: React.FormEvent) {
    event.preventDefault()
    if ((!held && chain.length === 0) || (held && !service) || !time || busyState !== "ready") {
      setError("Escolha o serviço e um horário livre.")
      return
    }
    if (!chainReady) {
      setError("Escolha a profissional de cada serviço.")
      return
    }
    if (!isSlotStillFree()) {
      setTime("")
      setError("Esse horário acabou de ser ocupado. Escolha outro.")
      return
    }
    if (digitsOnly(cpf).length > 0 && digitsOnly(cpf).length !== 11) {
      setError("O CPF precisa ter 11 números ou ficar em branco.")
      return
    }
    if (ddd.length !== 2 || digitsOnly(phoneNumber).length !== 9) {
      setError("Informe o DDD com 2 números e o WhatsApp com 9 números.")
      return
    }
    setPending(true)
    setError("")
    const supabase = createPublicBookingClient()
    const payload = {
      p_slug: slug,
      p_service_id: (held ? service?.id : chain[0]?.service.id) || "",
      p_employee_id: (held ? chosenEmployee : chain[0]?.employeeId) || null,
      p_date: date,
      p_time: time,
      p_name: name,
      p_phone: maskPhone(`${ddd}${digitsOnly(phoneNumber)}`),
      p_cpf: cpf,
    }
    const { data, error: saveError } = held
      ? await supabase.rpc("public_move_slot", { ...payload, p_appointment_id: held.id, p_token: held.token })
      : chain.length > 1
        ? await supabase.rpc("public_book_chain", {
            p_slug: slug,
            p_date: date,
            p_time: time,
            p_items: chain.map((item) => ({ service_id: item.service.id, employee_id: item.employeeId || null })),
            p_name: name,
            p_phone: maskPhone(`${ddd}${digitsOnly(phoneNumber)}`),
            p_cpf: cpf,
          })
        : await supabase.rpc("public_book_slot", {
            ...payload,
            p_service_id: chain[0].service.id,
            p_employee_id: chain[0].employeeId || null,
          })
    setPending(false)
    const result = data as { ok?: boolean; error?: string; id?: string; token?: string; bookings?: { id?: string; token?: string; service_name?: string }[] } | null
    if (saveError || !result?.ok) {
      setError(result?.error || saveError?.message || "Não foi possível agendar.")
      return
    }
    const codes = Array.isArray(result.bookings)
      ? result.bookings.flatMap((item) => (
          item && typeof item.id === "string" && typeof item.token === "string"
            ? [{ id: item.id, service: item.service_name || "", token: item.token }]
            : []
        ))
      : result.id && result.token
        ? [{ id: result.id, service: "", token: result.token }]
        : []
    setConfirmationCodes(codes)
    if (codes[0]) setAccessCode(codes[0].token)
    if (held && result.id && result.token && service) {
      setHeld({
        id: result.id,
        token: result.token,
        date,
        time,
        employeeId: chosenEmployee || null,
        durationMinutes: service.duration_minutes,
      })
    } else if (!held && chain.length === 1 && result.id && result.token) {
      setHeld({
        id: result.id,
        token: result.token,
        date,
        time,
        employeeId: chain[0].employeeId || null,
        durationMinutes: chain[0].service.duration_minutes,
      })
    }
    setDone(true)
  }

  function changeTime() {
    setDone(false)
    setTime("")
    setError("")
  }

  function bookAnother() {
    setHeld(null)
    setDone(false)
    setTime("")
    setError("")
  }

  function isSlotStillFree() {
    if (!chainReady) return false
    return slots.includes(time)
  }

  if (missing) {
    return <Shell title="Link inválido" text="Peça um novo link para o salão." />
  }
  if (!catalog) {
    return <Shell title="Carregando" text="Buscando horários do salão..." />
  }
  if (!catalog.enabled) {
    return <Shell name={catalog.name} title={catalog.name} text="O agendamento online está pausado." logo={catalog.logo_url} cover={catalog.cover_url} />
  }
  const bookedLabel = chain.length
    ? chain.map((item, index) => `${chainStarts(time, chain.map((entry) => entry.service.duration_minutes))[index]} ${item.service.name}`).join(", ")
    : service?.name || "Atendimento"
  if (done && (service || chain.length > 0)) {
    return (
      <Shell
        name={catalog.name}
        title="Horário reservado"
        text={`${bookedLabel} em ${date.split("-").reverse().join("/")}. O salão já vê esse horário na agenda.`}
        logo={catalog.logo_url}
        cover={catalog.cover_url}
      >
        <div className="space-y-2">
          {confirmationCodes.length > 0 ? (
            <div className="space-y-2 rounded-lg border border-border bg-background/50 p-3">
              <p className="text-sm font-medium text-foreground">Guarde o código deste horário</p>
              <p className="text-xs text-muted-foreground">Ele confirma que o horário é seu. O telefone sozinho não mostra nem cancela o agendamento.</p>
              {confirmationCodes.map((item) => (
                <p key={item.id} className="break-all font-mono text-sm text-foreground">
                  {item.service ? `${item.service}: ` : ""}{item.token}
                </p>
              ))}
            </div>
          ) : null}
          {chain.length < 2 ? (
          <Button type="button" className="w-full" onClick={changeTime}>
            Mudar este horário
          </Button>
          ) : null}
          <Button type="button" variant="outline" className="w-full" onClick={bookAnother}>
            Agendar outro horário
          </Button>
        </div>
      </Shell>
    )
  }

  const dayOpen = Boolean(daySchedule)
  const needsEmployee = Boolean(service && !lockedEmployee && employeeChoices.length > 0)

  return (
    <div className="flex min-h-screen flex-col items-center bg-background p-4 sm:p-6">
      <form onSubmit={onSubmit} className="my-auto w-full max-w-md overflow-hidden rounded-xl border border-border bg-card">
        <SalonBanner name={catalog.name} logo={catalog.logo_url} cover={catalog.cover_url} />
        <div className="space-y-6 p-5 sm:p-8">
        {catalog.highlights ? <p className="text-sm text-foreground">{catalog.highlights}</p> : null}
        {catalog.address ? <p className="text-sm text-muted-foreground">{catalog.address}</p> : null}
        {(catalog.employees || []).some((item) => item.highlight || (item.tags || []).length) ? (
          <ul className="space-y-1 text-sm">
            {(catalog.employees || []).filter((item) => item.highlight || (item.tags || []).length).map((item) => (
              <li key={item.id}>{item.name}{(item.tags || []).length ? ` · ${(item.tags || []).join(", ")}` : ""}</li>
            ))}
          </ul>
        ) : null}
        <div className="space-y-1">
          <p className="text-sm text-muted-foreground">
            {daySchedule ? `Neste dia, ${daySchedule.opens_at}–${daySchedule.closes_at}` : "Fechado neste dia"}
          </p>
          {held ? (
            <p className="text-sm text-muted-foreground">
              Você está mudando o horário das {held.time}. Ele continua reservado até confirmar o novo.
            </p>
          ) : null}
        </div>

        {held ? (
        <div className="space-y-2">
          <Label htmlFor="booking-service">Serviço</Label>
          <button
            id="booking-service"
            type="button"
            aria-expanded={servicesOpen}
            onClick={() => setServicesOpen((open) => !open)}
            className={cn(fieldClass, "flex items-center justify-between gap-3 text-left")}
          >
            <span className={cn("truncate", service ? "text-foreground" : "text-muted-foreground")}>
              {service ? service.name : "Selecione o serviço"}
            </span>
            <ChevronDown className={cn("size-4 shrink-0 text-muted-foreground transition-transform", servicesOpen && "rotate-180")} />
          </button>
          {service && !servicesOpen ? (
            <p className="text-xs text-muted-foreground">
              {formatDuration(service.duration_minutes)} · {formatBRL(Number(service.price))}
              {staff.length === 1 && service.employee_name ? ` · ${service.employee_name}` : ""}
              {staff.length > 1 ? ` · ${employeeChoices.map((item) => item.name).join(", ")}` : ""}
            </p>
          ) : null}
          {servicesOpen ? (
            <ul className="overflow-hidden rounded-md border border-border bg-card">
              {catalog.services.map((item) => (
                <li key={item.id} className="border-b border-border last:border-b-0">
                  <button
                    type="button"
                    onClick={() => {
                      setServiceId(item.id)
                      const nextStaff = staffIds(item)
                      setEmployeeId(nextStaff.length === 1 ? nextStaff[0] : "")
                      setTime("")
                      setServicesOpen(false)
                    }}
                    className={cn(
                      "w-full px-3 py-2.5 text-left hover:bg-muted",
                      serviceId === item.id && "bg-secondary",
                    )}
                  >
                    <span className="flex items-center justify-between gap-3">
                      <span className="font-medium text-foreground">{item.name}</span>
                      <span className="text-sm font-semibold text-foreground">{formatBRL(Number(item.price))}</span>
                    </span>
                    <span className="mt-0.5 block text-xs text-muted-foreground">
                      {formatDuration(item.duration_minutes)}
                      {staffIds(item).length === 1 && item.employee_name ? ` · ${item.employee_name}` : ""}
                      {staffIds(item).length > 1 ? " · várias profissionais" : ""}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          ) : null}
        </div>
        ) : (
        <div className="space-y-2">
          <Label>Serviços</Label>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => {
                setServiceCount("one")
                setPicked((current) => current.slice(0, 1))
                setServicesOpen(true)
                setTime("")
              }}
              className={cn(
                "rounded-md border px-3 py-2 text-sm",
                serviceCount === "one" ? "border-primary bg-primary text-primary-foreground" : "border-border bg-background",
              )}
            >
              Um serviço
            </button>
            <button
              type="button"
              onClick={() => {
                setServiceCount("many")
                setServicesOpen(true)
                setTime("")
              }}
              className={cn(
                "rounded-md border px-3 py-2 text-sm",
                serviceCount === "many" ? "border-primary bg-primary text-primary-foreground" : "border-border bg-background",
              )}
            >
              Mais serviços
            </button>
          </div>
          {serviceCount ? (
            <>
              <p className="text-xs text-muted-foreground">
                {serviceCount === "one"
                  ? "Abra a lista e escolha um serviço."
                  : "Abra a lista e marque na ordem. O próximo só aparece se a profissional estiver livre quando o anterior terminar."}
              </p>
              <button
                type="button"
                aria-expanded={servicesOpen}
                onClick={() => setServicesOpen((open) => !open)}
                className={cn(fieldClass, "flex items-center justify-between gap-3 text-left")}
              >
                <span className={cn("truncate", picked.length ? "text-foreground" : "text-muted-foreground")}>
                  {serviceCount === "one"
                    ? (catalog.services.find((item) => item.id === picked[0]?.id)?.name || "Escolha o serviço")
                    : (picked.length ? `${picked.length} serviço${picked.length > 1 ? "s" : ""}` : "Escolha os serviços")}
                </span>
                <ChevronDown className={cn("size-4 shrink-0 text-muted-foreground transition-transform", servicesOpen && "rotate-180")} />
              </button>
              {servicesOpen ? (
                <ul className="max-h-64 space-y-1 overflow-y-auto rounded-md border border-border p-2">
                  {catalog.services.map((item) => {
                    const selected = picked.find((entry) => entry.id === item.id)
                    const ids = staffIds(item)
                    const choices = ids.length > 1
                      ? catalog.employees.filter((employee) => ids.includes(employee.id))
                      : ids.length === 0
                        ? catalog.employees
                        : []
                    return (
                      <li key={item.id} className="rounded-md px-2 py-1.5">
                        <label className="flex cursor-pointer items-center justify-between gap-3">
                          <span className="flex items-center gap-2 text-sm">
                            <input
                              type={serviceCount === "one" ? "radio" : "checkbox"}
                              name="booking-services"
                              checked={Boolean(selected)}
                              onChange={() => {
                                const next = { id: item.id, employeeId: ids.length === 1 ? ids[0] : "" }
                                setPicked((current) => {
                                  if (serviceCount === "one") return [next]
                                  return current.some((entry) => entry.id === item.id)
                                    ? current.filter((entry) => entry.id !== item.id)
                                    : [...current, next]
                                })
                                if (serviceCount === "one") setServicesOpen(false)
                                setTime("")
                              }}
                            />
                            {item.name}
                          </span>
                          <span className="text-xs text-muted-foreground">{formatDuration(item.duration_minutes)} · {formatBRL(Number(item.price))}</span>
                        </label>
                        {selected && choices.length > 0 ? (
                          <select
                            value={selected.employeeId}
                            onChange={(event) => {
                              const value = event.target.value
                              setPicked((current) => current.map((entry) => entry.id === item.id ? { ...entry, employeeId: value } : entry))
                              setTime("")
                            }}
                            className={cn(fieldClass, "mt-2")}
                          >
                            <option value="">Profissional</option>
                            {choices.map((employee) => (
                              <option key={employee.id} value={employee.id}>{employee.name}</option>
                            ))}
                          </select>
                        ) : null}
                      </li>
                    )
                  })}
                </ul>
              ) : picked.length > 0 ? (
                <div className="space-y-2">
                  {picked.map((entry) => {
                    const item = catalog.services.find((service) => service.id === entry.id)
                    if (!item) return null
                    const ids = staffIds(item)
                    const choices = ids.length > 1
                      ? catalog.employees.filter((employee) => ids.includes(employee.id))
                      : ids.length === 0
                        ? catalog.employees
                        : []
                    if (choices.length === 0) return null
                    return (
                      <div key={entry.id} className="space-y-1">
                        {serviceCount === "many" ? <p className="text-xs text-muted-foreground">{item.name}</p> : null}
                        <select
                          value={entry.employeeId}
                          onChange={(event) => {
                            const value = event.target.value
                            setPicked((current) => current.map((row) => row.id === entry.id ? { ...row, employeeId: value } : row))
                            setTime("")
                          }}
                          className={fieldClass}
                        >
                          <option value="">Profissional</option>
                          {choices.map((employee) => (
                            <option key={employee.id} value={employee.id}>{employee.name}</option>
                          ))}
                        </select>
                      </div>
                    )
                  })}
                </div>
              ) : null}
              {chain.length > 1 && time ? (
                <p className="text-xs text-muted-foreground">
                  {chain.map((item, index) => `${chainStarts(time, chain.map((entry) => entry.service.duration_minutes))[index]} ${item.service.name}`).join(" · ")}
                </p>
              ) : null}
            </>
          ) : (
            <p className="text-xs text-muted-foreground">Escolha um serviço ou mais de um. A lista abre em seguida.</p>
          )}
        </div>
        )}

        {held && needsEmployee ? (
          <div className="space-y-2">
            <Label htmlFor="booking-employee">Profissional</Label>
            <select
              id="booking-employee"
              value={employeeId}
              onChange={(event) => {
                setEmployeeId(event.target.value)
                setTime("")
              }}
              className={fieldClass}
              required
            >
              <option value="">Selecione</option>
              {employeeChoices.map((employee) => (
                <option key={employee.id} value={employee.id}>
                  {employee.name}
                </option>
              ))}
            </select>
          </div>
        ) : null}

        <div className="space-y-2">
          <Label htmlFor="booking-date">Data</Label>
          <DateInput id="booking-date" value={date} min={saoPauloClock(now).date} onChange={onDateChange} required />
        </div>

        <div className="space-y-2">
          <h2 className="text-sm font-medium text-foreground">Horários livres</h2>
          {chain.length === 0 ? (
            <p className="text-sm text-muted-foreground">Escolha um serviço para ver os horários.</p>
          ) : !chainReady ? (
            <p className="text-sm text-muted-foreground">Escolha a profissional para ver os horários dela.</p>
          ) : !dayOpen ? (
            <p className="text-sm text-muted-foreground">O salão não funciona neste dia.</p>
          ) : busyState === "loading" ? (
            <p className="text-sm text-muted-foreground">Conferindo a agenda...</p>
          ) : busyState === "error" ? (
            <p className="text-sm text-destructive">Não consegui ver a agenda. Atualize a página e tente de novo.</p>
          ) : slots.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              {slotsState.pastOnly
                ? "Os horários livres deste dia já passaram."
                : chain.length > 1
                  ? "Nenhum horário livre em que todos os serviços caibam em sequência."
                  : "Nenhum horário cabe nesse dia para a duração deste serviço."}
            </p>
          ) : (
            <div className="flex flex-wrap gap-2">
              {slots.map((slot) => (
                <button
                  key={slot}
                  type="button"
                  onClick={() => setTime(slot)}
                  className={cn(
                    "rounded-lg border px-3 py-1.5 text-sm",
                    time === slot ? "border-primary bg-primary text-primary-foreground" : "border-border bg-background",
                  )}
                >
                  {slot}
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="booking-name">Nome</Label>
            <Input id="booking-name" value={name} onChange={(event) => setName(event.target.value)} required />
          </div>
          <div className="space-y-2">
            <Label htmlFor="booking-cpf">CPF (opcional)</Label>
            <CpfInput id="booking-cpf" value={cpf} onChange={setCpf} />
          </div>
          <div className="space-y-2">
            <Label htmlFor="booking-phone">WhatsApp</Label>
            <div className="flex gap-2">
              <Input
                id="booking-ddd"
                inputMode="numeric"
                autoComplete="tel-area-code"
                aria-label="DDD"
                className="w-20 shrink-0"
                value={ddd}
                maxLength={2}
                placeholder="DDD"
                onChange={(event) => {
                  const next = digitsOnly(event.target.value).slice(0, 2)
                  setDdd(next)
                  if (ddd.length < 2 && next.length === 2) phoneRef.current?.focus()
                }}
                required
              />
              <Input
                id="booking-phone"
                ref={phoneRef}
                inputMode="numeric"
                autoComplete="tel-national"
                aria-label="Número do WhatsApp"
                value={phoneNumber}
                maxLength={10}
                placeholder="99999-9999"
                onChange={(event) => {
                  const digits = digitsOnly(event.target.value).slice(0, 9)
                  const formatted = digits.length > 5 ? `${digits.slice(0, 5)}-${digits.slice(5)}` : digits
                  setPhoneNumber(formatted)
                }}
                required
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="booking-code">Código do horário</Label>
              <Input
                id="booking-code"
                value={accessCode}
                autoComplete="off"
                spellCheck={false}
                placeholder="Código da confirmação"
                onChange={(event) => setAccessCode(event.target.value)}
              />
              {phoneDigits.length >= 10 && !codeReady ? (
                <p className="text-xs text-muted-foreground">Informe o código da confirmação para ver ou cancelar um horário.</p>
              ) : null}
            </div>
            {mine.length > 0 ? (
              <div className="space-y-2 rounded-lg border border-border bg-background/50 p-3">
                <p className="text-sm font-medium text-foreground">Você já tem horário</p>
                {mine.map((row) => (
                  <div key={row.id} className="rounded-md border border-border px-3 py-2">
                    <p className="text-sm font-medium text-foreground">{row.service}</p>
                    <p className="text-xs text-muted-foreground">
                      {String(row.scheduled_at).split("-").reverse().join("/")} às {String(row.starts_at).slice(0, 5)}
                      {row.employee ? ` · ${row.employee}` : ""}
                    </p>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="mt-2"
                      disabled={pending}
                      onClick={async () => {
                        const supabase = createPublicBookingClient()
                        const result = await supabase.rpc("public_cancel_booking", { p_slug: slug, p_phone: phoneDigits, p_id: row.id, p_code: bookingCode })
                        if (result.error || result.data !== true) {
                          setMineNote("Não foi possível cancelar esse horário.")
                          return
                        }
                        setMineNote("Horário cancelado.")
                        setRefreshKey((value) => value + 1)
                      }}
                    >
                      Cancelar este horário
                    </Button>
                  </div>
                ))}
              </div>
            ) : null}
            {mineNote ? <p className="text-sm text-muted-foreground">{mineNote}</p> : null}
          </div>
        </div>

        {error ? <p className="text-sm text-destructive">{error}</p> : null}
        <Button type="submit" disabled={pending || !time || busyState !== "ready"} className="w-full">
          {pending ? "Reservando..." : held ? "Salvar novo horário" : "Confirmar agendamento"}
        </Button>
        </div>
      </form>
      <ShowcaseExtra catalog={catalog} />
      <PrivacyLink className="mt-4" />
    </div>
  )
}

function ShowcaseExtra({ catalog }: { catalog: Catalog }) {
  const products = catalog.products || []
  const shots = catalog.portfolio || []
  const contact = whatsappHref(catalog.whatsapp || "")
  if (!products.length && !shots.length) return null
  return (
    <div className="mt-4 w-full max-w-md space-y-4">
      {products.length ? (
        <section className="rounded-xl border border-border bg-card p-4">
          <h2 className="text-base font-semibold">Produtos</h2>
          <ul className="mt-3 space-y-3">
            {products.map((product) => (
              <li key={product.id} className="flex items-center justify-between gap-3 text-sm">
                <span>
                  <span className="font-medium">{product.name}</span>
                  <span className="mt-0.5 block text-muted-foreground">{formatBRL(Number(product.price))}</span>
                </span>
                {contact ? <a className="text-primary" href={contact} target="_blank" rel="noreferrer">Chamar no WhatsApp</a> : null}
              </li>
            ))}
          </ul>
        </section>
      ) : null}
      {shots.length ? (
        <section className="rounded-xl border border-border bg-card p-4">
          <h2 className="text-base font-semibold">Portfólio</h2>
          <div className="mt-3 grid grid-cols-2 gap-2">
            {shots.map((shot) => (
              <figure key={shot.id}>
                <img src={shot.after_url} alt="" className="aspect-square w-full rounded-lg object-cover" />
                {shot.service ? <figcaption className="mt-1 text-xs text-muted-foreground">{shot.service}</figcaption> : null}
              </figure>
            ))}
          </div>
        </section>
      ) : null}
    </div>
  )
}

function SalonBanner({ name, logo, cover }: { name: string; logo: string | null; cover: string | null }) {
  return (
    <div>
      <div className={cn("relative bg-secondary", cover ? "h-36" : "h-16")}>
        {cover ? <img src={cover} alt="" className="h-full w-full object-cover" /> : null}
        <div className="absolute bottom-0 left-6 translate-y-1/2">
          <div className="flex h-20 w-20 items-center justify-center overflow-hidden rounded-full border-4 border-card bg-secondary text-lg font-semibold text-muted-foreground">
            {logo ? <img src={logo} alt="" className="h-full w-full object-cover" /> : initials(name)}
          </div>
        </div>
      </div>
      <div className="flex items-start justify-between gap-3 px-5 pt-12 sm:px-8">
        <div className="min-w-0">
          <p className="text-sm text-primary">Agendamento</p>
          <h1 className="text-xl font-semibold text-foreground">{name}</h1>
        </div>
        <ThemeToggle className="h-8 w-8" />
      </div>
    </div>
  )
}

function Shell({
  title,
  text,
  children,
  name,
  logo,
  cover,
}: {
  title: string
  text: string
  children?: React.ReactNode
  name?: string
  logo?: string | null
  cover?: string | null
}) {
  const showImage = Boolean(logo || cover)
  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-4 bg-background p-4 sm:p-6">
      <div className="w-full max-w-md overflow-hidden rounded-xl border border-border bg-card text-center">
        {showImage ? <SalonBanner name={name || title} logo={logo || null} cover={cover || null} /> : null}
        <div className="space-y-4 p-5 sm:p-8">
          {showImage && title === (name || title) ? null : <h1 className="text-xl font-semibold text-foreground">{title}</h1>}
          <p className="text-sm text-muted-foreground">{text}</p>
          {children}
        </div>
      </div>
      <PrivacyLink />
    </div>
  )
}

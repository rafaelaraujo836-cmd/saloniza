"use client"

import { useEffect, useMemo, useState } from "react"
import { Plus, Trash2, X } from "lucide-react"
import { toast } from "sonner"
import { DateInput } from "@/components/salon/date-input"
import { ListAvatar } from "@/components/salon/list-avatar"
import { ScheduleMonthCalendar, type ViewMonth } from "@/components/salon/schedule-month-calendar"
import { useSalon } from "@/components/salon/salon-provider"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { hoursForDate, isPastStart, normalizeDayHours } from "@/lib/booking"
import { fillBookingWhatsAppMessage, formatAppointmentDate, formatBRL, formatDuration, formatShortDate, maskPhone, parseISODate, toISODate, whatsappMessageHref } from "@/lib/format"
import { appointmentEmployeeId, serviceStaffIds } from "@/lib/service-staff"
import { cn } from "@/lib/utils"
import type { ServiceAppointment } from "@/lib/types"

function addDays(iso: string, days: number) {
  const date = new Date(`${iso}T12:00:00`)
  date.setDate(date.getDate() + days)
  return toISODate(date)
}

/** Faixa rolável de anos (só 3 visíveis no picker; o resto aparece ao scrollar). */
const YEAR_PADDING = 25

function resolveYearRange(appointments: ServiceAppointment[], viewYear: number) {
  const current = new Date().getFullYear()
  let min = viewYear - YEAR_PADDING
  let max = viewYear + YEAR_PADDING

  min = Math.min(min, current - YEAR_PADDING)
  max = Math.max(max, current + YEAR_PADDING)

  for (const item of appointments) {
    const y = parseISODate(item.scheduled_at).getFullYear()
    min = Math.min(min, y - 2)
    max = Math.max(max, y + 2)
  }

  return { min, max }
}

export function ScheduleSection({ focusDay = null, focusToken = 0 }: { focusDay?: string | null; focusToken?: number }) {
  const { appointments, clients, search, createAppointment, updateAppointment, deleteAppointment } = useSalon()
  const [target, setTarget] = useState<ServiceAppointment | "new" | null>(null)
  const [createOnDate, setCreateOnDate] = useState<string | null>(null)
  const [createAt, setCreateAt] = useState<string | null>(null)
  const [createEmployee, setCreateEmployee] = useState<string | null>(null)
  const [now, setNow] = useState(() => new Date())
  const today = toISODate(now)
  const [selectedDay, setSelectedDay] = useState(focusDay || today)
  const [viewMonth, setViewMonth] = useState<ViewMonth>(() => {
    const date = parseISODate(focusDay || today)
    return { year: date.getFullYear(), month: date.getMonth() }
  })
  useEffect(() => {
    if (!focusDay) return
    setSelectedDay(focusDay)
    const date = parseISODate(focusDay)
    setViewMonth({ year: date.getFullYear(), month: date.getMonth() })
  }, [focusDay, focusToken])
  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 30_000)
    return () => window.clearInterval(timer)
  }, [])

  const query = search.trim().toLowerCase()

  const filtered = useMemo(() => {
    if (!query) return appointments
    return appointments.filter((item) => {
      const client = clients.find((c) => c.id === item.client_id)
      return [item.service_name, client?.name || "", item.notes].join(" ").toLowerCase().includes(query)
    })
  }, [appointments, clients, query])

  const countsByDay = useMemo(() => {
    const map = new Map<string, number>()
    for (const item of filtered) {
      map.set(item.scheduled_at, (map.get(item.scheduled_at) || 0) + 1)
    }
    return map
  }, [filtered])

  const yearRange = useMemo(() => resolveYearRange(appointments, viewMonth.year), [appointments, viewMonth.year])

  const dayAppointments = useMemo(() => {
    const byTime = (a: ServiceAppointment, b: ServiceAppointment) =>
      a.starts_at.localeCompare(b.starts_at) || a.service_name.localeCompare(b.service_name, "pt-BR")
    const rows = filtered.filter((item) => item.scheduled_at === selectedDay)
    const waiting = rows.filter((item) => item.payment_status !== "paid").sort(byTime)
    const attended = rows.filter((item) => item.payment_status === "paid").sort(byTime)
    return { waiting, attended }
  }, [filtered, now, selectedDay])

  function openNew(onDate?: string, at?: string, employeeId?: string | null) {
    setCreateOnDate(onDate || selectedDay)
    setCreateAt(at || null)
    setCreateEmployee(employeeId ?? null)
    setTarget("new")
  }

  const dayRows = [...dayAppointments.waiting, ...dayAppointments.attended]

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-sm text-muted-foreground">
          Escolha o dia no calendário. A grade mostra cada profissional e o tempo do serviço.
        </p>
        <Button onClick={() => openNew()}>
          <Plus className="w-4 h-4" />
          Novo agendamento
        </Button>
      </div>

      <ScheduleMonthCalendar
        viewMonth={viewMonth}
        onViewMonthChange={setViewMonth}
        countsByDay={countsByDay}
        selectedIso={selectedDay}
        onSelectDay={(iso) => {
          setSelectedDay(iso)
          const date = parseISODate(iso)
          setViewMonth({ year: date.getFullYear(), month: date.getMonth() })
        }}
        yearRange={yearRange}
      />

      <DayBoard
        day={selectedDay}
        rows={dayRows}
        now={now}
        onOpen={(item) => setTarget(item)}
        onCreate={(time, employeeId) => openNew(selectedDay, time, employeeId)}
      />

      <AppointmentDialog
        key={target === "new" ? `new-appointment-${createOnDate || today}-${createAt || ""}-${createEmployee || ""}` : target?.id || "appointment-closed"}
        target={target}
        defaultScheduledAt={createOnDate || selectedDay}
        defaultStartsAt={createAt || undefined}
        defaultEmployeeId={createEmployee}
        onOpenChange={(open) => {
          if (!open) {
            setTarget(null)
            setCreateOnDate(null)
            setCreateAt(null)
            setCreateEmployee(null)
          }
        }}
        onCreate={createAppointment}
        onUpdate={updateAppointment}
        onDelete={deleteAppointment}
      />
    </div>
  )
}

function DayBoard({
  day,
  rows,
  now,
  onOpen,
  onCreate,
}: {
  day: string
  rows: ServiceAppointment[]
  now: Date
  onOpen: (item: ServiceAppointment) => void
  onCreate: (time: string, employeeId: string | null) => void
}) {
  const { salon, clients, services, employees } = useSalon()
  const schedule = hoursForDate(normalizeDayHours(salon.day_hours, salon.opens_at, salon.closes_at, salon.open_days), day)
  const openMin = clockMinutes(schedule?.opens_at || "08:00")
  const closeMin = Math.max(clockMinutes(schedule?.closes_at || "20:00"), openMin + 60)
  const px = 1.05
  const height = (closeMin - openMin) * px
  const columns = employees.map((employee) => ({ id: employee.id, name: employee.name }))
  if (columns.length === 0 || rows.some((item) => !item.employee_id)) {
    columns.push({ id: "", name: columns.length === 0 ? "Agenda" : "Sem profissional" })
  }
  const hours = Array.from({ length: Math.ceil((closeMin - openMin) / 60) + 1 }, (_, index) => openMin + index * 60).filter((minute) => minute <= closeMin)
  const today = toISODate(now) === day
  const nowMin = now.getHours() * 60 + now.getMinutes()

  function clickColumn(event: React.MouseEvent<HTMLDivElement>, employeeId: string) {
    if ((event.target as HTMLElement).closest("[data-appointment]")) return
    const rect = event.currentTarget.getBoundingClientRect()
    const raw = openMin + (event.clientY - rect.top) / px
    const snapped = Math.round(raw / 15) * 15
    const clamped = Math.min(closeMin - 15, Math.max(openMin, snapped))
    onCreate(minutesToClock(clamped), employeeId || null)
  }

  return (
    <section className="overflow-hidden rounded-xl border border-border bg-card">
      <div className="flex flex-col gap-2 border-b border-border px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-base font-semibold">{formatShortDate(day)}</h2>
          <p className="text-sm text-muted-foreground">
            {rows.length === 0 ? "Nenhum horário neste dia. Clique na coluna para marcar." : `${rows.length} horário${rows.length > 1 ? "s" : ""}`}
            {schedule ? ` · ${schedule.opens_at}–${schedule.closes_at}` : " · salão fechado neste dia"}
          </p>
        </div>
      </div>
      <div className="overflow-x-auto">
        <div className="min-w-[720px]">
          <div className="grid border-b border-border" style={{ gridTemplateColumns: `64px repeat(${columns.length}, minmax(160px, 1fr))` }}>
            <div />
            {columns.map((column) => (
              <div key={column.id || "none"} className="border-l border-border px-3 py-3">
                <p className="truncate text-sm font-semibold">{column.name}</p>
                <p className="text-xs text-muted-foreground">
                  {rows.filter((item) => (item.employee_id || "") === column.id).length} neste dia
                </p>
              </div>
            ))}
          </div>
          <div className="grid" style={{ gridTemplateColumns: `64px repeat(${columns.length}, minmax(160px, 1fr))` }}>
            <div className="relative" style={{ height }}>
              {hours.map((minute) => (
                <span key={minute} className="absolute right-2 -translate-y-1/2 text-[11px] text-muted-foreground" style={{ top: (minute - openMin) * px }}>
                  {minutesToClock(minute)}
                </span>
              ))}
            </div>
            {columns.map((column) => (
              <div
                key={column.id || "none"}
                className="relative border-l border-border"
                style={{ height }}
                onClick={(event) => clickColumn(event, column.id)}
              >
                {hours.map((minute) => (
                  <span key={minute} className="absolute inset-x-0 border-t border-border/70" style={{ top: (minute - openMin) * px }} />
                ))}
                {today && nowMin >= openMin && nowMin <= closeMin ? (
                  <span className="absolute inset-x-0 z-10 h-px bg-primary" style={{ top: (nowMin - openMin) * px }} />
                ) : null}
                {rows
                  .filter((item) => (item.employee_id || "") === column.id)
                  .map((item) => {
                    const start = Math.max(clockMinutes(item.starts_at), openMin)
                    const duration = item.duration_minutes || 60
                    const top = (start - openMin) * px
                    const blockHeight = Math.max(duration * px, 42)
                    const client = clients.find((entry) => entry.id === item.client_id)
                    const service = services.find((entry) => entry.id === item.service_id)
                    const attended = item.payment_status === "paid"
                    return (
                      <button
                        key={item.id}
                        type="button"
                        data-appointment
                        onClick={() => onOpen(item)}
                        className={cn(
                          "absolute inset-x-1 z-20 overflow-hidden rounded-md px-2 py-1 text-left text-xs shadow-sm",
                          attended ? "bg-secondary text-secondary-foreground" : "bg-primary text-primary-foreground",
                        )}
                        style={{ top, height: blockHeight }}
                      >
                        <span className="block truncate font-semibold">{client?.name || "Cliente"}</span>
                        <span className="block truncate opacity-90">{item.service_name}</span>
                        <span className="block truncate opacity-80">
                          {item.starts_at.slice(0, 5)} · {formatDuration(duration)}
                          {service ? ` · ${formatBRL(service.price)}` : ""}
                        </span>
                      </button>
                    )
                  })}
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  )
}

function clockMinutes(value: string) {
  const [hour, minute] = value.slice(0, 5).split(":").map(Number)
  return (hour || 0) * 60 + (minute || 0)
}

function minutesToClock(total: number) {
  const hour = Math.floor(total / 60)
  const minute = total % 60
  return `${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}`
}

function AppointmentRow({
  item,
  status,
  onOpen,
  onCancel,
}: {
  item: ServiceAppointment
  status?: string
  onOpen: () => void
  onCancel: (id: string) => Promise<void>
}) {
  const { clients, services, employees, salon } = useSalon()
  const [confirmCancel, setConfirmCancel] = useState(false)
  const [canceling, setCanceling] = useState(false)
  const client = clients.find((entry) => entry.id === item.client_id)
  const service = services.find((entry) => entry.id === item.service_id)
  const professional = employees.find((employee) => employee.id === item.employee_id)
  const phone = client?.phone ? maskPhone(client.phone) : ""
  const price = service ? formatBRL(service.price) : "A combinar"
  const when = formatAppointmentDate(item.scheduled_at)
  const time = item.starts_at.slice(0, 5)
  const whatsappHref = client?.phone
    ? whatsappMessageHref(
        client.phone,
        fillBookingWhatsAppMessage(salon.whatsapp_booking_message, {
          nome: client.name,
          salao: salon.name || "Salão",
          telefone: phone,
          servico: item.service_name,
          data: when,
          horario: time,
          valor: price,
          profissional: professional?.name || "A definir",
        }),
      )
    : null

  async function cancel() {
    setCanceling(true)
    try {
      await onCancel(item.id)
      toast.success("Agendamento cancelado")
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Não foi possível cancelar.")
      setCanceling(false)
    }
  }

  return (
    <div className="flex flex-col gap-4 bg-background/50 border border-border rounded-lg p-4 sm:flex-row sm:items-center">
      <button type="button" onClick={onOpen} className="min-w-0 flex-1 text-left">
        <div className="flex items-start gap-3">
          <ListAvatar photo={service?.photo_url || client?.photo_url || null} name={service?.name || client?.name || item.service_name} />
          <div className="min-w-0 flex-1 space-y-1">
            <p className="font-semibold text-foreground truncate">{client?.name || "Cliente removida"}</p>
            <p className="flex items-center gap-1.5 text-sm text-muted-foreground">
              <WhatsAppIcon className="size-3.5 text-[#6f9a78]" />
              <span>{phone || "Sem telefone"}</span>
            </p>
            <p className="text-sm text-muted-foreground truncate">
              {item.service_name}
              {professional ? ` · ${professional.name}` : ""}
            </p>
            <p className="text-sm text-foreground">{when} · {time} · {price}</p>
            {status ? <p className="text-sm text-foreground">{status}</p> : null}
            {item.notes ? <p className="text-xs text-muted-foreground line-clamp-2">{item.notes}</p> : null}
          </div>
        </div>
      </button>
      <div className="flex shrink-0 flex-wrap items-center gap-2">
        {whatsappHref ? (
          <a
            href={whatsappHref}
            target="_blank"
            rel="noreferrer"
            className="inline-flex h-9 items-center justify-center gap-2 rounded-md bg-[#2f6b4a] px-3 text-sm font-medium text-white"
          >
            <WhatsAppIcon className="size-4" />
            Chamar no WhatsApp
          </a>
        ) : null}
        {confirmCancel ? (
          <>
            <Button type="button" variant="destructive" size="sm" disabled={canceling} onClick={cancel}>
              {canceling ? "Cancelando..." : "Confirmar"}
            </Button>
            <Button type="button" variant="outline" size="sm" disabled={canceling} onClick={() => setConfirmCancel(false)}>
              Voltar
            </Button>
          </>
        ) : (
          <Button type="button" variant="outline" size="sm" onClick={() => setConfirmCancel(true)}>
            <X className="size-4" />
            Cancelar
          </Button>
        )}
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

function AppointmentDialog({
  target,
  defaultScheduledAt,
  defaultStartsAt,
  defaultEmployeeId,
  onOpenChange,
  onCreate,
  onUpdate,
  onDelete,
}: {
  target: ServiceAppointment | "new" | null
  defaultScheduledAt: string
  defaultStartsAt?: string
  defaultEmployeeId?: string | null
  onOpenChange: (open: boolean) => void
    onCreate: (input: {
    client_id: string
    service_id: string | null
    service_name: string
    scheduled_at: string
    starts_at: string
    duration_minutes: number
    employee_id: string | null
    notes: string
  }) => Promise<void>
  onUpdate: (id: string, input: {
    client_id: string
    service_id: string | null
    service_name: string
    scheduled_at: string
    starts_at: string
    duration_minutes: number
    employee_id: string | null
    notes: string
  }) => Promise<void>
  onDelete: (id: string) => Promise<void>
}) {
  const { clients, services, employees } = useSalon()
  const editing = target && target !== "new" ? target : null
  const [clientId, setClientId] = useState(editing?.client_id || "")
  const [serviceId, setServiceId] = useState(editing?.service_id || "")
  const [customName, setCustomName] = useState(editing && !editing.service_id ? editing.service_name : "")
  const [scheduledAt, setScheduledAt] = useState(editing?.scheduled_at || defaultScheduledAt)
  const [startsAt, setStartsAt] = useState(editing?.starts_at || defaultStartsAt || "09:00")
  const [employeeId, setEmployeeId] = useState(editing?.employee_id || defaultEmployeeId || "")
  const [notes, setNotes] = useState(editing?.notes || "")
  const [pending, setPending] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)

  async function onSubmit(event: React.FormEvent) {
    event.preventDefault()
    if (!clientId) {
      toast.error("Escolha a cliente.")
      return
    }
    const selected = services.find((item) => item.id === serviceId)
    const serviceName = selected?.name || customName.trim()
    if (!serviceName || !scheduledAt) {
      toast.error("Informe o serviço e a data.")
      return
    }
    const staff = serviceStaffIds(selected)
    const chosenEmployee = appointmentEmployeeId(selected, employeeId)
    if (staff.length > 1 && !chosenEmployee) {
      toast.error("Escolha a profissional deste serviço.")
      return
    }
    const input = {
      client_id: clientId,
      service_id: selected?.id || null,
      service_name: serviceName,
      scheduled_at: scheduledAt,
      starts_at: startsAt,
      duration_minutes: selected?.duration_minutes || editing?.duration_minutes || 60,
      employee_id: chosenEmployee,
      notes,
    }
    setPending(true)
    try {
      if (editing) await onUpdate(editing.id, input)
      else await onCreate(input)
      toast.success(editing ? "Agendamento atualizado" : "Agendamento criado")
      onOpenChange(false)
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Não foi possível salvar.")
    } finally {
      setPending(false)
    }
  }

  return (
    <Dialog open={target !== null} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg max-h-[85vh] overflow-y-auto">
        <form className="space-y-4" onSubmit={onSubmit}>
          <DialogHeader>
            <DialogTitle>{editing ? "Editar agendamento" : "Novo agendamento"}</DialogTitle>
          </DialogHeader>
          <div className="space-y-2">
            <Label htmlFor="appointment-client">Cliente</Label>
            <select
              id="appointment-client"
              value={clientId}
              onChange={(event) => setClientId(event.target.value)}
              className="h-9 w-full rounded-md border border-input bg-transparent px-3 text-sm"
              required
            >
              <option value="">Selecione</option>
              {clients.filter((client) => client.listed || client.id === clientId).map((client) => (
                <option key={client.id} value={client.id}>
                  {client.name}
                </option>
              ))}
            </select>
          </div>
          <div className="space-y-2">
            <Label htmlFor="appointment-service">Serviço do salão</Label>
            <select
              id="appointment-service"
              value={serviceId}
              onChange={(event) => {
                const nextId = event.target.value
                setServiceId(nextId)
                if (nextId) setCustomName("")
                const staff = serviceStaffIds(services.find((item) => item.id === nextId))
                if (staff.length === 1) setEmployeeId(staff[0])
                else if (staff.length > 1 && !staff.includes(employeeId)) setEmployeeId("")
              }}
              className="h-9 w-full rounded-md border border-input bg-transparent px-3 text-sm"
            >
              <option value="">Outro nome</option>
              {services.map((service) => (
                <option key={service.id} value={service.id}>
                  {service.name}
                </option>
              ))}
            </select>
          </div>
          {!serviceId ? (
            <div className="space-y-2">
              <Label htmlFor="appointment-custom">Nome do serviço</Label>
              <Input
                id="appointment-custom"
                value={customName}
                onChange={(event) => setCustomName(event.target.value)}
                placeholder="Escova, pacote noivo..."
              />
            </div>
          ) : null}
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-2">
              <Label htmlFor="appointment-date">Data</Label>
              <DateInput id="appointment-date" value={scheduledAt} onChange={setScheduledAt} required />
            </div>
            <div className="space-y-2">
              <Label htmlFor="appointment-time">Horário</Label>
              <Input id="appointment-time" type="time" value={startsAt} onChange={(event) => setStartsAt(event.target.value)} required />
            </div>
          </div>
          <div className="space-y-2">
            <Label htmlFor="appointment-employee">Profissional</Label>
            <select
              id="appointment-employee"
              value={employeeId}
              onChange={(event) => setEmployeeId(event.target.value)}
              className="h-9 w-full rounded-md border border-input bg-transparent px-3 text-sm"
            >
              <option value="">{serviceStaffIds(services.find((item) => item.id === serviceId)).length > 1 ? "Selecione" : "Sem profissional definida"}</option>
              {(serviceStaffIds(services.find((item) => item.id === serviceId)).length
                ? employees.filter((employee) => serviceStaffIds(services.find((item) => item.id === serviceId)).includes(employee.id))
                : employees
              ).map((employee) => (
                <option key={employee.id} value={employee.id}>{employee.name}</option>
              ))}
            </select>
          </div>
          <div className="space-y-2">
            <Label htmlFor="appointment-notes">Observações</Label>
            <Textarea id="appointment-notes" value={notes} onChange={(event) => setNotes(event.target.value)} placeholder="Horário preferido, combinações..." />
          </div>
          <DialogFooter className={editing ? "sm:justify-between" : undefined}>
            {editing ? (
              confirmDelete ? (
                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    variant="destructive"
                    disabled={pending}
                    onClick={async () => {
                      setPending(true)
                      try {
                        await onDelete(editing.id)
                        toast.success("Agendamento removido")
                        onOpenChange(false)
                      } catch (error) {
                        toast.error(error instanceof Error ? error.message : "Não foi possível remover.")
                      } finally {
                        setPending(false)
                      }
                    }}
                  >
                    Confirmar exclusão
                  </Button>
                  <Button type="button" variant="outline" disabled={pending} onClick={() => setConfirmDelete(false)}>
                    Cancelar
                  </Button>
                </div>
              ) : (
                <Button type="button" variant="destructive" disabled={pending} onClick={() => setConfirmDelete(true)}>
                  <Trash2 className="w-4 h-4" />
                  Excluir
                </Button>
              )
            ) : null}
            <Button type="submit" disabled={pending}>
              {pending ? "Salvando..." : "Salvar"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
"use client"

import { useEffect, useMemo, useState } from "react"
import { ChevronDown, Plus, Trash2 } from "lucide-react"
import { createClient } from "@/lib/supabase/client"
import { toast } from "sonner"
import { ClientPaymentDialog } from "@/components/salon/client-payment-dialog"
import { DateInput } from "@/components/salon/date-input"
import { MediaImage } from "@/components/salon/media-image"
import { PersonPhoto } from "@/components/salon/person-photo"
import { useSalon } from "@/components/salon/salon-provider"
import { planLabel } from "@/lib/plan-access"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { chainStarts, hoursForDate, isSlotFree, timeToMinutes } from "@/lib/booking"
import { CpfInput } from "@/components/salon/cpf-input"
import { digitsOnly, formatBRL, formatDuration, formatRecordDate, formatShortDate, initials, maskPhone, toISODate, whatsappHref } from "@/lib/format"
import { serviceStaffIds } from "@/lib/service-staff"
import { STAFF_ROLES } from "@/lib/characters"
import type { Client, Employee, EmployeeCommission } from "@/lib/types"
import { cn } from "@/lib/utils"

export function PeopleSection({ mode = "both" }: { mode?: "employees" | "clients" | "both" }) {
  const { salon, employees, clients, services, payments, appointments, commissions, search, access, catalog, reload } = useSalon()
  const listedClients = clients.filter((client) => client.listed).length
  const [tab, setTab] = useState(mode === "clients" ? "clients" : "employees")
  const [employeeOpen, setEmployeeOpen] = useState<Employee | "new" | null>(null)
  const [clientOpen, setClientOpen] = useState<Client | "new" | null>(null)
  const [paymentOpen, setPaymentOpen] = useState(false)
  const [duplicatesOpen, setDuplicatesOpen] = useState(false)
  const query = search.trim().toLowerCase()

  const visibleEmployees = employees.filter((employee) => {
    if (!query) return true
    return [employee.name, employee.cpf, employee.phone, employee.tag || ""].join(" ").toLowerCase().includes(query)
  })
  const visibleClients = clients.filter((client) => {
    if (!client.listed) return false
    if (!query) return true
    return [client.name, client.cpf || "", client.phone || "", client.email || "", client.tag || ""].join(" ").toLowerCase().includes(query)
  })

  const duplicateGroups = useMemo(() => duplicateClients(clients.filter((client) => client.listed)), [clients])

  useEffect(() => {
    if (mode !== "both" || !query) return
    if (tab === "employees" && visibleEmployees.length === 0 && visibleClients.length > 0) setTab("clients")
    if (tab === "clients" && visibleClients.length === 0 && visibleEmployees.length > 0) setTab("employees")
  }, [mode, query, tab, visibleEmployees.length, visibleClients.length])

  return (
    <div className="space-y-6">
      <Tabs value={tab} onValueChange={setTab}>
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          {mode === "both" ? (
            <TabsList>
              <TabsTrigger value="employees">Funcionárias</TabsTrigger>
              <TabsTrigger value="clients">Clientes</TabsTrigger>
            </TabsList>
          ) : <span />}
          <div className="flex flex-wrap gap-2">
            {tab === "clients" ? (
              <Button
                variant="outline"
                onClick={() => {
                  if (duplicateGroups.length === 0) {
                    toast.success("Nenhuma cliente repetida pelo telefone ou e-mail.")
                    return
                  }
                  setDuplicatesOpen(true)
                }}
              >
                Revisar duplicados
              </Button>
            ) : null}
            {tab === "clients" ? (
              <Button variant="outline" onClick={() => setPaymentOpen(true)}>
                Pagamento
              </Button>
            ) : null}
            <Button
              onClick={() => {
                if (tab === "employees" && access.employeeLimit != null && employees.length >= access.employeeLimit) {
                  toast.error(`O plano ${planLabel(salon.effective_plan ?? salon.subscription_plan)} permite até ${access.employeeLimit} profissionais. O Profissional libera sem limite.`)
                  return
                }
                if (tab === "clients" && access.clientLimit != null && listedClients >= access.clientLimit) {
                  toast.error(`O plano ${planLabel(salon.effective_plan ?? salon.subscription_plan)} permite até ${access.clientLimit} clientes. O Profissional libera sem limite.`)
                  return
                }
                if (tab === "employees") setEmployeeOpen("new")
                else setClientOpen("new")
              }}
            >
              <Plus className="w-4 h-4" />
              {tab === "employees" ? "Nova profissional" : "Nova cliente"}
            </Button>
          </div>
        </div>
        <p className="text-sm text-muted-foreground">
          Plano {catalog.find(plan => plan.id === (salon.effective_plan ?? salon.subscription_plan))?.name ?? planLabel(salon.effective_plan ?? salon.subscription_plan)}
          {mode !== "clients" ? (access.employeeLimit != null ? ` · ${employees.length} de ${access.employeeLimit} profissionais` : " · profissionais sem limite") : ""}
          {mode !== "employees" ? (access.clientLimit != null ? ` · ${listedClients} de ${access.clientLimit} clientes` : " · clientes sem limite") : ""}
        </p>

        <TabsContent value="employees" className="mt-4">
          {visibleEmployees.length === 0 ? (
            <Empty text={query ? `Nenhuma profissional encontrada para “${search.trim()}”.` : "Nenhuma profissional cadastrada."} />
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
              {visibleEmployees.map((employee) => {
                const skills = services.filter((service) => serviceStaffIds(service).includes(employee.id))
                const commissionTotal = commissions
                  .filter((item) => !item.reversed_at && item.employee_id === employee.id)
                  .reduce((sum, item) => sum + item.amount, 0)
                return (
                  <div key={employee.id} className="bg-card border border-border rounded-xl p-4">
                    <button type="button" onClick={() => setEmployeeOpen(employee)} className="w-full text-left">
                    <div className="flex items-center gap-3">
                      <Avatar photo={employee.photo_url} name={employee.name} />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-start justify-between gap-3">
                          <p className="font-medium text-foreground truncate">{employee.name}</p>
                          {employee.created_at ? <StartDate value={employee.created_at} /> : null}
                        </div>
                        <p className="text-xs text-muted-foreground">{paySummary(employee)}</p>
                        {employee.pay_type !== "salary" ? (
                          <p className="text-xs text-muted-foreground">Comissões {formatBRL(commissionTotal)}</p>
                        ) : null}
                      </div>
                    </div>
                    <div className="mt-3 flex flex-wrap gap-1.5">
                      {employee.tag ? <Badge variant="secondary">{employee.tag}</Badge> : null}
                      {skills.slice(0, 3).map((skill) => (
                        <Badge key={skill.id} variant="outline">{skill.name}</Badge>
                      ))}
                      {skills.length > 3 ? <Badge variant="outline">+{skills.length - 3}</Badge> : null}
                    </div>
                    </button>
                    <label className="mt-3 grid gap-1 text-xs">Periodicidade dos acertos
                      <select className="rounded-md border bg-background p-2" value={employee.payout_cycle || "monthly"} onChange={async e => {
                        const {error} = await createClient().from("employees").update({payout_cycle:e.target.value}).eq("id",employee.id)
                        if (error) toast.error("Não foi possível salvar.")
                        else await reload()
                      }}><option value="daily">Diária</option><option value="weekly">Semanal</option><option value="fortnightly">Quinzenal</option><option value="monthly">Mensal</option></select>
                    </label>
                    {employee.portal_slug && employee.email ? (
                      <><ProAccess person={employee} /><button
                        type="button"
                        className="mt-3 text-xs text-primary hover:underline"
                        onClick={async () => {
                          await navigator.clipboard.writeText(`${window.location.origin}/profissional/${employee.portal_slug}`)
                          toast.success("Link da profissional copiado")
                        }}
                      >
                        Copiar link permanente
                      </button></>
                    ) : (
                      <p className="mt-3 text-xs text-muted-foreground">Salve o e-mail para liberar o link de acesso.</p>
                    )}
                  </div>
                )
              })}
            </div>
          )}
        </TabsContent>

        <TabsContent value="clients" className="mt-4">
          {visibleClients.length === 0 ? (
            <Empty text={query ? `Nenhuma cliente encontrada para “${search.trim()}”.` : "Nenhuma cliente cadastrada."} />
          ) : (
            <ClientsTable
              clients={visibleClients}
              payments={payments}
              appointments={appointments}
              services={services}
              onOpen={setClientOpen}
            />
          )}
        </TabsContent>
      </Tabs>

      <EmployeeDialog
        key={employeeOpen === "new" ? "new-employee" : employeeOpen?.id || "employee-closed"}
        target={employeeOpen}
        onOpenChange={(open) => !open && setEmployeeOpen(null)}
      />
      <ClientDialog
        key={clientOpen === "new" ? "new-client" : clientOpen?.id || "client-closed"}
        target={clientOpen}
        onOpenChange={(open) => !open && setClientOpen(null)}
      />
      <ClientPaymentDialog open={paymentOpen} onOpenChange={setPaymentOpen} />
      <Dialog open={duplicatesOpen} onOpenChange={setDuplicatesOpen}>
        <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Clientes parecidas</DialogTitle>
          </DialogHeader>
          <p className="text-sm text-muted-foreground">
            O Saloniza agrupou quem tem o mesmo telefone ou o mesmo e-mail. Abra cada ficha para conferir. Nada é apagado sozinho.
          </p>
          <div className="space-y-4">
            {duplicateGroups.map((group) => (
              <div key={group.key} className="space-y-2 rounded-lg border border-border p-3">
                <p className="text-xs text-muted-foreground">{group.reason}</p>
                {group.clients.map((client) => (
                  <button
                    key={client.id}
                    type="button"
                    className="flex w-full items-center justify-between gap-3 rounded-md px-2 py-1.5 text-left hover:bg-secondary"
                    onClick={() => {
                      setDuplicatesOpen(false)
                      setClientOpen(client)
                    }}
                  >
                    <span className="truncate text-sm font-medium">{client.name}</span>
                    <span className="truncate text-xs text-muted-foreground">{client.phone || client.email || "Sem contato"}</span>
                  </button>
                ))}
              </div>
            ))}
          </div>
        </DialogContent>
      </Dialog>
    </div>
  )
}

function duplicateClients(clients: Client[]) {
  const buckets = new Map<string, { reason: string; clients: Client[] }>()
  function add(key: string, reason: string, client: Client) {
    const current = buckets.get(key) || { reason, clients: [] }
    if (!current.clients.some((item) => item.id === client.id)) current.clients.push(client)
    buckets.set(key, current)
  }
  for (const client of clients) {
    const phone = digitsOnly(client.phone || "")
    if (phone.length >= 8) add(`tel:${phone.slice(-8)}`, "Mesmo telefone", client)
    const email = (client.email || "").trim().toLowerCase()
    if (email.includes("@")) add(`mail:${email}`, "Mesmo e-mail", client)
  }
  return [...buckets.entries()]
    .filter(([, group]) => group.clients.length > 1)
    .map(([key, group]) => ({ key, ...group }))
}

function ClientsTable({
  clients,
  payments,
  appointments,
  services,
  onOpen,
}: {
  clients: Client[]
  payments: { client_id: string; amount: number }[]
  appointments: { client_id: string; scheduled_at: string; payment_status: string; service_id: string | null }[]
  services: { id: string; price: number }[]
  onOpen: (client: Client) => void
}) {
  const today = toISODate(new Date())
  const rows = [...clients].sort((a, b) => lastVisit(b, appointments, today).localeCompare(lastVisit(a, appointments, today)) || a.name.localeCompare(b.name, "pt-BR"))
  return (
    <div className="overflow-x-auto rounded-xl border border-border bg-card">
      <table className="w-full min-w-[760px] text-left text-sm">
        <thead className="text-xs uppercase tracking-wide text-muted-foreground">
          <tr className="border-b border-border">
            <th className="px-4 py-3 font-medium">Nome</th>
            <th className="px-3 py-3 font-medium">Telefone</th>
            <th className="px-3 py-3 font-medium">E-mail</th>
            <th className="px-3 py-3 font-medium">Pagamentos</th>
            <th className="px-3 py-3 font-medium">Pendências</th>
            <th className="px-3 py-3 font-medium">Visitas</th>
            <th className="px-3 py-3 font-medium">Última visita</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((client) => {
            const paid = payments.filter((payment) => payment.client_id === client.id).reduce((sum, payment) => sum + payment.amount, 0)
            const visits = appointments.filter((item) => item.client_id === client.id && item.scheduled_at <= today)
            const pending = appointments
              .filter((item) => item.client_id === client.id && item.payment_status !== "paid")
              .reduce((sum, item) => sum + (services.find((service) => service.id === item.service_id)?.price || 0), 0)
            const latest = lastVisit(client, appointments, today)
            return (
              <tr key={client.id} className="border-b border-border last:border-0">
                <td className="px-4 py-3">
                  <button type="button" onClick={() => onOpen(client)} className="flex items-center gap-3 text-left">
                    <span className="flex size-8 items-center justify-center rounded-full bg-secondary text-[11px] font-semibold text-secondary-foreground">
                      {initials(client.name)}
                    </span>
                    <span className="font-medium text-foreground">{client.name}</span>
                  </button>
                </td>
                <td className="px-3 py-3">
                  {client.phone ? (
                    <span className="inline-flex items-center gap-2">
                      <span className="text-muted-foreground">{maskPhone(client.phone)}</span>
                      <ClientWhatsAppLink phone={client.phone} name={client.name} />
                    </span>
                  ) : (
                    <span className="text-muted-foreground">—</span>
                  )}
                </td>
                <td className="px-3 py-3 text-muted-foreground">{client.email || "—"}</td>
                <td className="px-3 py-3">{formatBRL(paid)}</td>
                <td className="px-3 py-3">{formatBRL(pending)}</td>
                <td className="px-3 py-3">{visits.length}</td>
                <td className="px-3 py-3 text-muted-foreground">{latest ? formatShortDate(latest) : "—"}</td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}

function ClientWhatsAppLink({ phone, name }: { phone: string; name: string }) {
  const { salon } = useSalon()
  if (salon.demo) return <span className="text-xs text-muted-foreground">Simulação</span>
  const href = digitsOnly(phone).length >= 10 ? whatsappHref(phone) : null
  if (!href) return null
  return (
    <a
      href={href}
      target="_blank"
      rel="noreferrer"
      aria-label={`Abrir WhatsApp de ${name}`}
      className="inline-flex h-7 items-center gap-1 rounded-md bg-[#2f6b4a] px-2 text-xs font-medium text-white"
    >
      <WhatsAppIcon />
      WhatsApp
    </a>
  )
}

function WhatsAppIcon() {
  return (
    <svg viewBox="0 0 24 24" className="size-3.5" aria-hidden="true" fill="currentColor">
      <path d="M20.5 3.5A11 11 0 0 0 2.1 16.8L1 23l6.4-1.1A11 11 0 0 0 20.5 3.5zM12 20.2a8.2 8.2 0 0 1-4.2-1.1l-.3-.2-3.8.7.7-3.7-.2-.3A8.2 8.2 0 1 1 12 20.2zm4.5-6.1c-.2-.1-1.4-.7-1.6-.8s-.4-.1-.5.1-.6.8-.7.9-.3.2-.5.1a6.7 6.7 0 0 1-2-1.2 7.4 7.4 0 0 1-1.4-1.7c-.1-.2 0-.4.1-.5l.4-.4.2-.3a.5.5 0 0 0 0-.5c0-.1-.5-1.3-.7-1.7s-.4-.4-.5-.4h-.5a1 1 0 0 0-.7.3 2.9 2.9 0 0 0-.9 2.2 5 5 0 0 0 1.1 2.7 11.5 11.5 0 0 0 4.4 3.9c.6.2 1.1.4 1.5.5a3.6 3.6 0 0 0 1.6.1 2.7 2.7 0 0 0 1.8-1.3 2.2 2.2 0 0 0 .2-1.3c-.1-.1-.2-.1-.4-.2z" />
    </svg>
  )
}

function lastVisit(client: { id: string }, appointments: { client_id: string; scheduled_at: string }[], today: string) {
  return appointments
    .filter((item) => item.client_id === client.id && item.scheduled_at <= today)
    .map((item) => item.scheduled_at)
    .sort()
    .at(-1) || ""
}

function Empty({ text }: { text: string }) {
  return <div className="bg-card border border-border rounded-xl p-8 text-sm text-muted-foreground">{text}</div>
}

function paySummary(employee: Employee) {
  if (employee.pay_type === "commission") {
    return employee.commission_scope === "per_service" ? "Comissão por serviço" : `Comissão ${employee.commission_percent ?? 0}%`
  }
  if (employee.pay_type === "both") {
    const extra = employee.commission_scope === "per_service" ? "comissão por serviço" : `comissão ${employee.commission_percent ?? 0}%`
    return `${formatBRL(employee.salary)} / mês + ${extra}`
  }
  return `${formatBRL(employee.salary)} / mês`
}

function StartDate({ value }: { value: string }) {
  return <p className="shrink-0 text-xs text-muted-foreground">Início {formatRecordDate(value)}</p>
}

function Avatar({ photo, name }: { photo: string | null; name: string }) {
  return (
    <div className="w-12 h-12 rounded-xl overflow-hidden bg-secondary flex items-center justify-center text-sm font-semibold text-muted-foreground shrink-0">
      {photo ? <MediaImage src={photo} className="w-full h-full object-cover" /> : initials(name)}
    </div>
  )
}

function EmployeeDialog({ target, onOpenChange }: { target: Employee | "new" | null; onOpenChange: (open: boolean) => void }) {
  const { services, commissions, createEmployee, updateEmployee, deleteEmployee } = useSalon()
  const editing = target && target !== "new" ? target : null
  const [photoFile, setPhotoFile] = useState<File | null>(null)
  const [name, setName] = useState(editing?.name || "")
  const [cpf, setCpf] = useState(editing?.cpf || "")
  const [phone, setPhone] = useState(editing?.phone || "")
  const [email, setEmail] = useState(editing?.email || "")
  const [salary, setSalary] = useState(editing ? String(editing.salary) : "")
  const [payType, setPayType] = useState<Employee["pay_type"]>(editing?.pay_type || "salary")
  const [commissionScope, setCommissionScope] = useState<Employee["commission_scope"]>(editing?.commission_scope || "general")
  const [commissionPercent, setCommissionPercent] = useState(editing?.commission_percent == null ? "" : String(editing.commission_percent))
  const [tag, setTag] = useState(editing?.tag || "")
  const [role, setRole] = useState<Employee["role"]>(editing?.role || "employee")
  const [characterId] = useState(editing?.character_id || "01")
  const [showcaseHighlight, setShowcaseHighlight] = useState(editing?.showcase_highlight || false)
  const [showcaseTags, setShowcaseTags] = useState((editing?.showcase_tags || []).join(", "))
  const [pending, setPending] = useState(false)

  const skills = useMemo(
    () => (editing ? services.filter((service) => serviceStaffIds(service).includes(editing.id)) : []),
    [editing, services]
  )

  const formKey = editing?.id || "new-employee"

  return (
    <Dialog open={target !== null} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg max-h-[85vh] overflow-y-auto" key={formKey}>
        <EmployeeForm
          title={editing ? editing.name : "Nova profissional"}
          name={name}
          cpf={cpf}
          phone={phone}
          email={email}
          portalSlug={editing?.portal_slug || null}
          salary={salary}
          payType={payType}
          commissionScope={commissionScope}
          commissionPercent={commissionPercent}
          tag={tag}
          role={role}
          showcaseHighlight={showcaseHighlight}
          showcaseTags={showcaseTags}
          existingPhoto={editing?.photo_url || null}
          startedAt={editing?.created_at || null}
          skills={skills.map((skill) => skill.name)}
          commissions={editing ? commissions.filter((item) => !item.reversed_at && item.employee_id === editing.id) : []}
          pending={pending}
          canDelete={Boolean(editing)}
          onName={setName}
          onCpf={setCpf}
          onPhone={setPhone}
          onEmail={setEmail}
          onSalary={setSalary}
          onPayType={setPayType}
          onCommissionScope={setCommissionScope}
          onCommissionPercent={setCommissionPercent}
          onTag={setTag}
          onRole={setRole}
          onShowcaseHighlight={setShowcaseHighlight}
          onShowcaseTags={setShowcaseTags}
          onPhoto={setPhotoFile}
          onDelete={async () => {
            if (!editing) return
            if (!window.confirm("Remover esta profissional? Os serviços ligados a ela ficam sem profissional.")) return
            setPending(true)
            try {
              await deleteEmployee(editing.id)
              toast.success("Funcionária removida")
              onOpenChange(false)
            } catch (error) {
              toast.error(error instanceof Error ? error.message : "Não foi possível remover.")
            } finally {
              setPending(false)
            }
          }}
          onSubmit={async (event) => {
            event.preventDefault()
            if (digitsOnly(cpf).length !== 11) {
              toast.error("Informe um CPF com 11 dígitos.")
              return
            }
            if (digitsOnly(phone).length < 10) {
              toast.error("Informe um telefone válido.")
              return
            }
            const salaryValue = Number(salary.replace(",", "."))
            const percentValue = Number(commissionPercent.replace(",", "."))
            const needsSalary = payType !== "commission"
            const needsGeneral = payType !== "salary" && commissionScope === "general"
            if (!name.trim() || (needsSalary && (!Number.isFinite(salaryValue) || salaryValue < 0))) {
              toast.error("Preencha o nome e o salário fixo.")
              return
            }
            if (!email.trim().includes("@")) {
              toast.error("Informe o e-mail que essa pessoa vai usar para entrar.")
              return
            }
            if (needsGeneral && (!Number.isFinite(percentValue) || percentValue < 0 || percentValue > 100)) {
              toast.error("Informe a comissão geral entre 0 e 100%.")
              return
            }
            const input = {
              name,
              cpf,
              phone,
              email,
              salary: needsSalary ? salaryValue : 0,
              pay_type: payType,
              commission_scope: commissionScope,
              commission_percent: needsGeneral ? percentValue : null,
              tag,
              role,
              character_id: characterId,
              showcase_highlight: showcaseHighlight,
              showcase_tags: showcaseTags.split(",").map((item) => item.trim()).filter(Boolean).slice(0, 8),
            }
            setPending(true)
            try {
              if (editing) await updateEmployee(editing.id, input, photoFile)
              else await createEmployee(input, photoFile)
              toast.success(editing ? "Funcionária atualizada" : "Funcionária cadastrada")
              onOpenChange(false)
            } catch (error) {
              toast.error(error instanceof Error ? error.message : "Não foi possível salvar.")
            } finally {
              setPending(false)
            }
          }}
        />
      </DialogContent>
    </Dialog>
  )
}

function EmployeeForm(props: {
  title: string
  name: string
  cpf: string
  phone: string
  email: string
  portalSlug: string | null
  salary: string
  payType: Employee["pay_type"]
  commissionScope: Employee["commission_scope"]
  commissionPercent: string
  tag: string
  role: Employee["role"]
  showcaseHighlight: boolean
  showcaseTags: string
  existingPhoto: string | null
  startedAt: string | null
  skills: string[]
  commissions: EmployeeCommission[]
  pending: boolean
  canDelete: boolean
  onName: (value: string) => void
  onCpf: (value: string) => void
  onPhone: (value: string) => void
  onEmail: (value: string) => void
  onSalary: (value: string) => void
  onPayType: (value: Employee["pay_type"]) => void
  onCommissionScope: (value: Employee["commission_scope"]) => void
  onCommissionPercent: (value: string) => void
  onTag: (value: string) => void
  onRole: (value: Employee["role"]) => void
  onShowcaseHighlight: (value: boolean) => void
  onShowcaseTags: (value: string) => void
  onPhoto: (file: File | null) => void
  onDelete: () => void
  onSubmit: (event: React.FormEvent) => void
}) {
  return (
    <form onSubmit={props.onSubmit} className="space-y-4">
      <DialogHeader>
        <DialogTitle>{props.title}</DialogTitle>
      </DialogHeader>
      <PersonPhoto
        existing={props.existingPhoto}
        name={props.name}
        hint="Toque na foto para enviar uma imagem de até 5 MB. Depois ajuste o zoom e a posição."
        onChange={props.onPhoto}
      />
      {props.startedAt ? <StartDateField value={props.startedAt} /> : null}
      <Field label="Nome" value={props.name} onChange={props.onName} required />
      <div className="grid grid-cols-2 gap-3">
        <div className="space-y-2">
          <Label htmlFor="employee-cpf">CPF</Label>
          <CpfInput id="employee-cpf" value={props.cpf} onChange={props.onCpf} required />
        </div>
        <Field label="Telefone" value={props.phone} onChange={(value) => props.onPhone(maskPhone(value))} required />
      </div>
      <Field label="E-mail de acesso" value={props.email} onChange={props.onEmail} placeholder="funcionario@email.com" required />
      {props.portalSlug ? (
        <div className="rounded-lg border border-border bg-background/50 p-3">
          <p className="text-xs text-muted-foreground">Link de acesso desta pessoa. Ela entra com o e-mail e a senha, ou com o Google, e vê só a agenda e as comissões dela.</p>
          <p className="mt-2 truncate font-mono text-xs">/profissional/{props.portalSlug}</p>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="mt-2"
            onClick={async () => {
              await navigator.clipboard.writeText(`${window.location.origin}/profissional/${props.portalSlug}`)
              toast.success("Link da profissional copiado")
            }}
          >
            Copiar link
          </Button>
        </div>
      ) : null}
      <div className="space-y-2">
        <Label htmlFor="employee-pay">Pagamento</Label>
        <select
          id="employee-pay"
          value={props.payType}
          onChange={(event) => props.onPayType(event.target.value as Employee["pay_type"])}
          className="h-9 w-full rounded-md border border-input bg-transparent px-3 text-sm"
        >
          <option value="salary">Salário fixo</option>
          <option value="commission">Comissão</option>
          <option value="both">Salário fixo e comissão</option>
        </select>
      </div>
      {props.payType !== "commission" ? (
        <Field label="Salário mensal" value={props.salary} onChange={props.onSalary} required />
      ) : null}
      {props.payType !== "salary" ? (
        <div className="space-y-3 rounded-xl border border-border p-3">
          <div className="space-y-2">
            <Label htmlFor="employee-commission-scope">Comissão</Label>
            <select
              id="employee-commission-scope"
              value={props.commissionScope}
              onChange={(event) => props.onCommissionScope(event.target.value as Employee["commission_scope"])}
              className="h-9 w-full rounded-md border border-input bg-transparent px-3 text-sm"
            >
              <option value="general">Geral, igual em todos os serviços</option>
              <option value="per_service">Diferente em cada serviço</option>
            </select>
          </div>
          {props.commissionScope === "general" ? (
            <Field label="Percentual geral (%)" value={props.commissionPercent} onChange={props.onCommissionPercent} required />
          ) : (
            <p className="text-xs text-muted-foreground">O percentual de cada serviço fica no cadastro do serviço.</p>
          )}
        </div>
      ) : null}
      <Field label="Tag" value={props.tag} onChange={props.onTag} placeholder="Colorista, recepção..." />
      <div className="space-y-2">
        <Label htmlFor="employee-role">Papel</Label>
        <select id="employee-role" value={props.role} onChange={(event) => props.onRole(event.target.value as Employee["role"])} className="h-9 w-full rounded-md border border-input bg-transparent px-3 text-sm">
          {STAFF_ROLES.map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}
        </select>
        <p className="text-xs text-muted-foreground">Só o dono da conta remove alguém da equipe. Aprendiz entra no portal sem ver comissão.</p>
      </div>
      <Field label="Destaques na vitrine" value={props.showcaseTags} onChange={props.onShowcaseTags} placeholder="Corte, barba" />
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" checked={props.showcaseHighlight} onChange={(event) => props.onShowcaseHighlight(event.target.checked)} />
        Destacar na vitrine pública
      </label>
      {props.canDelete ? (
        <div>
          <p className="text-sm font-medium mb-2">Habilidades</p>
          {props.skills.length === 0 ? (
            <p className="text-sm text-muted-foreground">Nenhum serviço vinculado. Associe um serviço na página Serviços.</p>
          ) : (
            <div className="flex flex-wrap gap-1.5">
              {props.skills.map((skill) => (
                <Badge key={skill} variant="outline">{skill}</Badge>
              ))}
            </div>
          )}
        </div>
      ) : null}
      {props.payType !== "salary" && props.canDelete ? (
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-3">
            <p className="text-sm font-medium">Comissões dos serviços</p>
            <p className="text-sm font-semibold">{formatBRL(props.commissions.reduce((sum, item) => sum + item.amount, 0))}</p>
          </div>
          {props.commissions.length === 0 ? (
            <p className="text-sm text-muted-foreground">Quando um serviço dela for pago, a comissão aparece aqui.</p>
          ) : (
            props.commissions.map((item) => (
              <div key={item.id} className="flex items-center justify-between gap-3 rounded-lg bg-secondary/40 px-3 py-2">
                <div>
                  <p className="text-sm font-medium">{item.service_name}</p>
                  <p className="text-xs text-muted-foreground">{formatShortDate(item.earned_at)} · {item.percent}%</p>
                </div>
                <span className="text-sm font-semibold">{formatBRL(item.amount)}</span>
              </div>
            ))
          )}
        </div>
      ) : null}
      <DialogFooter className={cn(props.canDelete && "sm:justify-between")}>
        {props.canDelete ? (
          <Button type="button" variant="destructive" onClick={props.onDelete} disabled={props.pending}>
            <Trash2 className="w-4 h-4" />
            Remover
          </Button>
        ) : null}
        <Button type="submit" disabled={props.pending}>{props.pending ? "Salvando..." : "Salvar"}</Button>
      </DialogFooter>
    </form>
  )
}

function ClientDialog({ target, onOpenChange }: { target: Client | "new" | null; onOpenChange: (open: boolean) => void }) {
  const {
    salon,
    services,
    employees,
    payments,
    appointments,
    createClient,
    updateClient,
    deleteClient,
    addPayment,
    deletePayment,
    createAppointment,
    deleteAppointment,
    setVisitStatus,
  } = useSalon()
  const editing = target && target !== "new" ? target : null
  const [photoFile, setPhotoFile] = useState<File | null>(null)
  const [name, setName] = useState(editing?.name || "")
  const [cpf, setCpf] = useState(editing?.cpf || "")
  const [phone, setPhone] = useState(editing?.phone || "")
  const [email, setEmail] = useState(editing?.email || "")
  const [tag, setTag] = useState(editing?.tag || "")
  const [notes, setNotes] = useState(editing?.notes || "")
  const [channel, setChannel] = useState<Client["message_channel"]>(editing?.message_channel || "whatsapp")
  const [extraTags, setExtraTags] = useState((editing?.tags || []).join(", "))
  const [optOut, setOptOut] = useState(editing?.message_opt_out || false)
  const [mode, setMode] = useState("catalog")
  const [serviceIds, setServiceIds] = useState<string[]>([])
  const [customName, setCustomName] = useState("")
  const [amount, setAmount] = useState("")
  const [paymentMethod, setPaymentMethod] = useState("Pix")
  const [paidAt, setPaidAt] = useState(toISODate(new Date()))
  const [scheduleMode, setScheduleMode] = useState("catalog")
  const [scheduleCount, setScheduleCount] = useState<"one" | "many" | null>(null)
  const [scheduleOpen, setScheduleOpen] = useState(false)
  const [scheduleIds, setScheduleIds] = useState<string[]>([])
  const [scheduleStaff, setScheduleStaff] = useState<Record<string, string>>({})
  const [scheduleCustomName, setScheduleCustomName] = useState("")
  const [scheduleTime, setScheduleTime] = useState("09:00")
  const [scheduleEmployeeId, setScheduleEmployeeId] = useState("")
  const [scheduleDate, setScheduleDate] = useState(() => {
    const date = new Date()
    date.setDate(date.getDate() + 7)
    return toISODate(date)
  })
  const [scheduleNotes, setScheduleNotes] = useState("")
  const [pending, setPending] = useState(false)

  const history = editing ? payments.filter((payment) => payment.client_id === editing.id) : []
  const today = toISODate(new Date())
  const upcomingAppointments = editing
    ? appointments
        .filter((item) => item.client_id === editing.id && item.scheduled_at >= today)
        .sort((a, b) => a.scheduled_at.localeCompare(b.scheduled_at))
    : []
  const formKey = editing?.id || "new-client"

  return (
    <Dialog open={target !== null} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-xl max-h-[85vh] overflow-y-auto" key={formKey}>
        <form
          id="client-profile-form"
          className="space-y-4"
          onSubmit={async (event) => {
            event.preventDefault()
            if (!name.trim()) {
              toast.error("Informe o nome da cliente.")
              return
            }
            if (cpf && digitsOnly(cpf).length !== 11) {
              toast.error("O CPF precisa ter 11 dígitos ou ficar em branco.")
              return
            }
            const input = {
              name,
              cpf,
              phone,
              email,
              tag,
              notes,
              message_channel: channel,
              tags: extraTags.split(",").map((item) => item.trim()).filter(Boolean).slice(0, 12),
              message_opt_out: optOut,
            }
            setPending(true)
            try {
              if (editing) await updateClient(editing.id, input, photoFile)
              else await createClient(input, photoFile)
              toast.success(editing ? "Cliente atualizada" : "Cliente cadastrada")
              onOpenChange(false)
            } catch (error) {
              toast.error(error instanceof Error ? error.message : "Não foi possível salvar.")
            } finally {
              setPending(false)
            }
          }}
        >
          <DialogHeader>
            <DialogTitle>{editing ? editing.name : "Nova cliente"}</DialogTitle>
          </DialogHeader>
          <PersonPhoto
            existing={editing?.photo_url || null}
            name={name}
            hint="Foto, CPF, telefone e tag são opcionais, menos o nome. Ajuste o zoom e a posição depois de escolher a imagem."
            onChange={setPhotoFile}
          />
          {editing?.created_at ? <StartDateField value={editing.created_at} /> : null}
          <Field label="Nome" value={name} onChange={setName} required />
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-2">
              <Label htmlFor="client-cpf">CPF</Label>
              <CpfInput id="client-cpf" value={cpf} onChange={setCpf} />
            </div>
            <Field label="Telefone" value={phone} onChange={(value) => setPhone(maskPhone(value))} />
          </div>
          <Field label="E-mail" value={email} onChange={setEmail} placeholder="cliente@email.com" />
          <Field label="Tag" value={tag} onChange={setTag} placeholder="VIP, noiva, retorno..." />
          <Field label="Outras etiquetas" value={extraTags} onChange={setExtraTags} placeholder="vip, retorno" />
          <div className="space-y-2">
            <Label htmlFor="client-notes">Observações</Label>
            <textarea id="client-notes" value={notes} onChange={(event) => setNotes(event.target.value)} className="min-h-20 w-full rounded-md border border-input bg-transparent px-3 py-2 text-sm" />
          </div>
          <div className="space-y-2">
            <Label htmlFor="client-channel">Canal preferido</Label>
            <select id="client-channel" value={channel} onChange={(event) => setChannel(event.target.value as Client["message_channel"])} className="h-9 w-full rounded-md border border-input bg-transparent px-3 text-sm">
              <option value="whatsapp">WhatsApp</option>
              <option value="phone">Telefone</option>
              <option value="email">E-mail</option>
            </select>
          </div>
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={optOut} onChange={(event) => setOptOut(event.target.checked)} />
            Não enviar mensagens automáticas
          </label>
        </form>

        {editing ? (
          <div className="border-t border-border pt-4 space-y-4">
            <div>
              <h3 className="text-sm font-semibold">Atendimento desta cliente</h3>
              <p className="text-xs text-muted-foreground mt-1">Use um serviço já criado ou descreva um valor personalizado.</p>
            </div>
            <Tabs value={mode} onValueChange={setMode}>
              <TabsList>
                <TabsTrigger value="catalog">Serviço do salão</TabsTrigger>
                <TabsTrigger value="custom">Personalizado</TabsTrigger>
              </TabsList>
              <TabsContent value="catalog" className="space-y-3">
                <div className="space-y-2">
                  <Label>Serviços</Label>
                  <p className="text-xs text-muted-foreground">Marque um ou mais. A soma entra no valor e você pode mudar se houver desconto.</p>
                  <div className="max-h-48 space-y-1 overflow-y-auto rounded-md border border-border p-2">
                    {services.map((service) => {
                      const checked = serviceIds.includes(service.id)
                      return (
                        <label key={service.id} className="flex cursor-pointer items-center justify-between gap-3 rounded-md px-2 py-1.5 hover:bg-secondary/50">
                          <span className="flex items-center gap-2 text-sm">
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() => {
                                const next = checked ? serviceIds.filter((id) => id !== service.id) : [...serviceIds, service.id]
                                setServiceIds(next)
                                const total = services.filter((item) => next.includes(item.id)).reduce((sum, item) => sum + Number(item.price), 0)
                                setAmount(next.length ? String(total) : "")
                              }}
                            />
                            {service.name}
                          </span>
                          <span className="text-sm text-muted-foreground">{formatBRL(service.price)}</span>
                        </label>
                      )
                    })}
                  </div>
                  {serviceIds.length > 0 ? (
                    <p className="text-xs text-muted-foreground">
                      Soma: {formatBRL(services.filter((item) => serviceIds.includes(item.id)).reduce((sum, item) => sum + Number(item.price), 0))}. Altere o valor abaixo para dar desconto.
                    </p>
                  ) : null}
                </div>
              </TabsContent>
              <TabsContent value="custom">
                <Field label="Nome do serviço" value={customName} onChange={setCustomName} placeholder="Escova extra, pacote..." />
              </TabsContent>
            </Tabs>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Valor" value={amount} onChange={setAmount} />
              <div className="space-y-2">
                <Label htmlFor="paid-at">Data</Label>
                <DateInput id="paid-at" value={paidAt} onChange={setPaidAt} />
              </div>
            </div>
            <div className="space-y-2">
              <Label htmlFor="client-pay-method">Forma de pagamento</Label>
              <select id="client-pay-method" value={paymentMethod} onChange={(event) => setPaymentMethod(event.target.value)} className="flex h-10 w-full rounded-md border border-input bg-background px-3 text-sm">
                {["Dinheiro", "Pix", "Cartão de débito", "Cartão de crédito", "Transferência"].map((method) => (
                  <option key={method} value={method}>{method}</option>
                ))}
              </select>
            </div>
            <Button
              type="button"
              disabled={pending}
              onClick={async () => {
                const value = Number(amount.replace(",", "."))
                const picked = services.filter((service) => serviceIds.includes(service.id))
                const serviceName = mode === "catalog" ? picked.map((service) => service.name).join(" + ") : customName
                if (!serviceName.trim() || !Number.isFinite(value) || value < 0 || !paidAt) {
                  toast.error("Informe serviço, valor e data.")
                  return
                }
                setPending(true)
                try {
                  await addPayment({
                    client_id: editing.id,
                    service_id: mode === "catalog" && picked.length === 1 ? picked[0].id : null,
                    service_name: serviceName,
                    amount: value,
                    paid_at: paidAt,
                    payment_method: paymentMethod,
                  })
                  toast.success("Pagamento adicionado")
                  setCustomName("")
                  setServiceIds([])
                  setAmount("")
                  onOpenChange(false)
                } catch (error) {
                  toast.error(error instanceof Error ? error.message : "Não foi possível adicionar.")
                } finally {
                  setPending(false)
                }
              }}
            >
              Salvar pagamento
            </Button>
            <div className="space-y-2">
              {history.length === 0 ? (
                <p className="text-sm text-muted-foreground">Nenhum pagamento desta cliente ainda.</p>
              ) : (
                history.map((payment) => (
                  <div key={payment.id} className="flex items-center justify-between gap-3 rounded-lg bg-secondary/40 px-3 py-2">
                    <div>
                      <p className="text-sm font-medium">{payment.service_name}</p>
                      <p className="text-xs text-muted-foreground">{formatShortDate(payment.paid_at)}</p>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-semibold">{formatBRL(payment.amount)}</span>
                      <button
                        className="text-muted-foreground hover:text-destructive"
                        aria-label="Remover pagamento"
                        onClick={async () => {
                          try {
                            await deletePayment(payment.id)
                          } catch (error) {
                            toast.error(error instanceof Error ? error.message : "Não foi possível remover.")
                          }
                        }}
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>

            <div className="border-t border-border pt-4 space-y-4">
              <div>
                <h3 className="text-sm font-semibold">Agendar atendimento</h3>
                <p className="text-xs text-muted-foreground mt-1">Marque uma data futura. O agendamento aparece na página Agenda.</p>
              </div>
              <Tabs value={scheduleMode} onValueChange={setScheduleMode}>
                <TabsList>
                  <TabsTrigger value="catalog">Serviço do salão</TabsTrigger>
                  <TabsTrigger value="custom">Personalizado</TabsTrigger>
                </TabsList>
                <TabsContent value="catalog" className="space-y-3">
                  <div className="space-y-2">
                    <Label>Serviços</Label>
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setScheduleCount("one")
                          setScheduleIds((current) => current.slice(0, 1))
                          setScheduleOpen(true)
                        }}
                        className={cn(
                          "rounded-md border px-3 py-2 text-sm",
                          scheduleCount === "one" ? "border-primary bg-primary text-primary-foreground" : "border-border bg-background",
                        )}
                      >
                        Um serviço
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setScheduleCount("many")
                          setScheduleOpen(true)
                        }}
                        className={cn(
                          "rounded-md border px-3 py-2 text-sm",
                          scheduleCount === "many" ? "border-primary bg-primary text-primary-foreground" : "border-border bg-background",
                        )}
                      >
                        Mais serviços
                      </button>
                    </div>
                    {scheduleCount ? (
                      <>
                        <p className="text-xs text-muted-foreground">
                          {scheduleCount === "one"
                            ? "Abra a lista e escolha um serviço."
                            : "Abra a lista e marque na ordem. O próximo começa quando o anterior termina, se a profissional estiver livre."}
                        </p>
                        <button
                          type="button"
                          aria-expanded={scheduleOpen}
                          onClick={() => setScheduleOpen((open) => !open)}
                          className="flex h-9 w-full items-center justify-between gap-3 rounded-md border border-input bg-transparent px-3 text-left text-sm"
                        >
                          <span className={cn("truncate", scheduleIds.length ? "text-foreground" : "text-muted-foreground")}>
                            {scheduleCount === "one"
                              ? (services.find((service) => service.id === scheduleIds[0])?.name || "Escolha o serviço")
                              : (scheduleIds.length ? `${scheduleIds.length} serviço${scheduleIds.length > 1 ? "s" : ""}` : "Escolha os serviços")}
                          </span>
                          <ChevronDown className={cn("size-4 shrink-0 text-muted-foreground transition-transform", scheduleOpen && "rotate-180")} />
                        </button>
                        {scheduleOpen ? (
                          <div className="max-h-56 space-y-2 overflow-y-auto rounded-md border border-border p-2">
                            {services.map((service) => {
                              const checked = scheduleIds.includes(service.id)
                              const staff = serviceStaffIds(service)
                              const choices = staff.length > 0 ? employees.filter((employee) => staff.includes(employee.id)) : employees
                              const locked = staff.length === 1 ? staff[0] : ""
                              return (
                                <div key={service.id} className="rounded-md px-2 py-1.5">
                                  <label className="flex cursor-pointer items-center justify-between gap-3">
                                    <span className="flex items-center gap-2 text-sm">
                                      <input
                                        type={scheduleCount === "one" ? "radio" : "checkbox"}
                                        name="client-schedule-services"
                                        checked={checked}
                                        onChange={() => {
                                          if (scheduleCount === "one") {
                                            setScheduleIds([service.id])
                                            if (locked) setScheduleStaff((current) => ({ ...current, [service.id]: locked }))
                                            setScheduleOpen(false)
                                            return
                                          }
                                          setScheduleIds((current) => checked ? current.filter((id) => id !== service.id) : [...current, service.id])
                                          if (!checked && locked) setScheduleStaff((current) => ({ ...current, [service.id]: locked }))
                                        }}
                                      />
                                      {service.name}
                                    </span>
                                    <span className="text-xs text-muted-foreground">{formatDuration(service.duration_minutes)}</span>
                                  </label>
                                  {checked && choices.length > 0 && !locked ? (
                                    <select
                                      value={scheduleStaff[service.id] || ""}
                                      onChange={(event) => setScheduleStaff((current) => ({ ...current, [service.id]: event.target.value }))}
                                      className="mt-2 h-8 w-full rounded-md border border-input bg-transparent px-2 text-sm"
                                    >
                                      <option value="">Profissional</option>
                                      {choices.map((employee) => (
                                        <option key={employee.id} value={employee.id}>{employee.name}</option>
                                      ))}
                                    </select>
                                  ) : null}
                                </div>
                              )
                            })}
                          </div>
                        ) : (
                          <div className="space-y-2">
                            {scheduleIds.map((id) => {
                              const service = services.find((item) => item.id === id)
                              if (!service) return null
                              const staff = serviceStaffIds(service)
                              const choices = staff.length > 0 ? employees.filter((employee) => staff.includes(employee.id)) : employees
                              if (staff.length === 1 || choices.length === 0) return null
                              return (
                                <div key={id} className="space-y-1">
                                  {scheduleCount === "many" ? <p className="text-xs text-muted-foreground">{service.name}</p> : null}
                                  <select
                                    value={scheduleStaff[id] || ""}
                                    onChange={(event) => setScheduleStaff((current) => ({ ...current, [id]: event.target.value }))}
                                    className="h-8 w-full rounded-md border border-input bg-transparent px-2 text-sm"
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
                        )}
                      </>
                    ) : (
                      <p className="text-xs text-muted-foreground">Escolha um serviço ou mais de um. A lista abre em seguida.</p>
                    )}
                  </div>
                </TabsContent>
                <TabsContent value="custom">
                  <Field label="Nome do serviço" value={scheduleCustomName} onChange={setScheduleCustomName} placeholder="Escova, pacote..." />
                </TabsContent>
              </Tabs>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-2">
                  <Label htmlFor="schedule-date">Data do atendimento</Label>
                  <DateInput id="schedule-date" value={scheduleDate} onChange={setScheduleDate} />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="schedule-time">Horário</Label>
                  <Input id="schedule-time" type="time" value={scheduleTime} onChange={(event) => setScheduleTime(event.target.value)} />
                </div>
              </div>
              {scheduleMode === "custom" ? (
              <div className="space-y-2">
                <Label htmlFor="schedule-employee">Profissional</Label>
                <select
                  id="schedule-employee"
                  value={scheduleEmployeeId}
                  onChange={(event) => setScheduleEmployeeId(event.target.value)}
                  className="h-9 w-full rounded-md border border-input bg-transparent px-3 text-sm"
                >
                  <option value="">Sem profissional definida</option>
                  {employees.map((employee) => (
                    <option key={employee.id} value={employee.id}>{employee.name}</option>
                  ))}
                </select>
              </div>
              ) : null}
              <Field label="Observações" value={scheduleNotes} onChange={setScheduleNotes} placeholder="Opcional" />
              <Button
                type="button"
                variant="outline"
                disabled={pending}
                onClick={async () => {
                  if (!editing) return
                  if (!scheduleDate) {
                    toast.error("Informe a data.")
                    return
                  }
                  if (scheduleMode === "custom") {
                    if (!scheduleCustomName.trim()) {
                      toast.error("Informe o serviço.")
                      return
                    }
                    setPending(true)
                    try {
                      await createAppointment({
                        client_id: editing.id,
                        service_id: null,
                        service_name: scheduleCustomName.trim(),
                        scheduled_at: scheduleDate,
                        starts_at: scheduleTime,
                        duration_minutes: 60,
                        employee_id: scheduleEmployeeId || null,
                        notes: scheduleNotes,
                      })
                      toast.success("Agendamento criado")
                      setScheduleNotes("")
                      onOpenChange(false)
                    } catch (error) {
                      toast.error(error instanceof Error ? error.message : "Não foi possível agendar.")
                    } finally {
                      setPending(false)
                    }
                    return
                  }
                  const picked = scheduleIds.map((id) => services.find((service) => service.id === id)).filter((service) => service != null)
                  if (picked.length === 0) {
                    toast.error("Escolha pelo menos um serviço.")
                    return
                  }
                  const hours = hoursForDate(salon.day_hours, scheduleDate)
                  if (!hours) {
                    toast.error("O salão não funciona neste dia.")
                    return
                  }
                  const steps = picked.map((service) => {
                    const staff = serviceStaffIds(service)
                    const employeeId = staff.length === 1 ? staff[0] : scheduleStaff[service.id] || ""
                    return { service, employeeId: employeeId || null, needsChoice: (staff.length > 1 || (staff.length === 0 && employees.length > 0)) && !employeeId }
                  })
                  if (steps.some((step) => step.needsChoice)) {
                    toast.error("Escolha a profissional de cada serviço.")
                    return
                  }
                  const starts = chainStarts(scheduleTime, steps.map((step) => step.service.duration_minutes))
                  const finish = timeToMinutes(starts[starts.length - 1]) + steps[steps.length - 1].service.duration_minutes
                  if (timeToMinutes(scheduleTime) < timeToMinutes(hours.opens_at) || finish > timeToMinutes(hours.closes_at)) {
                    toast.error("Esses serviços juntos passam do expediente.")
                    return
                  }
                  const blocks = appointments
                    .filter((item) => item.scheduled_at === scheduleDate)
                    .map((item) => ({ employeeId: item.employee_id, startsAt: item.starts_at, durationMinutes: item.duration_minutes }))
                  const occupied = [...blocks]
                  for (let index = 0; index < steps.length; index += 1) {
                    const step = steps[index]
                    if (!isSlotFree(occupied, step.employeeId, starts[index], step.service.duration_minutes)) {
                      toast.error(`${step.service.name} não cabe às ${starts[index]}. A profissional está ocupada.`)
                      return
                    }
                    occupied.push({ employeeId: step.employeeId, startsAt: starts[index], durationMinutes: step.service.duration_minutes })
                  }
                  setPending(true)
                  try {
                    for (let index = 0; index < steps.length; index += 1) {
                      const step = steps[index]
                      await createAppointment({
                        client_id: editing.id,
                        service_id: step.service.id,
                        service_name: step.service.name,
                        scheduled_at: scheduleDate,
                        starts_at: starts[index],
                        duration_minutes: step.service.duration_minutes,
                        employee_id: step.employeeId,
                        notes: scheduleNotes,
                      })
                    }
                    toast.success(steps.length > 1 ? "Atendimentos marcados em sequência" : "Agendamento criado")
                    setScheduleNotes("")
                    setScheduleIds([])
                    onOpenChange(false)
                  } catch (error) {
                    toast.error(error instanceof Error ? error.message : "Não foi possível agendar.")
                  } finally {
                    setPending(false)
                  }
                }}
              >
                Salvar agendamento
              </Button>
              <div className="space-y-2">
                {upcomingAppointments.length === 0 ? (
                  <p className="text-sm text-muted-foreground">Nenhum atendimento futuro marcado.</p>
                ) : (
                  upcomingAppointments.map((item) => (
                    <div key={item.id} className="flex items-center justify-between gap-3 rounded-lg bg-secondary/40 px-3 py-2">
                      <div>
                        <p className="text-sm font-medium">{item.service_name}</p>
                        <p className="text-xs text-muted-foreground">{formatShortDate(item.scheduled_at)} · {item.starts_at}</p>
                        {item.public_token ? <p className="text-xs text-muted-foreground">Código para a cliente: {item.public_token}</p> : null}
                      </div>
                      <div className="flex items-center gap-2">
                        {item.visit_status === "completed" ? <span className="text-xs text-muted-foreground">Concluído</span> : (
                          <button
                            type="button"
                            className="text-xs text-primary"
                            onClick={async () => {
                              try {
                                await setVisitStatus(item.id, "completed")
                                toast.success("Atendimento concluído")
                              } catch (error) {
                                toast.error(error instanceof Error ? error.message : "Não foi possível concluir.")
                              }
                            }}
                          >
                            Concluir
                          </button>
                        )}
                        <button
                          className="text-muted-foreground hover:text-destructive"
                          aria-label="Remover agendamento"
                          onClick={async () => {
                            try {
                              await deleteAppointment(item.id)
                              toast.success("Agendamento removido")
                            } catch (error) {
                              toast.error(error instanceof Error ? error.message : "Não foi possível remover.")
                            }
                          }}
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        ) : null}

        <DialogFooter className={cn("border-t border-border pt-4 mt-2", editing && "sm:justify-between")}>
          {editing ? (
            <Button
              type="button"
              variant="destructive"
              disabled={pending}
              onClick={async () => {
                if (!window.confirm("Remover esta cliente e os pagamentos ligados a ela?")) return
                setPending(true)
                try {
                  await deleteClient(editing.id)
                  toast.success("Cliente removida")
                  onOpenChange(false)
                } catch (error) {
                  toast.error(error instanceof Error ? error.message : "Não foi possível remover.")
                } finally {
                  setPending(false)
                }
              }}
            >
              <Trash2 className="w-4 h-4" />
              Remover
            </Button>
          ) : (
            <span />
          )}
          <div className="flex w-full flex-col-reverse gap-2 sm:ml-auto sm:w-auto sm:flex-row">
            <Button type="button" variant="outline" disabled={pending} onClick={() => onOpenChange(false)}>
              Fechar
            </Button>
            <Button type="submit" form="client-profile-form" disabled={pending}>
              {pending ? "Salvando..." : editing ? "Salvar dados da cliente" : "Salvar cliente"}
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

function StartDateField({ value }: { value: string }) {
  return (
    <div className="space-y-2">
      <Label>Data de início</Label>
      <p className="text-sm text-foreground">{formatRecordDate(value)}</p>
    </div>
  )
}

function Field({
  label,
  value,
  onChange,
  required,
  placeholder,
}: {
  label: string
  value: string
  onChange: (value: string) => void
  required?: boolean
  placeholder?: string
}) {
  const id = label.toLowerCase().replace(/\s+/g, "-")
  return (
    <div className="space-y-2">
      <Label htmlFor={id}>{label}</Label>
      <Input id={id} value={value} required={required} placeholder={placeholder} onChange={(event) => onChange(event.target.value)} />
    </div>
  )
}

function ProAccess({ person }: { person: Employee }) {
  const { reload, salon } = useSalon()
  const [link, setLink] = useState("")
  const [busy, setBusy] = useState(false)
  async function invite(revoke: boolean) {
    if (revoke && !confirm("Revogar o acesso ao Pro e invalidar o convite?")) return
    setBusy(true)
    try {
      const { data, error } = await createClient().rpc("pro_invite", { p_employee: person.id, p_revoke: revoke })
      if (error) return void toast.error(error.message)
      setLink(revoke ? "" : location.origin + "/profissional/" + person.portal_slug + "#convite=" + data)
      toast.success(revoke ? "Acesso revogado" : "Convite válido por 24 horas. O anterior foi invalidado.")
      await reload()
    } finally { setBusy(false) }
  }
  return <details className="mt-3 text-sm">
    <summary className="cursor-pointer">Saloniza Pro · {person.portal_enabled === false ? "Desativado" : "Permissões e convite"}</summary>
    <div className="grid gap-2 py-3">
      {(["portal_agenda","portal_phone","portal_commissions"] as const).map((key,i) =>
        <label key={key}><input type="checkbox" checked={person[key] !== false} onChange={async e => {
          const {error} = await createClient().from("employees").update({[key]:e.target.checked}).eq("id",person.id)
          if (error) toast.error("Não foi possível salvar.")
          else await reload()
        }} /> {["Agenda", "Telefone da cliente", "Comissões"][i]}</label>)}
      <Button disabled={busy} variant="outline" onClick={()=>invite(false)}>Gerar novo convite</Button>
      {link && <><Button onClick={async()=>{await navigator.clipboard.writeText(link);toast.success("Convite copiado")}}>Copiar convite</Button>
        {!salon.demo && <a href={(whatsappHref(person.phone || "") || "https://wa.me/") + "?text=" + encodeURIComponent("Seu convite para o Saloniza Pro vale 24 horas. " + link)} target="_blank" rel="noreferrer">Compartilhar pelo WhatsApp</a>}</>}
      <Button variant="ghost" disabled={busy} onClick={()=>invite(true)}>Desativar acesso</Button>
    </div>
  </details>
}

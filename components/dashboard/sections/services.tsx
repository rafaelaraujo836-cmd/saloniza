"use client"

import { useState } from "react"
import { Plus, Trash2 } from "lucide-react"
import { toast } from "sonner"
import { ListAvatar } from "@/components/salon/list-avatar"
import { PersonPhoto } from "@/components/salon/person-photo"
import { useSalon } from "@/components/salon/salon-provider"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { formatBRL, formatDuration } from "@/lib/format"
import { serviceStaffIds } from "@/lib/service-staff"
import type { SalonService } from "@/lib/types"

export function ServicesSection() {
  const { services, employees, search, createService, updateService, deleteService } = useSalon()
  const [target, setTarget] = useState<SalonService | "new" | null>(null)
  const query = search.trim().toLowerCase()
  const visible = services.filter((service) => {
    if (!query) return true
    const names = serviceStaffIds(service).map((id) => employees.find((item) => item.id === id)?.name || "")
    return [service.name, ...names].join(" ").toLowerCase().includes(query)
  })

  return (
    <div className="space-y-6">
      <div className="flex justify-end">
        <Button onClick={() => setTarget("new")}>
          <Plus className="w-4 h-4" />
          Novo serviço
        </Button>
      </div>
      {visible.length === 0 ? (
        <div className="salon-surface p-8 text-sm text-muted-foreground">
          {query ? `Nenhum serviço encontrado para “${search.trim()}”.` : "Nenhum serviço cadastrado."}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {visible.map((service) => {
            const names = serviceStaffIds(service)
              .map((id) => employees.find((item) => item.id === id)?.name)
              .filter((name): name is string => Boolean(name))
            return (
              <button
                key={service.id}
                onClick={() => setTarget(service)}
                className="salon-surface p-4 text-left transition-[transform,border-color] duration-200 hover:-translate-y-0.5 hover:border-primary/30"
              >
                <div className="flex items-start gap-3">
                  <ListAvatar photo={service.photo_url} name={service.name} />
                  <div className="min-w-0 flex-1 space-y-2">
                    <div className="flex items-start justify-between gap-3">
                      <p className="font-medium text-foreground truncate">{service.name}</p>
                      <p className="text-sm font-semibold shrink-0">{formatBRL(service.price)}</p>
                    </div>
                    <p className="text-xs text-muted-foreground">
                      {formatDuration(service.duration_minutes)}
                      {service.commission_percent != null ? ` · Comissão ${service.commission_percent}%` : ""}
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {names.length === 0 ? <Badge variant="outline">Sem profissional vinculado</Badge> : names.slice(0, 3).map((name) => (
                        <Badge key={name} variant="secondary">{name}</Badge>
                      ))}
                      {names.length > 3 ? <Badge variant="outline">+{names.length - 3}</Badge> : null}
                    </div>
                  </div>
                </div>
              </button>
            )
          })}
        </div>
      )}
      <ServiceDialog
        key={target === "new" ? "new-service" : target?.id || "service-closed"}
        target={target}
        onOpenChange={(open) => !open && setTarget(null)}
        onCreate={createService}
        onUpdate={updateService}
        onDelete={deleteService}
      />
    </div>
  )
}

function ServiceDialog({
  target,
  onOpenChange,
  onCreate,
  onUpdate,
  onDelete,
}: {
  target: SalonService | "new" | null
  onOpenChange: (open: boolean) => void
  onCreate: (input: { name: string; price: number; duration_minutes: number; employee_ids: string[]; commission_percent: number | null }, photo: File | null) => Promise<void>
  onUpdate: (id: string, input: { name: string; price: number; duration_minutes: number; employee_ids: string[]; commission_percent: number | null }, photo: File | null) => Promise<void>
  onDelete: (id: string) => Promise<void>
}) {
  const { employees } = useSalon()
  const editing = target && target !== "new" ? target : null
  const [name, setName] = useState(editing?.name || "")
  const [price, setPrice] = useState(editing ? String(editing.price) : "")
  const [duration, setDuration] = useState(editing ? String(editing.duration_minutes) : "60")
  const [employeeIds, setEmployeeIds] = useState(() => serviceStaffIds(editing))
  const [commission, setCommission] = useState(editing?.commission_percent == null ? "" : String(editing.commission_percent))
  const [photoFile, setPhotoFile] = useState<File | null>(null)
  const [pending, setPending] = useState(false)

  return (
    <Dialog open={target !== null} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg max-h-[85vh] overflow-y-auto" key={editing?.id || "new-service"}>
        <form
          className="space-y-4"
          onSubmit={async (event) => {
            event.preventDefault()
            const priceValue = Number(price.replace(",", "."))
            const durationValue = Number(duration)
            const commissionValue = commission.trim() === "" ? null : Number(commission.replace(",", "."))
            if (!name.trim() || !Number.isFinite(priceValue) || priceValue < 0 || !Number.isFinite(durationValue) || durationValue <= 0) {
              toast.error("Informe nome, preço e duração em minutos.")
              return
            }
            if (commissionValue != null && (!Number.isFinite(commissionValue) || commissionValue < 0 || commissionValue > 100)) {
              toast.error("A comissão do serviço precisa ficar entre 0 e 100%.")
              return
            }
            const input = {
              name,
              price: priceValue,
              duration_minutes: durationValue,
              employee_ids: employeeIds,
              commission_percent: commissionValue,
            }
            setPending(true)
            try {
              if (editing) await onUpdate(editing.id, input, photoFile)
              else await onCreate(input, photoFile)
              toast.success(editing ? "Serviço atualizado" : "Serviço criado")
              onOpenChange(false)
            } catch (error) {
              toast.error(error instanceof Error ? error.message : "Não foi possível salvar.")
            } finally {
              setPending(false)
            }
          }}
        >
          <DialogHeader>
            <DialogTitle>{editing ? editing.name : "Novo serviço"}</DialogTitle>
          </DialogHeader>
          <PersonPhoto
            existing={editing?.photo_url || null}
            name={name || "Serviço"}
            hint="Foto opcional. Ao escolher, ela já entra no preview; use Ajustar foto só se quiser mudar o enquadramento."
            onChange={setPhotoFile}
          />
          <p className="text-xs text-muted-foreground">Marque quem faz este serviço. O nome entra como habilidade no perfil de cada uma, e no agendamento dá para escolher qual delas atende.</p>
          <div className="space-y-2">
            <Label htmlFor="service-name">Nome do serviço</Label>
            <Input id="service-name" value={name} onChange={(event) => setName(event.target.value)} required />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-2">
              <Label htmlFor="service-price">Preço</Label>
              <Input id="service-price" value={price} onChange={(event) => setPrice(event.target.value)} required />
            </div>
            <div className="space-y-2">
              <Label htmlFor="service-duration">Duração (minutos)</Label>
              <Input id="service-duration" type="number" min={1} value={duration} onChange={(event) => setDuration(event.target.value)} required />
            </div>
          </div>
          <div className="space-y-2">
            <Label htmlFor="service-commission">Comissão deste serviço (%)</Label>
            <Input
              id="service-commission"
              value={commission}
              onChange={(event) => setCommission(event.target.value)}
              placeholder="Usada quando a profissional recebe comissão por serviço"
            />
          </div>
          <fieldset className="space-y-2 rounded-lg border border-border p-3">
            <legend className="px-1 text-sm font-medium text-foreground">Profissionais</legend>
            {employees.length === 0 ? (
              <p className="text-sm text-muted-foreground">Nenhum profissional cadastrado.</p>
            ) : (
              employees.map((employee) => (
                <label key={employee.id} className="flex items-center gap-2 text-sm text-foreground">
                  <input
                    type="checkbox"
                    className="size-4 accent-accent"
                    checked={employeeIds.includes(employee.id)}
                    onChange={(event) => {
                      setEmployeeIds((current) => (
                        event.target.checked ? [...current, employee.id] : current.filter((id) => id !== employee.id)
                      ))
                    }}
                  />
                  {employee.name}
                </label>
              ))
            )}
          </fieldset>
          <DialogFooter className={editing ? "sm:justify-between" : undefined}>
            {editing ? (
              <Button
                type="button"
                variant="destructive"
                disabled={pending}
                onClick={async () => {
                  if (!window.confirm("Remover este serviço? Pagamentos antigos continuam no histórico.")) return
                  setPending(true)
                  try {
                    await onDelete(editing.id)
                    toast.success("Serviço removido")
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
            ) : null}
            <Button type="submit" disabled={pending}>{pending ? "Salvando..." : "Salvar"}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

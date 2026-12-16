"use client"

import { useState } from "react"
import { Plus, Trash2 } from "lucide-react"
import { toast } from "sonner"
import { BeforeAfterPreview } from "@/components/salon/before-after-preview"
import { DateInput } from "@/components/salon/date-input"
import { PersonPhoto } from "@/components/salon/person-photo"
import { PlanLocked } from "@/components/salon/plan-locked"
import { useSalon } from "@/components/salon/salon-provider"
import { stageSupabasePhoto } from "@/lib/stage-photo"
import { createClient } from "@/lib/supabase/client"
import { supabaseErrorMessage } from "@/lib/supabase/errors"
import { planLabel } from "@/lib/plan-access"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { formatShortDate, toISODate } from "@/lib/format"
import type { BeforeAfterCase } from "@/lib/types"

type BeforeAfterFormInput = {
  client_id: string
  service_id: string | null
  service_name: string
  notes: string
  captured_at: string
}

export function GallerySection() {
  const { salon, beforeAfterCases, clients, search, createBeforeAfter, updateBeforeAfter, deleteBeforeAfter, access, reload } = useSalon()
  const [target, setTarget] = useState<BeforeAfterCase | "new" | null>(null)
  if (!access.gallery) {
    return (
      <PlanLocked
        title="Galeria bloqueada"
        detail={`O plano ${planLabel(salon.subscription_plan)} não inclui antes e depois. Esse recurso entra no plano Profissional. As fotos já salvas continuam guardadas.`}
      />
    )
  }
  const query = search.trim().toLowerCase()

  const visible = beforeAfterCases.filter((item) => {
    if (!query) return true
    const client = clients.find((c) => c.id === item.client_id)
    const haystack = [client?.name || "", item.service_name, item.notes].join(" ").toLowerCase()
    return haystack.includes(query)
  })

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-sm text-muted-foreground">
          Armazene pares de fotos para comparar resultados. <span className="text-red-500 font-medium">Antes</span> em vermelho e{" "}
          <span className="text-emerald-500 font-medium">Depois</span> em verde.
        </p>
        <Button onClick={() => setTarget("new")}>
          <Plus className="w-4 h-4" />
          Novo antes e depois
        </Button>
      </div>

      {visible.length === 0 ? (
        <div className="bg-card border border-border rounded-xl p-8 text-sm text-muted-foreground">
          {query ? `Nenhum registro para “${search.trim()}”.` : "Nenhuma foto na galeria ainda."}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {visible.map((item) => {
            const client = clients.find((c) => c.id === item.client_id)
            const serviceLabel = item.service_name.trim()
            return (
              <div
                key={item.id}
                role="button"
                tabIndex={0}
                onClick={() => setTarget(item)}
                onKeyDown={(event) => {
                  if (event.key === "Enter") setTarget(item)
                }}
                className="text-left bg-card border border-border rounded-xl p-3 sm:p-4 hover:border-accent/50 transition-colors space-y-3"
              >
                <BeforeAfterPreview beforeUrl={item.before_photo_url} afterUrl={item.after_photo_url} />
                <div className="space-y-1 min-w-0">
                  <div className="flex items-start justify-between gap-2">
                    <p className="font-medium text-foreground truncate">{client?.name || "Cliente removida"}</p>
                    <p className="text-xs text-muted-foreground shrink-0">{formatShortDate(item.captured_at)}</p>
                  </div>
                  {serviceLabel ? (
                    <span className="inline-flex rounded-md border border-border bg-secondary px-2 py-0.5 text-xs font-medium text-foreground">
                      Serviço feito: {serviceLabel}
                    </span>
                  ) : (
                    <span className="text-xs text-muted-foreground">Serviço feito não informado</span>
                  )}
                  <button
                    type="button"
                    className="text-xs text-primary"
                    onClick={async (event) => {
                      event.stopPropagation()
                      const supabase = createClient()
                      const next = !item.show_public
                      let before: Awaited<ReturnType<typeof stageSupabasePhoto>> | null = null
                      let after: Awaited<ReturnType<typeof stageSupabasePhoto>> | null = null
                      try {
                        before = await stageSupabasePhoto(supabase, item.before_photo_url, next)
                        after = await stageSupabasePhoto(supabase, item.after_photo_url, next)
                        const { error } = await supabase.from("before_after_cases").update({
                          show_public: next,
                          before_photo_url: before.nextUrl,
                          after_photo_url: after.nextUrl,
                        }).eq("id", item.id)
                        if (error) {
                          await before.rollback()
                          await after.rollback()
                          toast.error(supabaseErrorMessage(error))
                          return
                        }
                      } catch (error) {
                        await before?.rollback()
                        await after?.rollback()
                        toast.error(error instanceof Error ? error.message : "Não foi possível mudar a vitrine.")
                        return
                      }
                      if (!before || !after) return
                      await before.commit()
                      await after.commit()
                      toast.success(item.show_public ? "Foto retirada da vitrine" : "Foto publicada na vitrine")
                      await reload()
                    }}
                  >
                    {item.show_public ? "Na vitrine" : "Publicar na vitrine"}
                  </button>
                </div>
              </div>
            )
          })}
        </div>
      )}

      <GalleryDialog
        key={target === "new" ? "new-before-after" : target?.id || "gallery-closed"}
        target={target}
        onOpenChange={(open) => !open && setTarget(null)}
        onCreate={createBeforeAfter}
        onUpdate={updateBeforeAfter}
        onDelete={deleteBeforeAfter}
      />
    </div>
  )
}

function GalleryDialog({
  target,
  onOpenChange,
  onCreate,
  onUpdate,
  onDelete,
}: {
  target: BeforeAfterCase | "new" | null
  onOpenChange: (open: boolean) => void
  onCreate: (input: BeforeAfterFormInput, before: File, after: File) => Promise<void>
  onUpdate: (id: string, input: BeforeAfterFormInput, before: File | null, after: File | null) => Promise<void>
  onDelete: (id: string) => Promise<void>
}) {
  const { clients, services } = useSalon()
  const editing = target && target !== "new" ? target : null
  const [clientId, setClientId] = useState(editing?.client_id || "")
  const [serviceId, setServiceId] = useState(editing?.service_id || "")
  const [customServiceName, setCustomServiceName] = useState(
    editing && !editing.service_id ? editing.service_name : "",
  )
  const [notes, setNotes] = useState(editing?.notes || "")
  const [capturedAt, setCapturedAt] = useState(editing?.captured_at || toISODate(new Date()))
  const [beforeFile, setBeforeFile] = useState<File | null>(null)
  const [afterFile, setAfterFile] = useState<File | null>(null)
  const [pending, setPending] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)

  const previewBefore = beforeFile ? URL.createObjectURL(beforeFile) : editing?.before_photo_url || null
  const previewAfter = afterFile ? URL.createObjectURL(afterFile) : editing?.after_photo_url || null

  function buildInput(): BeforeAfterFormInput | null {
    const selected = services.find((item) => item.id === serviceId)
    const service_name = selected?.name || customServiceName.trim()
    if (!service_name) {
      toast.error("Escolha o serviço feito.")
      return null
    }
    return {
      client_id: clientId,
      service_id: selected?.id || null,
      service_name,
      notes,
      captured_at: capturedAt,
    }
  }

  async function onSubmit(event: React.FormEvent) {
    event.preventDefault()
    if (!clientId) {
      toast.error("Escolha a cliente.")
      return
    }
    const input = buildInput()
    if (!input) return
    setPending(true)
    try {
      if (editing) {
        await onUpdate(editing.id, input, beforeFile, afterFile)
        toast.success("Galeria atualizada")
      } else {
        if (!beforeFile || !afterFile) {
          toast.error("Envie a foto de antes e a de depois.")
          setPending(false)
          return
        }
        await onCreate(input, beforeFile, afterFile)
        toast.success("Adicionado à galeria")
      }
      onOpenChange(false)
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Não foi possível salvar.")
    } finally {
      setPending(false)
    }
  }

  return (
    <Dialog open={target !== null} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-2xl max-h-[90vh] overflow-y-auto">
        <form className="space-y-4" onSubmit={onSubmit}>
          <DialogHeader>
            <DialogTitle>{editing ? "Editar antes e depois" : "Novo antes e depois"}</DialogTitle>
          </DialogHeader>

          {previewBefore && previewAfter ? (
            <BeforeAfterPreview beforeUrl={previewBefore} afterUrl={previewAfter} />
          ) : (
            <p className="text-sm text-muted-foreground rounded-lg border border-dashed border-border p-4 text-center">
              Adicione as duas fotos abaixo para ver a comparação lado a lado.
            </p>
          )}

          <div className="grid gap-6 sm:grid-cols-2 sm:gap-4">
            <div className="space-y-2">
              <Label>Foto — antes (vermelho)</Label>
              <PersonPhoto
                existing={editing?.before_photo_url || null}
                name="Antes"
                hint="Vertical 9:16, como foto de celular, para mostrar o cabelo inteiro."
                format="portrait"
                onChange={setBeforeFile}
              />
            </div>
            <div className="space-y-2">
              <Label>Foto — depois (verde)</Label>
              <PersonPhoto
                existing={editing?.after_photo_url || null}
                name="Depois"
                hint="Vertical 9:16, como foto de celular, para mostrar o cabelo inteiro."
                format="portrait"
                onChange={setAfterFile}
              />
            </div>
          </div>

          <div className="space-y-2">
            <Label htmlFor="gallery-client">Cliente</Label>
            <select
              id="gallery-client"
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
            <Label htmlFor="gallery-service">Serviço feito</Label>
            <select
              id="gallery-service"
              value={serviceId}
              onChange={(event) => {
                setServiceId(event.target.value)
                if (event.target.value) setCustomServiceName("")
              }}
              className="h-9 w-full rounded-md border border-input bg-transparent px-3 text-sm"
              required={!customServiceName.trim()}
            >
              <option value="">Outro serviço</option>
              {services.map((service) => (
                <option key={service.id} value={service.id}>
                  {service.name}
                </option>
              ))}
            </select>
          </div>

          {!serviceId ? (
            <div className="space-y-2">
              <Label htmlFor="gallery-custom-service">Nome do serviço feito</Label>
              <Input
                id="gallery-custom-service"
                value={customServiceName}
                onChange={(event) => setCustomServiceName(event.target.value)}
                placeholder="Escova, coloração, progressiva..."
                required
              />
            </div>
          ) : null}

          <div className="space-y-2">
            <Label htmlFor="gallery-date">Data do registro</Label>
            <DateInput id="gallery-date" value={capturedAt} onChange={setCapturedAt} required />
          </div>

          <div className="space-y-2">
            <Label htmlFor="gallery-notes">Observações</Label>
            <Textarea id="gallery-notes" value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Produtos usados, sessão, detalhes..." />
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
                        toast.success("Registro removido")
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
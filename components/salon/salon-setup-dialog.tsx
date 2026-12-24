"use client"

import { useEffect, useState } from "react"
import { toast } from "sonner"
import { PersonPhoto } from "@/components/salon/person-photo"
import { useSalon } from "@/components/salon/salon-provider"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
const DEFAULT_SALON_NAME = "Meu salão"

function setupStorageKey(userId: string) {
  return `salon-setup-done-${userId}`
}

export function SalonSetupDialog({ onOpenSettings }: { onOpenSettings?: () => void }) {
  const { user, salon, saveSalon } = useSalon()
  const [open, setOpen] = useState(false)
  const [name, setName] = useState(salon.name)
  const [file, setFile] = useState<File | null>(null)
  const [removePhoto, setRemovePhoto] = useState(false)
  const [pending, setPending] = useState(false)

  useEffect(() => {
    if (!user?.id) return
    try {
      if (localStorage.getItem(setupStorageKey(user.id))) return
    } catch {
      return
    }
    const needsSetup = salon.name.trim() === DEFAULT_SALON_NAME || !salon.logo_url
    if (needsSetup) setOpen(true)
  }, [user?.id, salon.name, salon.logo_url])

  function markDone() {
    if (!user?.id) return
    try {
      localStorage.setItem(setupStorageKey(user.id), new Date().toISOString())
    } catch {
      // ignore
    }
  }

  function dismiss() {
    markDone()
    setOpen(false)
  }

  async function onSubmit(event: React.FormEvent) {
    event.preventDefault()
    if (!name.trim()) {
      toast.error("Informe o nome do estabelecimento.")
      return
    }
    setPending(true)
    try {
      await saveSalon(
        {
          name: name.trim(),
          document_type: salon.document_type,
          document: salon.document || "",
          whatsapp: salon.whatsapp || "",
        },
        file,
        removePhoto && !file,
      )
      toast.success("Estabelecimento configurado")
      markDone()
      setOpen(false)
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Não foi possível salvar.")
    } finally {
      setPending(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={(next) => !next && dismiss()}>
      <DialogContent className="sm:max-w-md">
        <form onSubmit={onSubmit}>
          <DialogHeader>
            <DialogTitle>Configure seu estabelecimento</DialogTitle>
            <p className="text-sm text-muted-foreground pt-1">O nome e a foto aparecem no painel e no link de agendamento. Depois, cadastre serviços, profissionais e compartilhe o link.</p>
          </DialogHeader>

          <div className="space-y-4 py-2">
            <PersonPhoto
              existing={salon.logo_url}
              name={name}
              hint="Opcional. Toque na foto para enviar e use Ajustar foto para o enquadramento."
              allowRemove
              onChange={(next) => {
                setFile(next)
                setRemovePhoto(next === null)
              }}
            />

            <div className="space-y-2">
              <Label htmlFor="setup-salon-name">Nome do estabelecimento</Label>
              <Input
                id="setup-salon-name"
                value={name}
                onChange={(event) => setName(event.target.value)}
                placeholder="Studio Aurora, Barbearia Central..."
                required
              />
            </div>
          </div>

          <DialogFooter className="flex-col-reverse gap-2 sm:flex-row sm:justify-between">
            <Button
              type="button"
              variant="ghost"
              disabled={pending}
              onClick={() => {
                dismiss()
                onOpenSettings?.()
              }}
            >
              Abrir configurações completas
            </Button>
            <div className="flex flex-col-reverse gap-2 sm:flex-row">
              <Button type="button" variant="outline" disabled={pending} onClick={dismiss}>
                Agora não
              </Button>
              <Button type="submit" disabled={pending}>
                {pending ? "Salvando..." : "Salvar"}
              </Button>
            </div>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

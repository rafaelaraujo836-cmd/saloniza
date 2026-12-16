"use client"

import { useState } from "react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { createClient } from "@/lib/supabase/client"
import { supabaseErrorMessage } from "@/lib/supabase/errors"

export function PrivacyTools() {
  const [confirmation, setConfirmation] = useState("")
  const [pending, setPending] = useState(false)

  async function download() {
    setPending(true)
    try {
      const supabase = createClient()
      const { data, error } = await supabase.rpc("export_my_salon")
      if (error) throw error
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" })
      const url = URL.createObjectURL(blob)
      const link = document.createElement("a")
      link.href = url
      link.download = "saloniza-meus-dados.json"
      link.click()
      URL.revokeObjectURL(url)
    } catch (error) {
      toast.error(supabaseErrorMessage(error instanceof Error ? error : { message: "Não foi possível concluir." }))
    } finally {
      setPending(false)
    }
  }

  async function anonymize() {
    if (confirmation !== "APAGAR") {
      toast.error("Digite APAGAR para confirmar.")
      return
    }
    setPending(true)
    try {
      const supabase = createClient()
      const { error } = await supabase.rpc("anonymize_my_clients")
      if (error) throw error
      setConfirmation("")
      toast.success("Os cadastros das clientes foram anonimizados. Cobranças e horários permanecem.")
    } catch (error) {
      toast.error(supabaseErrorMessage(error instanceof Error ? error : { message: "Não foi possível concluir." }))
    } finally {
      setPending(false)
    }
  }

  return (
    <section className="space-y-4 rounded-xl border border-border bg-card p-5 lg:col-span-2">
      <div>
        <h2 className="text-base font-semibold">Privacidade dos dados do salão</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          A exportação reúne os dados desta conta. A anonimização tira nome, telefone, CPF e foto das clientes e não apaga lançamentos que precisem ser guardados.
        </p>
      </div>
      <Button type="button" variant="outline" disabled={pending} onClick={download}>Baixar meus dados</Button>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <Input value={confirmation} onChange={(event) => setConfirmation(event.target.value)} placeholder="Digite APAGAR" className="max-w-xs" />
        <Button type="button" variant="outline" disabled={pending} onClick={anonymize}>Anonimizar clientes</Button>
      </div>
    </section>
  )
}

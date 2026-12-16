"use client"

import { useEffect, useState } from "react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { createClient } from "@/lib/supabase/client"

export function OwnerSecurityCard() {
  const [factorId, setFactorId] = useState<string | null>(null)
  const [qr, setQr] = useState("")
  const [secret, setSecret] = useState("")
  const [code, setCode] = useState("")
  const [pending, setPending] = useState(false)
  const [enabled, setEnabled] = useState(false)

  useEffect(() => {
    const supabase = createClient()
    supabase.auth.mfa.listFactors().then(({ data }) => {
      setEnabled(Boolean(data?.totp?.some((item) => item.status === "verified")))
    }).catch(() => undefined)
  }, [])

  async function start() {
    setPending(true)
    try {
      const supabase = createClient()
      const { data, error } = await supabase.auth.mfa.enroll({ factorType: "totp", friendlyName: "Saloniza" })
      if (error) throw error
      setFactorId(data.id)
      setQr(data.totp.qr_code)
      setSecret(data.totp.secret)
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Não foi possível iniciar o segundo fator.")
    } finally {
      setPending(false)
    }
  }

  async function confirm(event: React.FormEvent) {
    event.preventDefault()
    if (!factorId) return
    setPending(true)
    try {
      const supabase = createClient()
      const challenge = await supabase.auth.mfa.challenge({ factorId })
      if (challenge.error || !challenge.data) throw challenge.error || new Error("Não foi possível confirmar.")
      const verified = await supabase.auth.mfa.verify({ factorId, challengeId: challenge.data.id, code: code.replace(/\s/g, "") })
      if (verified.error) throw verified.error
      setEnabled(true)
      setFactorId(null)
      setQr("")
      setSecret("")
      setCode("")
      toast.success("Segundo fator ativado nesta conta. Ele não é obrigatório para os outros salões.")
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Código inválido.")
    } finally {
      setPending(false)
    }
  }

  async function disable() {
    const supabase = createClient()
    const { data } = await supabase.auth.mfa.listFactors()
    const factor = data?.totp?.find((item) => item.status === "verified")
    if (!factor) return
    const { error } = await supabase.auth.mfa.unenroll({ factorId: factor.id })
    if (error) {
      toast.error("Não foi possível desativar.")
      return
    }
    setEnabled(false)
    toast.success("Segundo fator desativado.")
  }

  return (
    <section className="space-y-4 rounded-xl border border-border bg-card p-5 lg:col-span-2">
      <div>
        <h2 className="text-base font-semibold">Segundo fator da conta</h2>
        <p className="mt-1 text-sm text-muted-foreground">Opcional. Use um aplicativo compatível com o padrão TOTP. As outras contas da Saloniza não são obrigadas a usar.</p>
      </div>
      {enabled ? (
        <Button type="button" variant="outline" onClick={disable}>Desativar segundo fator</Button>
      ) : factorId ? (
        <form onSubmit={confirm} className="space-y-3">
          {qr ? <img src={qr} alt="QR Code da conta" className="h-44 w-44 rounded-md bg-white p-2" /> : null}
          <p className="break-all font-mono text-sm">{secret}</p>
          <div className="max-w-xs space-y-2">
            <Label htmlFor="owner-mfa">Código de 6 dígitos</Label>
            <Input id="owner-mfa" inputMode="numeric" autoComplete="one-time-code" value={code} onChange={(event) => setCode(event.target.value)} required />
          </div>
          <Button type="submit" disabled={pending}>Confirmar</Button>
        </form>
      ) : (
        <Button type="button" variant="outline" disabled={pending} onClick={start}>Ativar segundo fator</Button>
      )}
    </section>
  )
}

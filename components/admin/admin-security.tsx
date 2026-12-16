"use client"

import { useEffect, useState } from "react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { PasswordInput } from "@/components/ui/password-input"
import { Label } from "@/components/ui/label"
import { adminCall } from "@/lib/admin"

type Status = { enabled?: boolean; recovery_remaining?: number }

async function mfa(body: Record<string, unknown>) {
  const response = await fetch("/api/admin/mfa", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  })
  const payload = await response.json().catch(() => ({})) as { error?: string; secret?: string; qr?: string; recoveryCodes?: string[] }
  if (!response.ok) throw new Error(payload.error || "Não foi possível concluir.")
  return payload
}

export function AdminSecurity({ token, onExpired }: { token: string; onExpired: (error: unknown) => void }) {
  const [status, setStatus] = useState<Status>({})
  const [setup, setSetup] = useState<{ secret: string; qr?: string } | null>(null)
  const [code, setCode] = useState("")
  const [password, setPassword] = useState("")
  const [recovery, setRecovery] = useState<string[] | null>(null)
  const [pending, setPending] = useState(false)

  useEffect(() => {
    let active = true
    adminCall<Status>("admin_mfa_status", { p_token: token })
      .then((result) => {
        if (active) setStatus(result || {})
      })
      .catch(onExpired)
    return () => {
      active = false
    }
    // A função de sessão expirada muda a cada renderização do painel.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token])

  async function start() {
    setPending(true)
    try {
      const result = await mfa({ action: "setup-start", token })
      setSetup({ secret: result.secret || "", qr: result.qr })
      setRecovery(null)
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Não foi possível iniciar.")
    } finally {
      setPending(false)
    }
  }

  async function confirm(event: React.FormEvent) {
    event.preventDefault()
    setPending(true)
    try {
      const result = await mfa({ action: "setup-confirm", token, code })
      setRecovery(result.recoveryCodes || [])
      setSetup(null)
      setCode("")
      setStatus({ enabled: true, recovery_remaining: result.recoveryCodes?.length || 0 })
      toast.success("Segundo fator ativado. Guarde os códigos de recuperação.")
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Código inválido.")
    } finally {
      setPending(false)
    }
  }

  async function disable(event: React.FormEvent) {
    event.preventDefault()
    setPending(true)
    try {
      await mfa({ action: "disable", token, password })
      setPassword("")
      setStatus({ enabled: false, recovery_remaining: 0 })
      toast.success("Segundo fator desativado neste navegador continua conectado.")
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Não foi possível desativar.")
    } finally {
      setPending(false)
    }
  }

  return (
    <section className="space-y-4 rounded-xl border border-border bg-card p-5 lg:col-span-2">
      <div>
        <h2 className="text-base font-semibold">Segurança</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          O segundo fator é opcional até você concluir o cadastro e guardar os códigos. Ele usa um aplicativo compatível com Google Authenticator ou Microsoft Authenticator.
        </p>
      </div>
      <p className="text-sm text-foreground">
        {status.enabled ? `Ativo. Códigos de recuperação restantes: ${status.recovery_remaining ?? 0}.` : "Ainda não ativado. O login atual continua só com e-mail e senha."}
      </p>
      {recovery ? (
        <div className="space-y-2 rounded-lg border border-border bg-secondary p-4">
          <p className="text-sm text-foreground">Estes códigos aparecem uma única vez. Cada um serve para entrar se você perder o celular.</p>
          <ul className="grid gap-1 font-mono text-sm sm:grid-cols-2">
            {recovery.map((item) => <li key={item}>{item}</li>)}
          </ul>
        </div>
      ) : null}
      {!status.enabled && !setup ? (
        <Button type="button" variant="outline" disabled={pending} onClick={start}>Ativar segundo fator</Button>
      ) : null}
      {setup ? (
        <form onSubmit={confirm} className="space-y-4">
          {setup.qr ? <img src={setup.qr} alt="QR Code do segundo fator" className="h-44 w-44 rounded-md bg-white p-2" /> : null}
          <p className="text-sm text-muted-foreground">Se não puder ler o QR Code, digite esta chave no aplicativo:</p>
          <p className="break-all font-mono text-sm">{setup.secret}</p>
          <div className="max-w-xs space-y-2">
            <Label htmlFor="admin-mfa-code">Código de 6 dígitos</Label>
            <Input id="admin-mfa-code" inputMode="numeric" autoComplete="one-time-code" value={code} onChange={(event) => setCode(event.target.value)} required />
          </div>
          <Button type="submit" disabled={pending}>Confirmar e gerar códigos</Button>
        </form>
      ) : null}
      {status.enabled ? (
        <form onSubmit={disable} className="space-y-3 border-t border-border pt-4">
          <Label htmlFor="admin-mfa-password">Senha atual para desativar</Label>
          <PasswordInput id="admin-mfa-password" value={password} onChange={(event) => setPassword(event.target.value)} autoComplete="current-password" required />
          <Button type="submit" variant="outline" disabled={pending}>Desativar segundo fator</Button>
        </form>
      ) : null}
    </section>
  )
}

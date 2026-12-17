"use client"

import { useEffect, useState } from "react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { adminCall } from "@/lib/admin"

type Status = { enabled?: boolean; recovery_remaining?: number }
type Alert = { at?: string; action?: string; result?: string }

const ALERT_LABEL: Record<string, string> = {
  admin_login: "Tentativa de entrada recusada",
  admin_login_new_ip: "Entrada a partir de um endereço novo",
  admin_session_expired: "Sessão encerrada por inatividade ou prazo",
  admin_mfa_challenge: "Código do segundo fator recusado",
  admin_mfa_recovery: "Código de recuperação recusado",
  admin_mfa_disable: "Tentativa de desligar o segundo fator",
  admin_mfa_arm: "Confirmação da recuperação recusada",
}

async function mfa(body: Record<string, unknown>) {
  const response = await fetch("/api/admin/mfa", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  })
  const payload = await response.json().catch(() => ({})) as { error?: string; secret?: string; qr?: string; recoveryCodes?: string[]; ok?: boolean }
  if (!response.ok) throw new Error(payload.error || "Não foi possível concluir.")
  return payload
}

export function AdminSecurity({ token, onExpired }: { token: string; onExpired: (error: unknown) => void }) {
  const [status, setStatus] = useState<Status>({})
  const [setup, setSetup] = useState<{ secret: string; qr?: string } | null>(null)
  const [code, setCode] = useState("")
  const [recovery, setRecovery] = useState<string[] | null>(null)
  const [armCode, setArmCode] = useState("")
  const [alerts, setAlerts] = useState<Alert[]>([])
  const [pending, setPending] = useState(false)

  useEffect(() => {
    let active = true
    adminCall<Status>("admin_mfa_status", { p_token: token })
      .then((result) => {
        if (active) setStatus(result || {})
      })
      .catch(onExpired)
    adminCall<Alert[]>("admin_security_feed", { p_token: token }, { touch: false })
      .then((result) => {
        if (active && Array.isArray(result)) setAlerts(result)
      })
      .catch(() => undefined)
    return () => {
      active = false
    }
    // A função de sessão expirada muda a cada renderização do painel.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token])

  async function start() {
    setPending(true)
    try {
      const result = await mfa({ action: "setup-start" })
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
      const result = await mfa({ action: "setup-confirm", code })
      setRecovery(result.recoveryCodes || [])
      setSetup(null)
      setCode("")
      setStatus({ enabled: false, recovery_remaining: result.recoveryCodes?.length || 0 })
      toast.success("Guarde os códigos e confirme um deles para ativar.")
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Código inválido.")
    } finally {
      setPending(false)
    }
  }

  async function arm(event: React.FormEvent) {
    event.preventDefault()
    setPending(true)
    try {
      await mfa({ action: "setup-arm", code: armCode })
      setArmCode("")
      setRecovery(null)
      setStatus({ enabled: true, recovery_remaining: Math.max((status.recovery_remaining || 1) - 0, 0) })
      toast.success("Segundo fator ativado. A próxima entrada pede o código do aplicativo.")
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Código inválido.")
    } finally {
      setPending(false)
    }
  }

  return (
    <section className="space-y-4 rounded-xl border border-border bg-card p-5 lg:col-span-2">
      <div>
        <h2 className="text-base font-semibold">Segurança</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          A sessão expira após 15 minutos sem uso e, no máximo, em 8 horas. O segundo fator passa a ser obrigatório só depois que você confirmar um código de recuperação. Até lá, a entrada continua com o e-mail e a senha exclusivos do administrador.
        </p>
      </div>
      <p className="text-sm text-foreground">
        {status.enabled ? `Segundo fator ativo. Códigos de recuperação restantes: ${status.recovery_remaining ?? 0}.` : "Ainda não ativado. O login atual continua só com e-mail e senha."}
      </p>
      {alerts.length > 0 ? (
        <ul className="space-y-1 text-sm text-muted-foreground">
          {alerts.map((item, index) => (
            <li key={`${item.at}-${index}`}>{ALERT_LABEL[item.action || ""] || "Atividade recusada"}{item.at ? ` · ${item.at.slice(0, 16).replace("T", " ")}` : ""}</li>
          ))}
        </ul>
      ) : null}
      {recovery ? (
        <div className="space-y-3 rounded-lg border border-border bg-secondary p-4">
          <p className="text-sm text-foreground">Estes códigos aparecem uma única vez. Guarde-os fora do celular. O segundo fator só liga depois que você confirmar um deles.</p>
          <ul className="grid gap-1 font-mono text-sm sm:grid-cols-2">
            {recovery.map((item) => <li key={item}>{item}</li>)}
          </ul>
          <form onSubmit={arm} className="max-w-xs space-y-2">
            <Label htmlFor="admin-mfa-arm">Confirmar um código de recuperação</Label>
            <Input id="admin-mfa-arm" value={armCode} onChange={(event) => setArmCode(event.target.value)} autoComplete="off" required />
            <Button type="submit" disabled={pending}>Ativar segundo fator</Button>
          </form>
        </div>
      ) : null}
      {!status.enabled && !setup && !recovery ? (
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
    </section>
  )
}

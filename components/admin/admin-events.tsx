"use client"

import { useEffect, useState } from "react"
import { adminCall } from "@/lib/admin"

type EventRow = {
  id: number
  occurred_at: string
  actor_kind: string
  actor_id: string | null
  salon_id: string | null
  action: string
  result: string
}

const ACTIONS = [
  ["", "Todos"],
  ["admin_login", "Login do administrador"],
  ["admin_login_mfa_challenge", "Desafio do segundo fator"],
  ["admin_mfa_enabled", "Ativação do segundo fator"],
  ["admin_mfa_disabled", "Desativação do segundo fator"],
  ["admin_password_change", "Senha do administrador"],
  ["admin_mfa_recovery", "Recuperação do administrador"],
  ["staff_access_revoked", "Acesso de funcionário"],
  ["privacy_request", "Pedido de privacidade"],
  ["data_export", "Exportação"],
  ["client_anonymized", "Anonimização"],
  ["whatsapp_credentials", "WhatsApp"],
  ["backup_failed", "Falha de backup"],
] as const

export function AdminEventsPage({ token, onExpired }: { token: string; onExpired: (error: unknown) => void }) {
  const [action, setAction] = useState("")
  const [rows, setRows] = useState<EventRow[]>([])
  const [before, setBefore] = useState<number | null>(null)

  function load(nextBefore: number | null, replace: boolean) {
    adminCall<EventRow[]>("admin_security_events", {
      p_token: token,
      p_action: action,
      p_before: nextBefore,
      p_limit: 30,
    }).then((result) => {
      const list = result || []
      setRows((current) => replace ? list : [...current, ...list])
      setBefore(list.length ? list[list.length - 1].id : nextBefore)
    }).catch(onExpired)
  }

  useEffect(() => {
    load(null, true)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token, action])

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-semibold">Eventos</h1>
        <p className="mt-1 text-sm text-muted-foreground">Histórico reduzido de segurança. Não guarda senha, token nem o corpo das mensagens.</p>
      </div>
      <label className="block max-w-xs space-y-2 text-sm">
        Filtro
        <select
          value={action}
          onChange={(event) => setAction(event.target.value)}
          className="h-9 w-full rounded-md border border-input bg-transparent px-3"
        >
          {ACTIONS.map(([value, label]) => <option key={value || "all"} value={value}>{label}</option>)}
        </select>
      </label>
      <div className="overflow-x-auto rounded-xl border border-border">
        <table className="w-full min-w-[40rem] text-left text-sm">
          <thead className="border-b border-border text-muted-foreground">
            <tr>
              <th className="px-3 py-2 font-medium">Quando</th>
              <th className="px-3 py-2 font-medium">Ação</th>
              <th className="px-3 py-2 font-medium">Resultado</th>
              <th className="px-3 py-2 font-medium">Responsável</th>
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 ? (
              <tr><td className="px-3 py-4 text-muted-foreground" colSpan={4}>Nenhum evento neste filtro.</td></tr>
            ) : rows.map((row) => (
              <tr key={row.id} className="border-b border-border last:border-0">
                <td className="px-3 py-2">{new Date(row.occurred_at).toLocaleString("pt-BR")}</td>
                <td className="px-3 py-2">{ACTIONS.find(([value]) => value === row.action)?.[1] || row.action}</td>
                <td className="px-3 py-2">{row.result}</td>
                <td className="px-3 py-2 font-mono text-xs">{row.actor_id ? row.actor_id.slice(0, 8) : "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {rows.length >= 30 ? (
        <button type="button" className="text-sm text-muted-foreground hover:text-foreground" onClick={() => load(before, false)}>
          Carregar mais
        </button>
      ) : null}
    </div>
  )
}

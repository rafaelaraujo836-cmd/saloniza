"use client"

import { useEffect, useState } from "react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { adminCall } from "@/lib/admin"
import { formatShortDate, textIncludes } from "@/lib/format"

type ReferralPerson = {
  name: string
  registered_at: string
  paid_at: string | null
}

type ReferralAccount = {
  id: string
  name: string
  code: string | null
  registered: number
  paid: number
  rewards: number
  pending: number
  referrals: ReferralPerson[]
}

export function AdminReferralsPage({ token, onExpired, query }: { token: string; onExpired: () => void; query: string }) {
  const [rows, setRows] = useState<ReferralAccount[]>([])
  const [openId, setOpenId] = useState<string | null>(null)

  useEffect(() => {
    let active = true
    adminCall<ReferralAccount[]>("admin_list_referrals", { p_token: token })
      .then((data) => {
        if (!active) return
        setRows(Array.isArray(data) ? data : [])
      })
      .catch((error: unknown) => {
        const message = error instanceof Error ? error.message : "Não foi possível carregar as indicações."
        if (message.toLowerCase().includes("sessão")) onExpired()
        else toast.error(message)
      })
    return () => {
      active = false
    }
  }, [token, onExpired])

  const visible = rows.filter((row) => textIncludes(query, row.name, row.code || ""))

  async function copyLink(code: string) {
    const link = `${window.location.origin}/login?criar=1&indicacao=${code}`
    try {
      await navigator.clipboard.writeText(link)
      toast.success("Link copiado.")
    } catch {
      toast.error("Não foi possível copiar o link.")
    }
  }

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-semibold">Indicações</h1>
        <p className="mt-1 max-w-2xl text-sm text-muted-foreground">
          Quem já pagou uma assinatura tem um link. A indicação conta quando a pessoa entra por esse link, cria a conta e o pagamento do plano é confirmado. A cada 5 indicações pagas, a próxima mensalidade de quem indicou fica grátis.
        </p>
      </div>
      {visible.length === 0 ? (
        <div className="rounded-xl border border-border bg-card p-8 text-sm text-muted-foreground">
          {rows.length === 0 ? "Nenhuma assinatura com link de indicação ainda." : "Nenhuma indicação para essa busca."}
        </div>
      ) : (
        <div className="space-y-3">
          {visible.map((row) => {
            const open = openId === row.id
            return (
              <article key={row.id} className="rounded-xl border border-border bg-card p-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h2 className="text-base font-semibold">{row.name}</h2>
                    <p className="mt-1 text-sm text-muted-foreground">
                      {row.paid} {row.paid === 1 ? "paga" : "pagas"} de {row.registered} {row.registered === 1 ? "cadastro" : "cadastros"}
                      {" · "}
                      {row.rewards} {row.rewards === 1 ? "mensalidade grátis" : "mensalidades grátis"}
                      {row.pending > 0 ? ` · ${row.pending} na próxima cobrança` : ""}
                    </p>
                  </div>
                  {row.code ? (
                    <Button type="button" variant="outline" onClick={() => { void copyLink(row.code || "") }}>Copiar link</Button>
                  ) : null}
                </div>
                {row.referrals.length > 0 ? (
                  <button type="button" className="mt-3 text-sm text-primary" onClick={() => setOpenId(open ? null : row.id)}>
                    {open ? "Ocultar indicados" : "Ver indicados"}
                  </button>
                ) : (
                  <p className="mt-3 text-sm text-muted-foreground">Ninguém se cadastrou por este link ainda.</p>
                )}
                {open ? (
                  <ul className="mt-3 space-y-2 text-sm">
                    {row.referrals.map((person) => (
                      <li key={`${person.name}-${person.registered_at}`} className="flex flex-wrap justify-between gap-2 border-t border-border pt-2">
                        <span>{person.name}</span>
                        <span className="text-muted-foreground">
                          {person.paid_at ? `Pagou em ${formatShortDate(String(person.paid_at).slice(0, 10))}` : `Cadastro em ${formatShortDate(String(person.registered_at).slice(0, 10))} · sem pagamento`}
                        </span>
                      </li>
                    ))}
                  </ul>
                ) : null}
              </article>
            )
          })}
        </div>
      )}
    </div>
  )
}

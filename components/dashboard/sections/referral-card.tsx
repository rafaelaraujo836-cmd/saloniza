"use client"

import { useEffect, useState } from "react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { createClient } from "@/lib/supabase/client"

type ReferralStatus = {
  eligible: boolean
  code: string | null
  registered: number
  paid: number
  rewards: number
  pending: number
}

export function ReferralCard() {
  const [status, setStatus] = useState<ReferralStatus | null>(null)

  useEffect(() => {
    const supabase = createClient()
    void supabase.rpc("own_referral").then(({ data }) => {
      if (!data || typeof data !== "object") return
      const row = data as Partial<ReferralStatus>
      setStatus({
        eligible: row.eligible === true,
        code: typeof row.code === "string" ? row.code : null,
        registered: Number(row.registered) || 0,
        paid: Number(row.paid) || 0,
        rewards: Number(row.rewards) || 0,
        pending: Number(row.pending) || 0,
      })
    })
  }, [])

  if (!status) return null

  const missing = status.paid % 5 === 0 ? 5 : 5 - (status.paid % 5)
  const link = status.code ? `${window.location.origin}/login?criar=1&indicacao=${status.code}` : ""

  async function copyLink() {
    if (!link) return
    try {
      await navigator.clipboard.writeText(link)
      toast.success("Link de indicação copiado.")
    } catch {
      toast.error("Não foi possível copiar o link.")
    }
  }

  return (
    <section className="max-w-2xl rounded-xl border border-border bg-card p-5">
      <h3 className="text-base font-semibold">Indique e ganhe mensalidade grátis</h3>
      <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
        A cada 5 pessoas que entrarem pelo seu link, criarem a conta e pagarem um plano, a próxima mensalidade fica grátis.
      </p>
      {status.eligible && link ? (
        <div className="mt-4 space-y-3">
          <p className="break-all rounded-lg border border-border bg-background px-3 py-2 text-sm">{link}</p>
          <Button type="button" variant="outline" onClick={() => { void copyLink() }}>Copiar link</Button>
          <p className="text-sm text-foreground">
            {status.paid} {status.paid === 1 ? "indicação paga" : "indicações pagas"}
            {status.registered > status.paid ? ` · ${status.registered - status.paid} ainda sem pagamento` : ""}
            . Faltam {missing} para a próxima mensalidade grátis.
          </p>
          {status.rewards > 0 ? (
            <p className="text-sm text-muted-foreground">
              {status.rewards === 1 ? "1 mensalidade grátis conquistada." : `${status.rewards} mensalidades grátis conquistadas.`}
              {status.pending > 0 ? " A que ainda não entrou na cobrança será aplicada na próxima fatura em aberto." : ""}
            </p>
          ) : null}
        </div>
      ) : (
        <p className="mt-4 text-sm text-muted-foreground">O link aparece depois que o primeiro pagamento do plano é confirmado.</p>
      )}
    </section>
  )
}

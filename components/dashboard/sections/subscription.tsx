"use client"

import { useEffect, useMemo, useRef, useState } from "react"
import { hasBillingDocument } from "@/lib/checkout-intent"
import { toast } from "sonner"
import { ReferralCard } from "@/components/dashboard/sections/referral-card"
import { SubscriptionPlanCard } from "@/components/salon/subscription-plan-card"
import { useSalon } from "@/components/salon/salon-provider"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import { Button } from "@/components/ui/button"
import { SuccessCheck } from "@/components/ui/success-check"
import { formatBRL } from "@/lib/format"
import { type SubscriptionPlan, type SubscriptionPlanId } from "@/lib/subscription-plans"

export function SubscriptionSection() {
  const { search, salon, startSubscriptionCheckout, confirmSubscriptionPayment, cancelSubscription, catalog } = useSalon()
  const [selected, setSelected] = useState<SubscriptionPlanId>(salon.subscription_plan)
  const [pending, setPending] = useState(false)
  const [confirming, setConfirming] = useState(false)
  const [cancelOpen, setCancelOpen] = useState(false)
  const [cancelling, setCancelling] = useState(false)
  const looked = useRef(false)
  const query = search.trim().toLowerCase()
  const source = useMemo<SubscriptionPlan[]>(() => {
    return catalog.map((plan) => ({
      id: plan.id,
      name: plan.name,
      tagline: plan.tagline,
      price: plan.price,
      highlighted: plan.highlighted,
      features: plan.features.map((feature) => feature.label).concat(plan.portal ? ["Portal individual dos profissionais"] : []),
    }))
  }, [catalog])
  const plans = useMemo(() => {
    if (!query) return source
    return source.filter(
      (plan) =>
        plan.name.toLowerCase().includes(query) ||
        plan.tagline.toLowerCase().includes(query) ||
        plan.features.some((feature) => feature.toLowerCase().includes(query)),
    )
  }, [query, source])

  useEffect(() => {
    if (looked.current) return
    const choice = new URLSearchParams(location.search).get("plano")
    if (choice === "business" || choice === "professional" || choice === "starter") setSelected(choice)
    looked.current = true
    if (salon.demo) return
    void confirmSubscriptionPayment()
      .then((changed) => {
        if (changed) toast.success("Pagamento confirmado. O plano já está ativo.")
      })
      .catch(() => undefined)
  }, [confirmSubscriptionPayment, salon.demo])

  async function continueCheckout() {
    const plan = source.find((item) => item.id === selected)
    if (!plan) return void toast.error("Selecione uma oferta disponível.")
    if (salon.demo) return void toast.success("Pagamento simulado. Nenhuma cobrança foi criada.")
    if (!window.confirm("Confirmar assinatura " + plan.name + " por " + formatBRL(plan.price) + " por mês?")) return
    setPending(true)
    try {
      const result = await startSubscriptionCheckout(selected)
      if (result.paid) {
        toast.success(`Plano ${plan?.name ?? ""} ativo. O pagamento caiu.`)
        return
      }
      if (result.already) {
        toast.success(`O plano ${plan?.name ?? ""} já está com a cobrança ligada.`)
        return
      }
      if (result.url) {
        window.location.assign(result.url)
        return
      }
      toast.message("Fatura pendente. Aguarde e tente novamente.")
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Não foi possível abrir o pagamento.")
    } finally {
      setPending(false)
    }
  }

  const planOpen = salon.subscription_active || Boolean(salon.asaas_subscription_id || salon.asaas_pending_subscription_id)
  const planCancelled = Boolean(salon.subscription_cancelled_at) && !planOpen

  async function confirmCancel() {
    setCancelling(true)
    try {
      await cancelSubscription()
      setCancelOpen(false)
      toast.success("Plano cancelado. A cobrança mensal parou.")
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Não foi possível cancelar o plano.")
    } finally {
      setCancelling(false)
    }
  }

  async function confirmPayment() {
    setConfirming(true)
    try {
      const changed = await confirmSubscriptionPayment()
      if (changed) toast.success("Pagamento confirmado. O plano já está ativo.")
      else toast.message("O Asaas ainda não confirmou esse pagamento.")
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Não foi possível confirmar o pagamento.")
    } finally {
      setConfirming(false)
    }
  }

  return (
    <div className="space-y-8">
      <header className="subscription-glass-panel max-w-2xl space-y-2">
        <p className="text-sm font-medium text-primary">Assinatura</p>
        <h2 className="text-2xl font-semibold tracking-tight text-foreground">Planos para o seu estabelecimento</h2>
        <p className="text-sm leading-relaxed text-muted-foreground">
          Escolha um plano mensal. Pague por Pix, boleto ou cartão no Asaas. A mudança entra em vigor após a confirmação do pagamento.
        </p>
      </header>

      {salon.demo ? <p role="status">Demonstração · Pagamentos e mensagens simulados.</p> : <ReferralCard />}

      {plans.length === 0 ? (
        <div className="salon-surface p-8 text-sm text-muted-foreground">
          {search ? "Nenhum plano para esta busca." : "Ofertas indisponíveis. Atualize a página para tentar novamente."}
        </div>
      ) : (
        <div className="grid items-stretch gap-5 xl:grid-cols-3">
          {plans.map((plan) => (
            <SubscriptionPlanCard
              key={plan.id}
              plan={plan}
              selected={selected === plan.id}
              onSelect={id => {
                setSelected(id)
                document.getElementById("resumo-plano")?.scrollIntoView({ block: "center" })
              }}
            />
          ))}
        </div>
      )}

      <div id="resumo-plano" className="mx-auto max-w-md w-full space-y-3">
        {source.filter(p=>p.id===selected).map(p=><p key={p.id} className="text-center font-medium">{p.name} · {formatBRL(p.price)} por mês</p>)}
        <div className="salon-surface px-5 py-3 text-center text-sm text-muted-foreground">
          {salon.subscription_active ? <div className="mb-2 flex justify-center"><SuccessCheck label="Assinatura ativa" /></div> : null}
          Plano ativo:{" "}
          <span className="font-semibold text-foreground">
            {source.find((p) => p.id === (salon.effective_plan ?? salon.subscription_plan))?.name || "Contrato anterior"}
          </span>
        </div>
        {!salon.demo && !planOpen && !hasBillingDocument(salon.document) && (
          <p className="text-center text-sm text-muted-foreground">
            Para emitir a primeira fatura, <a className="font-medium text-primary underline" href="/app?secao=settings#doc-value">cadastre seu CPF ou CNPJ</a>.
          </p>
        )}
        <Button type="button" size="lg" className="w-full" onClick={continueCheckout} disabled={pending || confirming || cancelling}>
          {pending ? "Abrindo fatura..." : salon.demo ? "Simular pagamento" : "Confirmar e ir ao pagamento"}
        </Button>
        {!salon.demo && <Button type="button" size="lg" variant="outline" className="w-full" onClick={confirmPayment} disabled={pending || confirming || cancelling}>
          {confirming ? "Conferindo..." : "Confirmar pagamento"}
        </Button>}
        {salon.demo ? null : planCancelled ? (
          <p className="text-center text-sm text-muted-foreground">
            Plano cancelado. A cobrança mensal parou e os dados do salão continuam salvos. Escolha um plano acima para assinar de novo.
          </p>
        ) : planOpen ? (
          <Button type="button" size="lg" variant="outline" className="w-full text-destructive" onClick={() => setCancelOpen(true)} disabled={pending || confirming || cancelling}>
            Cancelar plano
          </Button>
        ) : null}
      </div>
      <AlertDialog open={cancelOpen} onOpenChange={(next) => { if (!cancelling) setCancelOpen(next) }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Cancelar o plano?</AlertDialogTitle>
            <AlertDialogDescription>
              A cobrança mensal para agora. O acesso do plano encerra e os dados do salão continuam salvos. Você pode assinar de novo quando quiser.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={cancelling}>Voltar</AlertDialogCancel>
            <AlertDialogAction
              disabled={cancelling}
              className="bg-destructive text-white hover:bg-destructive/90"
              onClick={(event) => {
                event.preventDefault()
                void confirmCancel()
              }}
            >
              {cancelling ? "Cancelando..." : "Cancelar plano"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}

"use client"

import { Check, Sparkles } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { formatBRL } from "@/lib/format"
import type { SubscriptionPlan } from "@/lib/subscription-plans"
import { cn } from "@/lib/utils"

export function SubscriptionPlanCard({
  plan,
  selected,
  onSelect,
}: {
  plan: SubscriptionPlan
  selected: boolean
  onSelect: (id: SubscriptionPlan["id"]) => void
}) {
  return (
    <article
      className={cn(
        "subscription-glass-card flex flex-col xl:row-span-4 xl:grid xl:grid-rows-subgrid",
        plan.highlighted && "subscription-glass-card--popular",
        (plan.highlighted || selected) && "subscription-glass-card--active",
      )}
    >
      <div className="flex flex-1 flex-col gap-5 p-6 xl:row-span-4 xl:grid xl:grid-rows-subgrid">
        <header className="subscription-glass-inner space-y-2">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <h2 className="text-xl font-semibold leading-tight text-foreground">{plan.name}</h2>
            {plan.highlighted ? (
              <Badge className="subscription-glass-badge gap-1 rounded-full px-3 py-1">
                <Sparkles className="h-3 w-3 text-warning" />
                Recomendado
              </Badge>
            ) : null}
          </div>
          <p className="text-sm leading-relaxed text-muted-foreground">{plan.tagline}</p>
        </header>

        <div className="flex items-end gap-1 border-b border-foreground/10 pb-4">
          <span className="text-3xl font-bold tracking-tight text-foreground">{formatBRL(plan.price)}</span>
          <span className="pb-1 text-sm font-medium text-muted-foreground">/mês</span>
        </div>

        <ul className="subscription-glass-inner flex-1 space-y-2.5">
          {plan.features.map((feature) => (
            <li key={feature} className="flex items-start gap-3 text-sm text-foreground/90">
              <Check className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden />
              <span className="font-medium leading-snug">{feature}</span>
            </li>
          ))}
        </ul>

        <div className="flex gap-2.5 pt-1">
          <Button
            type="button"
            className={cn(
              "subscription-glass-cta h-auto flex-1 py-2.5 font-medium transition-all duration-300 hover:scale-[1.02]",
              (plan.highlighted || selected) && "subscription-glass-cta--primary",
            )}
            variant={plan.highlighted || selected ? "default" : "ghost"}
            aria-pressed={selected}
            onClick={() => onSelect(plan.id)}
          >
            {selected ? "Plano selecionado" : "Escolher plano"}
          </Button>
        </div>
      </div>
    </article>
  )
}
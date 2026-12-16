import { Lock } from "lucide-react"

export function PlanLocked({ title, detail }: { title: string; detail: string }) {
  return (
    <div className="bg-card border border-border rounded-xl p-8 max-w-xl space-y-3">
      <div className="flex items-center gap-2 text-foreground">
        <Lock className="size-5 shrink-0" />
        <h2 className="text-lg font-semibold">{title}</h2>
      </div>
      <p className="text-sm leading-relaxed text-muted-foreground">{detail}</p>
      <p className="text-sm text-foreground">Para abrir, vá em Assinatura e escolha o plano que inclui este recurso.</p>
    </div>
  )
}

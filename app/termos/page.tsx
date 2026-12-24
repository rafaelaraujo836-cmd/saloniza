import type { Metadata } from "next"
import Link from "next/link"
import { BrandLogo } from "@/components/brand-logo"
import { LegalIdentityBlock } from "@/components/legal/legal-identity-block"

export const metadata: Metadata = {
  title: "Termos de uso · Saloniza",
  description: "Condições de uso da conta Saloniza, da assinatura e do link de agendamento.",
}

const version = "2026-12-12"

export default function TermsPage() {
  return (
    <div className="min-h-screen bg-background text-foreground">
      <header className="border-b border-border">
        <div className="mx-auto flex h-16 max-w-3xl items-center justify-between px-4 sm:px-6">
          <Link href="/" aria-label="Saloniza">
            <BrandLogo className="h-8" />
          </Link>
          <Link href="/login" className="text-sm text-muted-foreground hover:text-foreground">Entrar</Link>
        </div>
      </header>
      <main className="mx-auto max-w-3xl px-4 py-12 sm:px-6 sm:py-16">
        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-primary">Versão {version}</p>
        <h1 className="mt-3 text-3xl font-semibold sm:text-4xl">Termos de uso</h1>
        <div className="mt-8 space-y-6 text-sm leading-relaxed text-muted-foreground">
          <p>Ao criar uma conta, você usa o Saloniza para a agenda, a equipe, os clientes e o financeiro do seu estabelecimento. Experimente a Saloniza gratuitamente por 7 dias a partir do cadastro do seu primeiro estabelecimento. Apagar o estabelecimento e criar outro não recomeça esse prazo. Não há cobrança nesse período. A mensalidade só começa se você escolher um plano em Assinatura.</p>
          <p>Os planos publicados são Starter, Profissional e Business, com os limites e os preços mostrados na página inicial. O pagamento da mensalidade é feito pela Asaas. O cancelamento é feito em Assinatura e vale para as próximas cobranças, sem apagar a conta na hora. O período já pago continua disponível até o fim.</p>
          <p>O link público de agendamento mostra o que o estabelecimento deixou visível: serviços, horários e, se marcar, produtos e fotos. Os dados das clientes atendidas pelo salão continuam sob a responsabilidade do salão. A política de privacidade descreve o tratamento desses dados.</p>
          <p>O aviso automático por WhatsApp existe no plano Business e usa a conta do próprio estabelecimento. A confirmação e o lembrete de 1 hora seguem o modelo já configurado. O lembrete de 24 horas e o aviso na hora usam o texto salvo em Configurações. A cliente pode ser marcada para não receber esses avisos.</p>
          <p>Quem já pagou uma mensalidade pode indicar outras contas. A cada 5 indicações que se cadastram e pagam, a próxima mensalidade de quem indicou fica grátis. Não é uma assinatura permanente sem cobrança.</p>
          <p>O acesso da equipe mostra a agenda da própria profissional. A comissão aparece para os papéis que não são aprendiz. Só o dono da conta remove alguém da equipe.</p>
          <LegalIdentityBlock />
          <Link href="/privacidade" className="inline-block text-primary">Ler a política de privacidade</Link>
        </div>
      </main>
    </div>
  )
}

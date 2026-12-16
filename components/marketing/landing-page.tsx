"use client"

import { useEffect, useState } from "react"
import Link from "next/link"
import {
  CalendarDays,
  ChevronDown,
  Images,
  Link2,
  Menu,
  MessageCircle,
  Package,
  Percent,
  Scissors,
  Sheet,
  Users,
  Wallet,
  X,
} from "lucide-react"
import { BrandLogo } from "@/components/brand-logo"
import { PrivacyLink } from "@/components/legal/privacy-link"
import { PlatformDemo } from "@/components/marketing/platform-demo"
import { TimeValueCalculator } from "@/components/marketing/time-value-calculator"
import { PwaInstalledEntry } from "@/components/pwa/pwa-entry"
import { ThemeToggle } from "@/components/theme-toggle"
import { Button } from "@/components/ui/button"
import { formatBRL } from "@/lib/format"
import { applyTheme, clearAccountTheme } from "@/lib/theme"
import { SUBSCRIPTION_PLANS } from "@/lib/subscription-plans"
import { cn } from "@/lib/utils"

const nav = [
  { href: "#beneficios", label: "Benefícios" },
  { href: "#tempo", label: "Tempo" },
  { href: "#recursos", label: "Recursos" },
  { href: "#planos", label: "Planos" },
]

const benefits = [
  { title: "Mais tempo para você", text: "Simplifique as tarefas administrativas e dedique mais tempo aos seus clientes e ao crescimento do seu negócio." },
  { title: "Controle financeiro", text: "Faturar bem não significa lucrar bem. Saiba quanto entra, quanto sai e quanto realmente sobra no seu negócio." },
  { title: "Agendamentos sem interrupções", text: "Permita que seus clientes consultem os horários disponíveis e agendem online pelo link exclusivo do seu estabelecimento, sem depender de conversas para marcar cada atendimento." },
  { title: "Tudo em um só lugar", text: "Centralize clientes, profissionais, serviços, comissões e pagamentos em uma única plataforma, sem depender de informações espalhadas em cadernos, planilhas e mensagens." },
]

const primaryFeatures = [
  { icon: CalendarDays, title: "Agenda digital", text: "Veja o dia de cada profissional, com cliente, serviço e horário, sem procurar em conversas." },
  { icon: Link2, title: "Link exclusivo de agendamento online", text: "A cliente escolhe serviço, profissional e um horário livre. O horário entra na agenda." },
  { icon: Wallet, title: "Gestão financeira", text: "Acompanhe o que entrou, o que saiu e o que sobrou. O financeiro está em todos os planos." },
  { icon: Users, title: "Gestão de clientes e profissionais", text: "Cadastre a equipe e as clientes e acompanhe o histórico de quem foi atendido." },
]

const secondaryFeatures = [
  { icon: Percent, title: "Controle de comissões", text: "O valor de cada profissional entra no financeiro, junto com o restante do mês." },
  { icon: Scissors, title: "Serviços e preços", text: "O catálogo, com valor e duração, vale para a agenda e para o link." },
  { icon: Package, title: "Produtos e estoque", plan: "Profissional e Business", text: "Registre a entrada, a venda no balcão e o que saiu do estoque." },
  { icon: Images, title: "Galeria antes e depois", plan: "Profissional e Business", text: "Guarde as fotos do resultado, ligadas à cliente e ao serviço." },
  { icon: MessageCircle, title: "Confirmações e lembretes pelo WhatsApp", plan: "Plano Business", text: "Envie confirmações e lembretes de agendamentos pelo WhatsApp Business do seu estabelecimento, mediante configuração da integração." },
  { icon: Sheet, title: "Relatórios", plan: "Plano Business", text: "Exporte planilhas do financeiro, da agenda, das comissões, das clientes e das vendas." },
]

const steps = [
  { n: "1", title: "Crie sua conta", text: "Cadastre-se na Saloniza." },
  { n: "2", title: "Configure seu estabelecimento", text: "Adicione seus serviços, profissionais e horários de funcionamento." },
  { n: "3", title: "Comece a organizar seu negócio", text: "Utilize sua agenda, compartilhe seu link de agendamento e acompanhe sua gestão pelo painel." },
]

const planAudience: Record<string, string> = {
  starter: "Para quem está começando a organizar a gestão.",
  professional: "Para quem cresceu e precisa de mais recursos.",
  business: "Para quem quer confirmações no WhatsApp e relatórios.",
}

const faqs = [
  { q: "Preciso entender de tecnologia para utilizar a Saloniza?", a: "Não. A conta é criada com e-mail e senha, ou com Google. O painel está em português, e a cliente agenda pelo link do estabelecimento." },
  { q: "A Saloniza serve para salões, barbearias e profissionais da estética?", a: "Sim. Ela organiza agenda, equipe, clientes, serviços e financeiro de estabelecimentos que atendem com horário marcado." },
  { q: "Meus clientes conseguem agendar pela internet?", a: "Sim. Cada estabelecimento tem um link exclusivo. A cliente escolhe o serviço, a profissional e um horário livre, e o horário entra na agenda." },
  { q: "Como funciona a integração com o WhatsApp?", a: "Não é chatbot nem atendimento automático. No plano Business, o estabelecimento configura a própria API do WhatsApp Business, seguindo o guia dentro da Saloniza. Com o modelo aprovado, a confirmação sai quando alguém agenda. Se o modelo de lembrete estiver configurado, o lembrete sai 1 hora antes do horário." },
  { q: "Qual a diferença entre os planos?", a: "O Starter inclui o financeiro, até 5 profissionais e até 250 clientes. O Profissional tira esses limites e inclui galeria e produtos. O Business acrescenta confirmações e lembretes pelo WhatsApp Business, exportação de relatórios, mais de um usuário na conta e suporte prioritário." },
  { q: "Como funciona a contratação e o cancelamento?", a: "A conta nova tem 7 dias grátis, contados a partir da criação do estabelecimento. Não há cobrança nesse período. Depois, a cobrança é mensal, pela Asaas, com Pix, boleto ou cartão, e só começa se você escolher um plano. O plano vale depois que o pagamento é confirmado. Em Assinatura, o cancelamento interrompe a cobrança e os dados do estabelecimento continuam salvos." },
]

const typeLine = "Quero uma vitrine com agendamento online, destaques e gestão de equipe para o meu negócio de serviços."

export function LandingPage() {
  const [open, setOpen] = useState(false)
  const [typed, setTyped] = useState("")

  useEffect(() => {
    clearAccountTheme()
    applyTheme("light")
  }, [])

  useEffect(() => {
    if (typed.length >= typeLine.length) return
    const timer = window.setTimeout(() => setTyped(typeLine.slice(0, typed.length + 1)), 28)
    return () => window.clearTimeout(timer)
  }, [typed])

  function close() {
    setOpen(false)
  }

  return (
    <div className="min-h-screen bg-background text-foreground">
      <PwaInstalledEntry />
      <header className="sticky top-0 z-30 border-b border-border/80 bg-background/90 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
          <Link href="/" aria-label="Saloniza">
            <BrandLogo className="h-8" />
          </Link>
          <nav className="hidden items-center gap-5 text-sm text-muted-foreground lg:flex">
            {nav.map((item) => (
              <a key={item.href} href={item.href} className="hover:text-foreground">{item.label}</a>
            ))}
          </nav>
          <div className="flex items-center gap-2">
            <ThemeToggle />
            <Button variant="ghost" className="hidden sm:inline-flex" asChild>
              <Link href="/login">Entrar</Link>
            </Button>
            <Button className="hidden sm:inline-flex" asChild>
              <Link href="/login?criar=1">Começar agora</Link>
            </Button>
            <button
              type="button"
              className="flex h-9 w-9 items-center justify-center rounded-lg border border-border lg:hidden"
              aria-label={open ? "Fechar menu" : "Abrir menu"}
              onClick={() => setOpen((value) => !value)}
            >
              {open ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
            </button>
          </div>
        </div>
        {open ? (
          <div className="space-y-3 border-t border-border px-4 py-4 lg:hidden">
            {nav.map((item) => (
              <a key={item.href} href={item.href} onClick={close} className="block text-sm">{item.label}</a>
            ))}
            <PrivacyLink className="block" />
            <div className="flex gap-2 pt-1">
              <Button variant="outline" className="flex-1" asChild>
                <Link href="/login" onClick={close}>Entrar</Link>
              </Button>
              <Button className="flex-1" asChild>
                <Link href="/login?criar=1" onClick={close}>Começar agora</Link>
              </Button>
            </div>
          </div>
        ) : null}
      </header>

      <main>
        <section className="relative overflow-hidden">
          <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_top,color-mix(in_srgb,var(--primary)_28%,transparent),transparent_58%)]" />
          <div className="relative mx-auto grid max-w-6xl items-center gap-10 px-4 py-14 sm:px-6 sm:py-20 lg:grid-cols-2 lg:gap-14">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.18em] text-primary">Salões, barbearias e estética</p>
              <h1 className="mt-4 text-4xl font-semibold leading-tight sm:text-5xl">
                Menos tempo administrando. Mais tempo fazendo seu negócio crescer.
              </h1>
              <p className="mt-5 max-w-xl text-base leading-relaxed text-muted-foreground sm:text-lg">
                Organize seus agendamentos, acompanhe suas finanças, gerencie sua equipe e seus clientes em um só lugar. Com a Saloniza, seus clientes também podem agendar online pelo link exclusivo do seu estabelecimento.
              </p>
              <div className="mt-8 flex flex-col gap-3 sm:flex-row">
                <Button size="lg" asChild>
                  <Link href="/login?criar=1">Começar agora</Link>
                </Button>
                <Button size="lg" variant="outline" asChild>
                  <a href="#planos">Conhecer os planos</a>
                </Button>
              </div>
              <p className="mt-4 text-sm text-muted-foreground">7 dias grátis ao criar a conta. Os dias contam a partir da criação do estabelecimento. Depois, planos a partir de {formatBRL(69.9)}/mês.</p>
              <p className="mt-3 min-h-12 max-w-xl text-sm text-foreground" aria-label={typeLine}>{typed}</p>
            </div>
            <PlatformDemo variant="hero" />
          </div>
        </section>

        <section id="beneficios" className="border-y border-border">
          <div className="mx-auto max-w-6xl px-4 py-14 sm:px-6 sm:py-16">
            <h2 className="max-w-2xl text-3xl font-semibold leading-tight">Você abriu seu negócio para atender clientes, não para passar o dia administrando.</h2>
            <div className="mt-10 grid gap-x-12 gap-y-8 sm:grid-cols-2">
              {benefits.map((item) => (
                <article key={item.title} className="border-t border-border pt-5">
                  <h3 className="text-lg font-semibold">{item.title}</h3>
                  <p className="mt-2 leading-relaxed text-muted-foreground">{item.text}</p>
                </article>
              ))}
            </div>
          </div>
        </section>

        <section id="tempo" className="mx-auto max-w-6xl px-4 py-14 sm:px-6 sm:py-16">
          <div className="max-w-2xl">
            <h2 className="text-3xl font-semibold">Seu tempo também vale dinheiro.</h2>
            <p className="mt-3 text-lg text-muted-foreground">Descubra quanto vale o tempo que você dedica à administração do seu negócio.</p>
          </div>
          <TimeValueCalculator />
          <div className="mt-8 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
            <p className="max-w-xl text-lg font-medium">Quanto custa o seu tempo? E quanto custa organizar sua gestão?</p>
            <Button asChild>
              <a href="#planos">Conhecer os planos</a>
            </Button>
          </div>
          <p className="mt-4 max-w-2xl text-sm text-muted-foreground">
            A simulação mostra o valor potencial dessas horas se fossem recuperadas e usadas em atendimentos remunerados. Não há garantia de economia nem de faturamento.
          </p>
        </section>

        <section id="recursos" className="border-y border-border bg-card/40">
          <div className="mx-auto max-w-6xl px-4 py-14 sm:px-6 sm:py-16">
            <h2 className="max-w-2xl text-3xl font-semibold leading-tight">Tudo o que você precisa para gerenciar seu negócio em um só lugar.</h2>
            <div className="mt-10 grid gap-8 sm:grid-cols-2">
              {primaryFeatures.map((feature) => {
                const Icon = feature.icon
                return (
                  <article key={feature.title} className="flex gap-4">
                    <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-primary/10 text-primary">
                      <Icon className="h-5 w-5" />
                    </div>
                    <div>
                      <h3 className="text-lg font-semibold">{feature.title}</h3>
                      <p className="mt-1 leading-relaxed text-muted-foreground">{feature.text}</p>
                    </div>
                  </article>
                )
              })}
            </div>
            <ul className="mt-10 divide-y divide-border border-y border-border">
              {secondaryFeatures.map((feature) => {
                const Icon = feature.icon
                return (
                  <li key={feature.title} className="flex gap-4 py-4">
                    <Icon className="mt-0.5 h-5 w-5 shrink-0 text-primary" />
                    <div>
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                        <h3 className="font-semibold">{feature.title}</h3>
                        {feature.plan ? <span className="text-xs font-medium uppercase tracking-wide text-warning">{feature.plan}</span> : null}
                      </div>
                      <p className="mt-1 text-sm leading-relaxed text-muted-foreground">{feature.text}</p>
                      {feature.title.startsWith("Confirmações") ? (
                        <p className="mt-1 text-xs text-muted-foreground">A confirmação sai quando o horário é marcado. O lembrete sai 1 hora antes, se o modelo de lembrete estiver configurado. O guia fica dentro da Saloniza.</p>
                      ) : null}
                    </div>
                  </li>
                )
              })}
            </ul>
            <div className="mt-12">
              <PlatformDemo />
            </div>
          </div>
        </section>

        <section id="como-funciona" className="mx-auto max-w-6xl px-4 py-14 sm:px-6 sm:py-16">
          <h2 className="text-3xl font-semibold">Como funciona</h2>
          <ol className="mt-8 grid gap-8 md:grid-cols-3">
            {steps.map((step) => (
              <li key={step.n} className="border-t border-border pt-5">
                <p className="text-sm font-semibold text-primary">{step.n}</p>
                <h3 className="mt-2 text-lg font-semibold">{step.title}</h3>
                <p className="mt-2 leading-relaxed text-muted-foreground">{step.text}</p>
              </li>
            ))}
          </ol>
        </section>

        <section id="planos" className="border-y border-border bg-card/40">
          <div className="mx-auto max-w-6xl px-4 py-14 sm:px-6 sm:py-16">
            <div className="max-w-2xl">
              <h2 className="text-3xl font-semibold">Uma gestão profissional por menos do que você imagina.</h2>
              <p className="mt-3 text-muted-foreground">
                Escolha o plano ideal para o momento do seu negócio e tenha mais organização, controle e praticidade. A conta nova tem 7 dias grátis, contados da criação. A cobrança mensal só começa se você escolher um plano.
              </p>
            </div>
            <div className="mt-8 grid gap-4 lg:grid-cols-3">
              {SUBSCRIPTION_PLANS.map((plan) => (
                <article
                  key={plan.id}
                  className={cn(
                    "flex flex-col rounded-2xl border bg-background p-6",
                    plan.highlighted ? "border-primary" : "border-border",
                  )}
                >
                  {plan.highlighted ? <p className="text-xs font-semibold uppercase tracking-wide text-primary">Recomendado</p> : null}
                  <h3 className="mt-1 text-xl font-semibold">{plan.name}</h3>
                  <p className="mt-2 text-sm text-muted-foreground">{planAudience[plan.id]}</p>
                  <p className="mt-4 text-3xl font-semibold">
                    {formatBRL(plan.price)}
                    <span className="ml-1 text-sm font-normal text-muted-foreground">/mês</span>
                  </p>
                  <p className="mt-1 text-sm text-muted-foreground">cerca de {formatBRL(plan.price / 30)} por dia</p>
                  <ul className="mt-5 flex-1 space-y-2 text-sm">
                    {plan.features.map((item) => (
                      <li key={item} className="flex gap-2">
                        <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-primary" />
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                  {plan.id === "business" ? (
                    <p className="mt-4 text-xs leading-relaxed text-muted-foreground">
                      A integração envia a confirmação do agendamento e o lembrete 1 hora antes, pelo WhatsApp Business do estabelecimento. Não é chatbot.
                    </p>
                  ) : null}
                  <Button className="mt-6 w-full" variant={plan.highlighted ? "default" : "outline"} asChild>
                    <Link href="/login?criar=1">Começar no {plan.name}</Link>
                  </Button>
                </article>
              ))}
            </div>
            <div className="mt-8 overflow-x-auto">
              <table className="w-full min-w-[640px] text-left text-sm">
                <thead>
                  <tr className="border-b border-border">
                    <th className="py-2 pr-3 font-medium">Incluso</th>
                    {SUBSCRIPTION_PLANS.map((plan) => <th key={plan.id} className="px-3 py-2 font-medium">{plan.name}</th>)}
                  </tr>
                </thead>
                <tbody>
                  {["Painel financeiro", "Agenda e link público", "Até 5 funcionários e 250 clientes", "Equipe e clientes sem limite", "Produtos e galeria", "WhatsApp e relatórios"].map((row, index) => (
                    <tr key={row} className="border-b border-border">
                      <td className="py-2 pr-3">{row}</td>
                      {SUBSCRIPTION_PLANS.map((plan) => {
                        const marks = [
                          [true, true, true],
                          [true, true, true],
                          [true, false, false],
                          [false, true, true],
                          [false, true, true],
                          [false, false, true],
                        ]
                        return <td key={plan.id} className="px-3 py-2">{marks[index][plan.id === "starter" ? 0 : plan.id === "professional" ? 1 : 2] ? "Sim" : "—"}</td>
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </section>

        <section id="duvidas" className="mx-auto max-w-3xl px-4 py-14 sm:px-6 sm:py-16">
          <h2 className="text-3xl font-semibold">Dúvidas</h2>
          <div className="mt-6 border-b border-border">
            {faqs.map((item) => (
              <details key={item.q} className="group border-t border-border">
                <summary className="flex cursor-pointer list-none items-start justify-between gap-4 py-4 text-base font-medium text-foreground [&::-webkit-details-marker]:hidden">
                  {item.q}
                  <ChevronDown className="mt-1 size-4 shrink-0 text-muted-foreground transition-transform duration-200 group-open:rotate-180" />
                </summary>
                <p className="pb-4 leading-relaxed text-muted-foreground">{item.a}</p>
              </details>
            ))}
          </div>
          <div className="mt-10 rounded-3xl border border-border bg-card px-6 py-8 text-center sm:px-10">
            <h2 className="text-2xl font-semibold sm:text-3xl">Seu negócio merece uma gestão mais organizada.</h2>
            <p className="mx-auto mt-3 max-w-xl text-muted-foreground">
              Tenha mais controle, praticidade e tempo para cuidar dos seus clientes. Simplifique a administração do seu estabelecimento com a Saloniza.
            </p>
            <div className="mt-6 flex flex-col justify-center gap-3 sm:flex-row">
              <Button size="lg" asChild>
                <Link href="/login?criar=1">Quero começar com a Saloniza</Link>
              </Button>
              <Button size="lg" variant="outline" asChild>
                <Link href="/login">Entrar</Link>
              </Button>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-border">
        <div className="mx-auto flex max-w-6xl flex-col gap-4 px-4 py-8 sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <BrandLogo className="h-7" />
          <p className="text-sm text-muted-foreground">Saloniza · gestão para salões, barbearias e estética</p>
          <div className="flex gap-4 text-sm">
            <Link href="/login" className="text-muted-foreground hover:text-foreground">Entrar</Link>
            <Link href="/login?criar=1" className="text-muted-foreground hover:text-foreground">Começar agora</Link>
            <Link href="/termos" className="text-muted-foreground hover:text-foreground">Termos de uso</Link>
            <PrivacyLink />
          </div>
        </div>
      </footer>
    </div>
  )
}

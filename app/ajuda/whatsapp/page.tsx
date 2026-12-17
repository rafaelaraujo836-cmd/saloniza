import type { ReactNode } from "react"
import type { Metadata } from "next"
import Link from "next/link"
import { PrivacyLink } from "@/components/legal/privacy-link"

export const metadata: Metadata = {
  title: "Como ligar o WhatsApp Business",
  description: "Passo a passo para enviar a confirmação de agendamento pela API do WhatsApp Business.",
}

function outside(href: string, label: string) {
  return (
    <a href={href} target="_blank" rel="noreferrer" className="text-primary underline underline-offset-2">
      {label}
    </a>
  )
}

const steps: { title: string; detail: ReactNode }[] = [
  {
    title: "Abra o Meta for Developers",
    detail: (
      <>
        Entre em {outside("https://developers.facebook.com", "developers.facebook.com")} com a conta que administra o negócio. Em Meus apps, clique em Criar app. Informe o nome e o e-mail. No caso de uso, escolha Conectar com clientes pelo WhatsApp e avance. Selecione o portfólio empresarial, ou crie um, e conclua a criação do app.
      </>
    ),
  },
  {
    title: "Abra a configuração da API",
    detail: "No app, clique em Começar a usar a API. A tela Configuração da API é onde ficam o número e o ID que o salão precisa.",
  },
  {
    title: "Coloque o número do WhatsApp Business",
    detail: "Conecte a conta de mensagens e adicione o número que vai enviar os avisos. Siga a confirmação que o Meta pedir na tela. Copie a Identificação do número de telefone. Esse é o ID do número. Não use o ID da conta de mensagens.",
  },
  {
    title: "Crie um token que não expira",
    detail: (
      <>
        O token que aparece na Configuração da API expira rápido. Abra {outside("https://business.facebook.com/settings", "business.facebook.com/settings")} e clique em Usuários do sistema. Crie um usuário do sistema com a função de administrador. Em Atribuir ativos, dê a ele controle total deste app e da conta do WhatsApp. Gere o token, marque as permissões business_management, whatsapp_business_messaging e whatsapp_business_management, e escolha a opção que não expira. Copie o token nessa hora, porque o Meta não mostra ele de novo.
      </>
    ),
  },
  {
    title: "Crie o modelo da mensagem",
    detail: "No Gerenciador do WhatsApp, abra Modelos de mensagem e clique em Criar modelo. A categoria é Utilidade. O idioma é Português (Brasil). O nome só pode ter letras minúsculas, números e sublinhado, por exemplo agendamento_confirmado. No corpo, cole o texto do botão Copiar modelo para o Meta, que está nas configurações do salão. Deixe {{1}} e os seguintes como estão. Quando o Meta pedir um exemplo para cada um, preencha um valor de amostra, como um nome ou uma data. Esse exemplo serve só para a análise. Envie e espere o status Aprovado.",
  },
  {
    title: "Salve no salão",
    detail: "Volte em Configurações do salão, na parte WhatsApp Business automático. Ligue o envio. Cole o ID do número, o token permanente e o nome do modelo, exatamente como está no Meta. A mensagem escrita no salão é a que a cliente recebe. Salve.",
  },
]

export default function WhatsAppHelpPage() {
  return (
    <main className="min-h-screen bg-background px-4 py-8 text-foreground sm:px-6">
      <article className="mx-auto max-w-2xl space-y-6">
        <div>
          <p className="text-sm text-primary">WhatsApp Business</p>
          <h1 className="mt-1 text-2xl font-semibold">Como enviar a confirmação sozinho</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            Quando uma cliente agenda pelo link ou pela agenda, a plataforma pede para o WhatsApp Business enviar a mensagem. O aplicativo comum do WhatsApp não faz esse envio. É preciso a API oficial, com um modelo aprovado.
          </p>
        </div>
        <ol className="space-y-4">
          {steps.map((step, index) => (
            <li key={step.title} className="rounded-xl border border-border bg-card p-5">
              <p className="text-sm font-semibold">{index + 1}. {step.title}</p>
              <p className="mt-2 text-sm text-muted-foreground">{step.detail}</p>
            </li>
          ))}
        </ol>
        <section className="space-y-3 rounded-xl border border-border bg-card p-5">
          <h2 className="text-base font-semibold">O que cada campo vira no modelo</h2>
          <p className="text-sm text-muted-foreground">
            No salão você escreve {"{nome}"}. No Meta, o botão de copiar troca isso por {"{{1}}"}, {"{{2}}"} e assim por diante, na ordem em que os campos aparecem na mensagem. O modelo aprovado precisa ser esse texto. Se mudar a frase no salão, copie de novo e atualize o modelo.
          </p>
          <ul className="space-y-1 text-sm text-muted-foreground">
            <li>{"{nome}"} é o nome da cliente.</li>
            <li>{"{salao}"} é o nome do salão.</li>
            <li>{"{servico}"} é o serviço marcado.</li>
            <li>{"{data}"} e {"{horario}"} são o dia e a hora.</li>
            <li>{"{valor}"} é o preço do serviço.</li>
            <li>{"{profissional}"} é quem vai atender.</li>
            <li>{"{telefone}"} é o WhatsApp da cliente.</li>
          </ul>
        </section>
        <section className="space-y-2 rounded-xl border border-border bg-card p-5">
          <h2 className="text-base font-semibold">Quando a mensagem sai</h2>
          <p className="text-sm text-muted-foreground">
            Ela sai no momento do agendamento, se o envio estiver ligado e o modelo estiver aprovado. Sem o modelo, o WhatsApp não entrega um aviso para quem não falou com o número nas últimas 24 horas. Por isso o nome do modelo é obrigatório.
          </p>
        </section>
        <div className="flex flex-col gap-3">
          <Link href="/app?secao=settings" className="inline-flex text-sm text-primary">Voltar para as configurações</Link>
          <PrivacyLink />
        </div>
      </article>
    </main>
  )
}

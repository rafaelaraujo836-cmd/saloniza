import type { Metadata } from "next"
import Link from "next/link"
import { BrandLogo } from "@/components/brand-logo"

export const metadata: Metadata = {
  title: "Política de privacidade · Saloniza",
  description: "Como o Saloniza trata os dados da conta do salão e os dados das clientes cadastradas pelo salão.",
}

const updated = "23 de dezembro de 2026"

export default function PrivacyPage() {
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
        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-primary">Privacidade</p>
        <h1 className="mt-3 text-3xl font-semibold sm:text-4xl">Política de privacidade</h1>
        <p className="mt-4 text-sm leading-relaxed text-muted-foreground">
          Atualizada em {updated}. Esta página explica, em português claro, quais dados o Saloniza trata, por quê, com quem eles são compartilhados e o que você pode pedir. Ela segue a Lei nº 13.709/2018, a Lei Geral de Proteção de Dados (LGPD).
        </p>

        <div className="mt-10 space-y-10 text-sm leading-relaxed">
          <section className="space-y-3">
            <h2 className="text-xl font-semibold">1. Dois papéis, e isso muda quem responde</h2>
            <p>
              O Saloniza é um sistema de gestão para salões de beleza: agenda, link de agendamento, equipe, clientes, financeiro, produtos, galeria e, nos planos que incluem, aviso por WhatsApp e relatórios.
            </p>
            <p>
              <strong className="font-semibold">Dos dados da conta do salão, o Saloniza é o controlador.</strong> Isso vale para quem cria a conta, entra no painel e paga a assinatura. Quem opera a plataforma decide esse tratamento para manter o serviço, cobrar o plano e proteger o acesso.
            </p>
            <p>
              <strong className="font-semibold">Dos dados das clientes atendidas pelo salão, o salão é o controlador e o Saloniza é o operador.</strong> Quem decide cadastrar o nome, o WhatsApp, o CPF ou uma foto é o salão. O Saloniza guarda e mostra esses dados só para o próprio salão funcionar, seguindo o que o salão registra no sistema. Não usamos a lista de clientes de um salão para anunciar outro, nem vendemos esses dados.
            </p>
            <p>
              Se você marcou um horário pelo link de um salão e quer ver, corrigir ou apagar os seus dados, fale primeiro com esse salão. Se o salão não resolver, ele pode encaminhar o pedido para o Saloniza.
            </p>
          </section>

          <section className="space-y-3">
            <h2 className="text-xl font-semibold">2. Dados da conta do salão</h2>
            <ul className="list-disc space-y-2 pl-5 text-muted-foreground">
              <li>E-mail e senha. A senha fica protegida pelo serviço de login. O Saloniza não guarda a senha em texto aberto.</li>
              <li>Se você escolher entrar com o Google, recebemos o nome, o e-mail e o identificador dessa conta. Não lemos agenda, contatos, arquivos nem outras informações do Google.</li>
              <li>Nome do salão, CPF ou CNPJ, WhatsApp, logo, foto de capa, dias e horários de funcionamento, e o endereço do link de agendamento.</li>
              <li>Plano contratado, situação da assinatura e os identificadores da cobrança. O pagamento da mensalidade é feito pela Asaas. O número completo do cartão não fica no Saloniza.</li>
              <li>No plano Business, se o salão ligar o aviso automático, guardamos o identificador do número, o token e o nome do modelo do WhatsApp Business que o próprio salão cola nas configurações. Esse token serve só para enviar a confirmação em nome daquele salão.</li>
            </ul>
          </section>

          <section className="space-y-3">
            <h2 className="text-xl font-semibold">3. Dados que o salão registra</h2>
            <p className="text-muted-foreground">Esses dados são inseridos pelo salão ou pela pessoa que agenda no link dele:</p>
            <ul className="list-disc space-y-2 pl-5 text-muted-foreground">
              <li>Profissionais: nome, CPF, telefone, foto, salário, tipo de pagamento e comissão.</li>
              <li>Clientes: nome, CPF (quando informado), telefone ou WhatsApp, foto e observações em forma de etiqueta.</li>
              <li>No link público de agendamento: nome, telefone e CPF, se a pessoa preencher. O CPF pode ficar em branco.</li>
              <li>Agenda: serviço, profissional, data, horário e o registro do atendimento.</li>
              <li>Financeiro do salão: pagamentos, entradas, saídas, custos e comissões.</li>
              <li>Produtos, estoque e vendas, nos planos que incluem essa área.</li>
              <li>Fotos de antes e depois, nos planos que incluem a galeria. Uma foto de uma pessoa é um dado pessoal. Quem publica precisa ter autorização de quem aparece.</li>
            </ul>
            <p>
              Campos livres, como etiquetas, não devem receber dado de saúde, religião, biometria ou qualquer outro dado sensível sem uma base legal própria. A responsabilidade pelo que o salão escreve nesses campos é do salão.
            </p>
          </section>

          <section className="space-y-3">
            <h2 className="text-xl font-semibold">4. Para que usamos, e com qual base</h2>
            <ul className="list-disc space-y-2 pl-5 text-muted-foreground">
              <li>Criar a conta, operar a agenda, o caixa e o link da cliente: execução do contrato.</li>
              <li>Cobrar a assinatura e guardar o histórico dessa cobrança: execução do contrato e obrigação legal.</li>
              <li>Enviar e-mail para confirmar a conta, trocar a senha ou avisar uma mudança de e-mail: execução do contrato. A senha só muda para quem abre o link enviado ao próprio e-mail.</li>
              <li>Entrar com o Google, e a opção “Lembrar neste computador”: o ato de quem marca ou clica. “Lembrar neste computador” grava só o e-mail naquele navegador, para preencher o próximo login. A senha não fica guardada. Se uma versão antiga tiver salvo senha, o próximo acesso a remove. Dá para apagar o e-mail em “Esquecer”, na própria tela de entrada.</li>
              <li>Impedir que uma conta entre na agenda de outro salão, e registrar a sessão de acesso: legítimo interesse de segurança.</li>
              <li>Enviar a confirmação no WhatsApp: só quando o salão liga essa função e configura o próprio número. A mensagem pode levar nome, serviço, data, horário, valor e profissional.</li>
            </ul>
            <p>Não usamos esses dados para publicidade de terceiros e não vendemos listas.</p>
          </section>

          <section className="space-y-3">
            <h2 className="text-xl font-semibold">5. Com quem os dados são compartilhados</h2>
            <ul className="list-disc space-y-2 pl-5 text-muted-foreground">
              <li>Supabase, que guarda o banco e faz o login. Os servidores usados por esta plataforma ficam nos Estados Unidos. O tratamento fora do Brasil existe para o serviço funcionar, com as medidas de segurança desse fornecedor.</li>
              <li>Google, somente se a pessoa escolhe entrar com a conta Google.</li>
              <li>Asaas, para criar o cliente da assinatura e cobrar o plano. Enviamos nome, CPF ou CNPJ quando existem, telefone e o plano. O cartão é tratado pela Asaas.</li>
              <li>Meta, pelo WhatsApp Business, somente se o salão liga o aviso e informa as credenciais do próprio número. A mensagem sai da conta de WhatsApp do salão, não de um número do Saloniza.</li>
              <li>Vercel, para medir o acesso às páginas do site, sem identificar a cliente de um salão.</li>
            </ul>
            <p>
              Cada salão vê apenas os próprios dados. O painel de administração da plataforma enxerga a assinatura e o contato do salão para operar o serviço. Ele não é a tela em que um salão consulta o faturamento de outro.
            </p>
          </section>

          <section className="space-y-3">
            <h2 className="text-xl font-semibold">6. Por quanto tempo</h2>
            <p className="text-muted-foreground">
              A conta e o que o salão cadastrou ficam enquanto a conta existir e o salão não apagar o registro. Clientes, profissionais, horários, produtos e fotos podem ser removidos pelo próprio salão dentro do painel. Dados da cobrança da assinatura podem ser mantidos pelo tempo exigido para obrigação fiscal e para defesa em processo. Sessões de login expiram. O link de redefinição de senha também expira e não pode ser reutilizado.
            </p>
            <p className="text-muted-foreground">
              Ainda não há um botão de encerrar a conta inteira. O pedido de exclusão da conta pode ser feito a partir do e-mail cadastrado. O que a lei obrigar a guardar, como registro de cobrança, permanece pelo prazo legal mesmo depois do pedido.
            </p>
          </section>

          <section className="space-y-3">
            <h2 className="text-xl font-semibold">7. O que fica no seu navegador</h2>
            <ul className="list-disc space-y-2 pl-5 text-muted-foreground">
              <li>Um cookie de sessão, para saber quem está conectado.</li>
              <li>A escolha do tema claro ou escuro, neste navegador.</li>
              <li>Se você marcar “Lembrar neste computador” no login do salão, só o e-mail fica guardado neste navegador. A senha não é armazenada.</li>
              <li>O acesso do administrador fica em um cookie que o navegador não consegue ler. Ele expira após 15 minutos sem uso e, no máximo, em 8 horas. Sair ou trocar a senha encerra a sessão.</li>
            </ul>
          </section>

          <section className="space-y-3">
            <h2 className="text-xl font-semibold">8. O que você pode pedir</h2>
            <p>A LGPD, no art. 18, garante à pessoa titular, entre outros:</p>
            <ul className="list-disc space-y-2 pl-5 text-muted-foreground">
              <li>Confirmação de que tratamos dados seus e acesso a eles.</li>
              <li>Correção de dado incompleto, inexato ou desatualizado.</li>
              <li>Anonimização, bloqueio ou eliminação de dado desnecessário ou tratado fora desta política.</li>
              <li>Informação sobre com quem os dados foram compartilhados.</li>
              <li>Eliminação dos dados tratados com consentimento, quando a lei permitir.</li>
              <li>Revogação do consentimento. Entrar com o Google ou lembrar o e-mail neste computador pode ser desfeito. Desfazer não apaga sozinho o que o salão já registrou na agenda.</li>
            </ul>
            <p>
              Cliente de um salão: o primeiro pedido é ao salão, porque ele é quem decide o cadastro. Dona ou dono da conta: o pedido é ao Saloniza, enviado a partir do e-mail da própria conta. Podemos pedir uma confirmação de que a mensagem saiu mesmo daquela pessoa, para não entregar dado de um salão a quem não é o titular.
            </p>
          </section>

          <section className="space-y-3">
            <h2 className="text-xl font-semibold">9. Crianças e adolescentes</h2>
            <p className="text-muted-foreground">
              A conta do Saloniza é para quem administra um salão. O link de agendamento pode ser usado por uma cliente menor de idade, se o salão atender crianças ou adolescentes. Nesse caso, o salão é quem precisa da base legal, em geral a autorização de um dos pais ou do responsável, antes de registrar o nome, o telefone ou uma foto. O Saloniza não usa dado de criança para publicidade.
            </p>
          </section>

          <section className="space-y-3">
            <h2 className="text-xl font-semibold">10. Segurança</h2>
            <p className="text-muted-foreground">
              O acesso de cada salão fica separado do acesso dos outros. A senha de administrador do painel da plataforma é outra, e não entra pelo login do salão. A troca de senha depende do link enviado ao e-mail. Nenhum sistema é livre de incidente. Se um incidente puder gerar risco relevante às pessoas, o aviso segue o que a LGPD exige.
            </p>
          </section>

          <section className="space-y-3">
            <h2 className="text-xl font-semibold">11. Pedidos e cookies</h2>
            <p className="text-muted-foreground">
              Para pedir acesso, correção, exportação ou exclusão, use a <Link href="/privacidade/solicitacao" className="underline">página de solicitação</Link>. O Saloniza usa apenas cookies necessários para entrar e manter a sessão. Não há banner de marketing porque não há Pixel nem Google Analytics. A explicação está na <Link href="/cookies" className="underline">política de cookies</Link>.
            </p>
            <p className="text-muted-foreground">
              A razão social, o CNPJ, o endereço e o e-mail do encarregado ainda precisam ser preenchidos antes da publicação. Enquanto esses dados não estiverem aqui, esta página não declara conformidade integral com a LGPD.
            </p>
          </section>

          <section className="space-y-3">
            <h2 className="text-xl font-semibold">12. Mudanças desta página</h2>
            <p className="text-muted-foreground">
              Quando o texto mudar, a data no topo muda junto. O uso do Saloniza depois da atualização vale como ciência da versão publicada aqui. Se a mudança alterar de forma relevante o tratamento da conta, o aviso também pode sair pelo e-mail cadastrado.
            </p>
          </section>
        </div>
      </main>
      <footer className="border-t border-border">
        <div className="mx-auto flex max-w-3xl flex-col gap-3 px-4 py-8 sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <Link href="/" className="text-sm text-muted-foreground hover:text-foreground">Voltar ao início</Link>
          <Link href="/login" className="text-sm text-muted-foreground hover:text-foreground">Entrar</Link>
        </div>
      </footer>
    </div>
  )
}

# Privacidade e LGPD

Este texto é inventário técnico e minuta operacional. Não é parecer jurídico e não declara conformidade integral.

## Papéis

- Conta, assinatura e acesso do estabelecimento: a Saloniza decide o tratamento necessário para prestar o serviço.
- Clientes, fotos, agenda e financeiro lançados pelo salão: o salão decide o cadastro e a Saloniza opera o sistema.

## Dados e onde ficam

| Dado | Finalidade | Onde | Quem acessa |
| --- | --- | --- | --- |
| E-mail e senha da conta | Entrar | Supabase Auth | O próprio usuário e o provedor de login |
| Nome, documento e WhatsApp do salão | Conta e link público | Tabela do salão | O salão e o administrador da plataforma, no painel |
| Clientes, CPF, telefone, foto | Agenda e atendimento | Tabelas e armazenamento privado | O salão e a equipe autorizada |
| Agenda, caixa, comissão, estoque | Operação e obrigação do salão | Tabelas do salão | O salão, conforme o cargo |
| Cobrança da mensalidade | Assinatura | Identificadores Asaas; cartão não fica aqui | Servidor e Asaas |
| Token do WhatsApp | Confirmação e lembrete | Tabela sem leitura do navegador | Servidor do próprio salão |
| Pedido de privacidade | Atender o titular | `privacy_requests` | Operação da plataforma |

Não há Pixel nem Google Analytics. Cookies atuais são de sessão e de tema.

## Retenção

Cobrança e lançamento financeiro não são apagados automaticamente. A anonimização das clientes tira nome, telefone, CPF, etiqueta e foto e mantém o horário e o valor. O histórico de segurança fica 24 meses.

## O que falta preencher antes de publicar

Os dados ficam em `lib/legal-identity.ts`. A operação começa em conta CPF. Quando houver CNPJ, altere `operatorKind` e o documento no mesmo arquivo.

- Nome do responsável
- CPF, ou CNPJ depois da migração fiscal
- Endereço
- Nome do encarregado
- E-mail do encarregado

Não invente esses dados. Enquanto o arquivo estiver vazio, as páginas públicas avisam que a revisão jurídica está pendente.

## Transferência

Supabase, Vercel e Asaas podem tratar dados fora do Brasil, conforme o contrato de cada um. Isso precisa constar da versão revisada da política, com o país e a garantia contratual confirmados. Não foi assumido um país específico aqui.

## Minuta de operação entre Saloniza e salão

O salão instrui a Saloniza a guardar os dados que ele próprio lança, pelo tempo do contrato e das obrigações legais. A Saloniza não usa a lista de um salão para outro. O salão responde pela base legal das fotos e dos dados das clientes, inclusive crianças e adolescentes. A Saloniza avisa o salão se um incidente envolver dados que ela opera, para o salão avaliar a comunicação à ANPD e aos titulares. Esta minuta não substitui contrato assinado.

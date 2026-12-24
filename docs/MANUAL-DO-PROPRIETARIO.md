# Manual do proprietário

Este texto é o roteiro operacional da Saloniza. Não contém senha, token, chave nem dado de cliente. A candidata está na branch `seguranca-lancamento`. A produção publicada continua na `main`.

## O que está no ar

- Site publicado: a versão da `main`.
- Candidata: [Preview da branch](https://saloniza-git-seguranca-lancamento-araujo3.vercel.app).
- Laboratório: projeto Supabase `saloniza-testes`.
- Produção: projeto Supabase de produção, somente leitura nesta etapa.
- Pagamentos de ensaio: Asaas Sandbox. Cobrança real e estorno real não foram ligados.

Preços vigentes: Starter R$ 59,90, Profissional R$ 79,90, Business R$ 129,90. Teste de 7 dias. Recriar o estabelecimento não reinicia o teste. A cobrança obrigatória permanece desligada.

## Computador usado nesta operação

- Windows, Node 24.14.0, npm 11.9.0, Git 2.56.0, GitHub CLI 2.106.1.
- Disco C: cerca de 49 GB livres. Disco D: cerca de 772 GB livres. Disco E: cerca de 646 GB livres.
- Repositório: cerca de 1,6 GB, dos quais cerca de 543 MB são `node_modules`.
- Não estão no PATH: Vercel CLI, Supabase CLI, `psql` e `gcloud`.
- Arquivos locais de ambiente existem e não entram no Git. Não copie esses arquivos para conversa, e-mail ou repositório.

## Contas que só você altera

1. Ative a verificação em duas etapas no GitHub. A conta Google já está com duas etapas.
2. Confira recuperação do Google, inclusive o e-mail de recuperação.
3. Entre de novo em Vercel, Supabase, Asaas, Hostinger e Meta quando for a janela de publicação. Esta etapa não alterou esses painéis.
4. Preencha em `lib/legal-identity.ts` o nome, o CPF, o endereço, o nome e o e-mail do encarregado. A operação começa em conta CPF. Sem isso, a política pública continua marcada como pendente de revisão jurídica.
5. Não aprove estorno no Sandbox sem olhar o painel. Não use a assinatura Sandbox que ainda aponta para um salão de produção.

## Fotos internas em produção

Há um risco aberto. No armazenamento público de produção existem fotos de cliente e de antes/depois. Duas fichas de cliente e um caso de antes/depois ainda apontam para esse endereço público. O caso de antes/depois não está marcado para vitrine.

Não apague nem mova esses arquivos sem autorização específica. A contenção pedida é:

1. Fazer cópia restaurável de produção.
2. Aplicar as migrações que criam o bucket privado `salon-private`.
3. Copiar as fotos internas para `salon-private` com `MEDIA_MOVE_PHASE=copy`, conferir o arquivo e só então retirar a origem pública com `MEDIA_MOVE_PHASE=remove`.
4. Manter a vitrine autorizada em `salon-media`. A publicação de antes/depois recoloca a cópia autorizada nesse bucket público.

O laboratório já tem `salon-private`. Lá, a chave anônima não lista o bucket privado e a URL pública desse arquivo não abre.

## Backup sem depender do Drive

O Drive da conta Google está quase cheio. Drive não é obrigatório para o primeiro ensaio.

1. Guarde a chave de serviço do laboratório fora desta conversa, no ambiente GitHub `backup-laboratorio` e numa cópia protegida sua.
2. Guarde `BACKUP_KEY` fora do GitHub.
3. Rode a cópia local cifrada. O pacote QA já restaurou 4 tabelas, 4 linhas e 1 arquivo, com o vínculo entre salão, cliente, horário e pagamento.
4. A exportação pela API não substitui a cópia completa do PostgreSQL. Auth, Vault e estrutura privada ficam de fora.
5. Não envie dado real ao laboratório nem ao Drive sem autorização.

## Pagamentos

O webhook recusa chamada sem token. Pagamento inexistente no Asaas deixa de derrubar o webhook. A chave de serviço deve ficar só no servidor. Sem ela, o webhook não registra pagamento e não usa a chave pública.

Não reutilize no lançamento a assinatura Sandbox restante. Homologue no Sandbox: pendente, recebido, vencido, duplicado, valor divergente e cancelamento. Estorno e contestação ficam para quando o painel pedir autorização humana.

## Publicação

Não publique, não altere DNS, não aplique migração em produção e não ligue cobrança obrigatória sem a autorização consolidada abaixo. O procedimento está em [PUBLICACAO-SALONIZA.md](PUBLICACAO-SALONIZA.md) e o checklist em [PRONTIDAO-OPERACIONAL.md](PRONTIDAO-OPERACIONAL.md).

A candidata já está pronta para essa janela. Falta uma autorização única sua para:

1. Guardar fora do chat a chave de serviço do laboratório e a chave de produção.
2. Autorizar a cópia restaurável de produção em `D:\PROJETO\salesops-backups\producao`, inclusive o dump completo de PostgreSQL, Auth e Vault.
3. Autorizar as migrações ausentes, na ordem já listada.
4. Autorizar a contenção das fotos internas: copiar para `salon-private`, conferir e só então retirar a origem pública.
5. Autorizar a publicação do SHA da candidata, com cobrança obrigatória ainda desligada.
6. Ativar a verificação em duas etapas no GitHub e informar razão social, CNPJ, endereço e encarregado.

O destino local da cópia já existe. A simulação fictícia de produção cifrou e restaurou o pacote. A cópia real continua desligada.

## Incidente

Siga [resposta-a-incidentes.md](resposta-a-incidentes.md). Não recoloque foto vazada em chamado, print ou conversa. No dado da cliente, o salão é o controlador.

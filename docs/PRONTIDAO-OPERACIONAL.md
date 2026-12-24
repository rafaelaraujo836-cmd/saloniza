# Checklist de lançamento

Base conferida em 24/12/2026. A candidata está na branch `seguranca-lancamento`. A produção permanece em `8fa10a3`. Este checklist complementa [o procedimento de publicação](PUBLICACAO-SALONIZA.md) e o [manual do proprietário](MANUAL-DO-PROPRIETARIO.md). Nenhum valor de credencial entra neste arquivo.

## Autorização consolidada, ainda pendente

Nada abaixo foi executado em produção. A janela só começa depois de uma autorização única do proprietário cobrindo estes itens:

1. Guardar a chave de serviço do laboratório e a chave de produção fora do chat.
2. Autorizar a cópia restaurável de produção no destino local `D:\PROJETO\salesops-backups\producao`, mais o dump completo de PostgreSQL, Auth e Vault.
3. Autorizar as migrações ausentes, na ordem da seção da janela.
4. Autorizar a contenção das fotos internas em duas fases: copiar para `salon-private` e só depois remover a origem pública.
5. Autorizar a publicação do SHA da candidata, sem ligar cobrança obrigatória e sem reutilizar a assinatura Sandbox que aponta para um salão de produção.
6. Ativar a verificação em duas etapas no GitHub e preencher razão social, CNPJ, endereço e encarregado.

Enquanto essa autorização não chegar, `main`, DNS, banco de produção, fotos públicas e cobrança real permanecem como estão.

## Antes de autorizar a janela

- [ ] Ativar pessoalmente a proteção em duas etapas no GitHub. A conta Google já está com verificação em duas etapas. Conferir recuperação no Google, inclusive o e-mail de recuperação ainda não verificado. A Vercel informou TOTP em sessão anterior; nesta execução o painel pediu login. Supabase, Asaas, Hostinger e Meta também pediram login.
- [ ] Guardar a chave de serviço do laboratório fora do chat e preencher `BACKUP_SUPABASE_KEY` no ambiente `backup-laboratorio`. O Drive deixou de ser obrigatório enquanto a conta Google estiver quase cheia. Se o Drive voltar a ser o destino, autorizar o OAuth da pasta exclusiva e liberar espaço. Já estão no ambiente `BACKUP_KEY`, `BACKUP_ALLOWED_REF`, `BACKUP_SUPABASE_URL` e `GOOGLE_DRIVE_FOLDER_ID`. Faltam, para o Drive, `GOOGLE_DRIVE_CLIENT_ID`, `GOOGLE_DRIVE_CLIENT_SECRET` e `GOOGLE_DRIVE_REFRESH_TOKEN`.
- [ ] Executar a exportação com dados exclusivamente fictícios, incluindo objetos dos buckets. Baixar os três arquivos, conferir hash, manifesto, contagens, relações, permissões e bytes restaurados em destino vazio. O ensaio local recuperou quatro linhas e um arquivo sintético. Falta o teste integral no PostgreSQL e Storage do laboratório, que exige chave de serviço. Verificar retenção de 7 diários, 4 semanais e 3 mensais e entrega real dos alertas.
- [ ] Preparar um destino de recuperação independente. O código de ensaio atual fixa a referência do laboratório. Não enviar cópias reais para ele. Antes de gravar em produção, obter autorização e cópia integral restaurável de PostgreSQL, incluindo papéis, extensões, esquemas privados, funções, políticas, sequências, gatilhos e permissões. Guardar separadamente Auth e identidades, Vault, chaves, configurações e arquivos. Testar a restauração antes da janela.
- [ ] Verificar OAuth Google no laboratório, URLs de retorno, SMTP, confirmação e recuperação por e-mail. Revalidar simultaneamente os três perfis e os convites no SHA escolhido. A confirmação automática está desligada no laboratório e ligada em produção.
- [ ] Confirmar no painel do Asaas Sandbox se o webhook envia o token. A API não devolve esse campo. O Preview recusou chamada sem token. Homologar estorno vinculado, renovação, atraso, pagamento antecipado, contestação e desconto na fatura após cinco indicações. Não aprovar estorno nesta etapa. A assinatura Sandbox ainda ativa aponta para um salão de produção e não deve ser reaproveitada no lançamento.

## Inventário de produção, somente leitura

- Banco: última migração `20261212230358` (`portal_modules`). Faltam as migrações de `20261216*` a `20261218*`.
- Auth e cobrança: 2 salões, `require_subscription=false`, sem `owner_trial_anchors`, sem `health_ok`, sem `ops_incidents`.
- Storage: `email-brand` e `salon-media` públicos. Não existe `salon-private`. Há 20 objetos em `salon-media`: 2 em `clients`, 4 em `before-after`, 1 capa, 1 profissional, 2 do salão e 10 de serviço. Duas fichas de cliente e um caso de antes/depois, este sem marca de vitrine, apontam para URL pública. A política atual de leitura pública cobre o bucket inteiro, porque a vitrine autorizada recoloca antes/depois em `salon-media`. Não fechar essa pasta sem outro caminho de publicação. Não mover nem apagar sem autorização específica.
- Aplicação publicada: `/` responde 200. `/api/health` redireciona para `/login`.
- RLS público: nenhuma tabela pública com RLS desligada. O esquema `private` tem `auth_throttle` sem RLS.

## Variáveis e credenciais, só nomes

Laboratório e Preview: `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` ou `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `ADMIN_SESSION_GATE`, `ADMIN_MFA_KEY`, `ASAAS_API_URL`, `ASAAS_API_KEY`, `ASAAS_WEBHOOK_TOKEN`, `HEALTHCHECK_URL`, `HEALTHCHECK_KEY`.

Backup de laboratório: `BACKUP_KEY`, `BACKUP_SUPABASE_URL`, `BACKUP_SUPABASE_KEY`, `BACKUP_ALLOWED_REF`, `BACKUP_DESTINATION`, `GOOGLE_DRIVE_CLIENT_ID`, `GOOGLE_DRIVE_CLIENT_SECRET`, `GOOGLE_DRIVE_REFRESH_TOKEN`, `GOOGLE_DRIVE_FOLDER_ID`.

Produção, só depois de autorização: as mesmas variáveis de aplicação com valores próprios; `ASAAS_API_URL` de produção; `PRODUCTION_BACKUP_URL`, `PRODUCTION_BACKUP_KEY`, `PRODUCTION_BACKUP_CIPHER_KEY`, `PRODUCTION_DRIVE_CLIENT_ID`, `PRODUCTION_DRIVE_CLIENT_SECRET`, `PRODUCTION_DRIVE_REFRESH_TOKEN`, `PRODUCTION_DRIVE_FOLDER_ID`, `PRODUCTION_BACKUP_AUTHORIZED`, `PRODUCTION_BACKUP_EXECUTE`, `PRODUCTION_RESTORE_AUTHORIZED`, `PRODUCTION_RESTORE_EXECUTE`, `BACKUP_ALERT_URL`. `SENTRY_DSN` só entra se o monitoramento externo for ligado. `saloniza_integration_key` fica no Vault.

## Janela de produção somente após autorização

1. Congelar gravações e registrar SHA, deployment, migrações, contratos e contas Auth. Não recriar contas. Confirmar o backup e a recuperação acima.
2. Conferir a referência de produção e o histórico, que terminava em `portal_modules`. Comparar também o conteúdo do SQL. Executar apenas as ausentes, pela ordem abaixo, com validação entre grupos.
   - `20261216020000`, `20261216030000`, `20261216040000`, `20261216050000`, `20261216180000`
   - `20261216203000`, `20261217210000`
   - `20261218010000`, `20261218020000`, `20261218030000`, `20261218040000`, `20261218050000`, `20261218060000`, `20261218070000`
   A migração `20261216030000` deixa a leitura pública de `salon-media` aberta no bucket inteiro. Depois dela, a contenção das fotos internas depende da cópia para `salon-private`, não de fechar a pasta `before-after`.
3. Configurar `NEXT_PUBLIC_SUPABASE_URL` e a chave publicável da produção. Guardar `SUPABASE_SERVICE_ROLE_KEY`, `ADMIN_SESSION_GATE` e `ADMIN_MFA_KEY` somente no servidor. Vincular o hash da chave exclusiva a `private.admin_gate` conforme o procedimento. Conferir o administrador original, identidade de recuperação e códigos antes da ativação pessoal. Conferir `saloniza_integration_key` no Vault.
4. Preservar `email-brand` e a vitrine autorizada em `salon-media`. A migração `20261216030000` cria `salon-private`. Inventariar com `MEDIA_MOVE_PHASE=inventory`. Copiar com `MEDIA_MOVE_PHASE=copy`, conferir hashes e URLs assinadas, e só então remover a origem pública com `MEDIA_MOVE_PHASE=remove`. Em produção o script recusa o passo único que copia e apaga juntos.
5. Com autorização comercial separada, configurar `ASAAS_API_URL`, `ASAAS_API_KEY` e `ASAAS_WEBHOOK_TOKEN` próprios, verificador no banco e webhook HTTPS. Conferir contratos, conciliação e idempotência. Manter a cobrança obrigatória desligada até aprovação.
6. Publicar somente a revisão aprovada com configuração própria. Conferir saúde, catálogo, agendamento público, convites, sessões, recuperação, permissões, PWAs nos aparelhos, pagamentos e alertas. Bloquear reabertura se a integridade falhar.
7. Para reverter, suspender integrações e gravações, preservar eventos posteriores e retornar à versão compatível. Revisar os scripts de sessões na ordem validation e lifetime. Para os demais módulos, restaurar definições e reconciliar gravações conforme a seção 7 do procedimento. Não sobrescrever transações novas nem reexpor fotos.

## Agendamentos

O GitHub usa a branch padrão para disparos programados. O laboratório exige execução na branch autorizada. Ao integrar o workflow na principal, disparar manualmente com a referência de desenvolvimento ou usar um agendador que selecione essa referência. O monitor usa `HEALTHCHECK_URL` e `HEALTHCHECK_KEY`. Confirmar abertura e fechamento do alerta antes de trocar seu destino.

O cron de produção foi preparado para 05h17 UTC. O ambiente separado `production-backup` ainda não existe no GitHub. Manter `PRODUCTION_BACKUP_ENABLED` e `PRODUCTION_BACKUP_DAILY_ENABLED` ausentes até autorização. Mesmo com ambas ativas, a rotina exige `PRODUCTION_BACKUP_AUTHORIZED` e `PRODUCTION_BACKUP_EXECUTE` com valor 1. Uma restauração requer seleção explícita do pacote e as duas autorizações de restauração, somente em execução manual. A validação local desta rotina falhou fechada por configuração ausente e não leu o banco.

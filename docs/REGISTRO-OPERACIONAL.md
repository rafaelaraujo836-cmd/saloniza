# Registro operacional

Atualizado em 24/12/2026. Sem segredos, tokens, telefones ou valores de variáveis.

## Estado recuperado

- Branch local e remota: `seguranca-lancamento`. No início desta execução o SHA era `2704953`. O commit operacional desta etapa é `1c85df0`.
- `origin/main` permanece em `8fa10a3`.
- Trabalho do Codex preservado: workflows de backup, `docs/PRONTIDAO-OPERACIONAL.md` e `scripts/backup/authorize-lab-drive.mjs`.
- Laboratório: `saloniza-testes` / `pmxinsxnkjampxotsiek`. Produção: `lwtmajevcszsnhirowkx`, somente leitura.

## Progresso

| Etapa | Estado | Nota |
| --- | --- | --- |
| Recuperação do repositório | concluída | Branch, histórico e alterações locais conferidos. Nada foi descartado. |
| Drive e backups de laboratório | parcial | Pasta exclusiva conferida. Cliente OAuth de desktop criado. Faltam JSON local, consentimento, chave privilegiada e homologação integral. |
| Asaas Sandbox | parcial | API Sandbox, webhook, autenticação e idempotência conferidos. Estorno, CAPTCHA e painel dependem do proprietário. |
| Segurança das contas | parcial | Google 2FA ativo. GitHub 2FA inativo. Demais painéis pediram login nesta sessão. |
| Monitoramento | parcial | Saúde local e Preview comprovados. Workflows ainda fora da `main`. |
| Inspeção de produção | concluída em leitura | Migrações de lançamento ausentes, bucket privado ausente, cobrança obrigatória desligada. |
| Commit e push | concluído | `1c85df0` enviado para `seguranca-lancamento`. `main` permanece em `8fa10a3`. |

## Evidências desta execução

- Ambiente GitHub `backup-laboratorio` aceita somente `seguranca-lancamento`. Segredos presentes: `BACKUP_ALLOWED_REF`, `BACKUP_KEY`, `BACKUP_SUPABASE_URL`, `GOOGLE_DRIVE_FOLDER_ID`. Ausentes: `BACKUP_SUPABASE_KEY`, `GOOGLE_DRIVE_CLIENT_ID`, `GOOGLE_DRIVE_CLIENT_SECRET`, `GOOGLE_DRIVE_REFRESH_TOKEN`.
- Pasta Drive `Saloniza — Backups exclusivos de testes` contém só o trio fictício `saloniza-qa-*`. Armazenamento da conta: 99,84 GB de 100 GB.
- Cliente OAuth de desktop `Saloniza backup laboratorio` existe no projeto Google Cloud acessível. O JSON não ficou gravado nesta máquina. O cliente web de produção não foi usado.
- `.env.isolated` aponta ao laboratório; `BACKUP_SUPABASE_KEY` local é chave anônima. A cópia integral recusou essa chave.
- Restauração local do pacote QA: 4 tabelas, 4 linhas, 1 arquivo, vínculo ok. Sem escrita no banco.
- Asaas em `api-sandbox.asaas.com`. Webhook do Preview ativo e sequencial. Sem token: 401. A API do Asaas não devolve o token do webhook.
- Pagamentos Sandbox: 5 recebidos, 3 pendentes, 1 vencido, 0 estornos. A assinatura ativa restante aponta para um salão que existe só em produção.
- Preview `/api/health` respondeu 200. Produção `/api/health` redireciona para `/login`. Produção ainda não tem `health_ok`.
- Laboratório: 3 salões, 53 tabelas públicas com RLS, 112 funções, 68 gatilhos, buckets `backup-lab`, `salon-media` e `salon-private`. Teste de 7 dias no plano business. `require_subscription=false`.
- Produção: 2 salões, última migração `20261212230358`, 41 tabelas, 63 funções, 7 gatilhos, buckets públicos `email-brand` e `salon-media`, 20 objetos públicos, 6 nomes sugerem arquivo de cliente ou antes/depois. Sem `owner_trial_anchors`. `require_subscription=false`.
- GitHub `main` sem proteção. Repositório público. Workflows de backup e disponibilidade não estão na `main`.
- Testes locais: 41/41. Varredura de segredos limpa. Preview smoke ok. Validação da rotina de produção: parcial e sem leitura de banco.
- Sondas locais de saúde: disponível, indisponível e disponível de novo.

## O que não foi feito

- Nenhum dado real foi enviado ao Drive.
- Nenhuma migração foi aplicada em produção.
- `main`, DNS, domínio oficial, cobrança real e credenciais pessoais não foram alterados.
- Nenhum estorno foi aprovado.

# Registro operacional

Atualizado em 24/12/2026. Sem segredos, tokens, telefones ou valores de variáveis.

## Estado recuperado

- Candidata publicada: `seguranca-lancamento` em `6608455`.
- `origin/main` no Git ainda aponta para `8fa10a3`. A produção na Vercel já serve `6608455` em `https://saloniza.com`.
- Laboratório: `saloniza-testes` / `pmxinsxnkjampxotsiek`. Produção: `lwtmajevcszsnhirowkx`.

## Progresso

| Etapa | Estado | Nota |
| --- | --- | --- |
| Recuperação do repositório | concluída | Branch, histórico e alterações locais conferidos. |
| Segurança e isolamento | parcial | RLS pública ativa. Funções de dono recusam chave anônima. Isolamento autenticado entre dois titulares não foi refeito sem senha de laboratório no ambiente. |
| Fotos internas | P0 aberto | `salon-private` existe e está privado. As fotos internas continuam no bucket público porque a chave de serviço não estava disponível e o painel do Supabase pediu MFA. Nada foi apagado. |
| Asaas Sandbox | parcial | Webhook do Preview recusa token ausente ou inválido. Pagamento inexistente passa a ser ignorado no código da candidata. Estorno não foi aprovado. |
| Funcional e landing | concluída no Preview | Landing, login já autenticado do laboratório, agenda, clientes, financeiro, galeria, assinatura, termos, privacidade e link público conferidos. |
| LGPD | parcial | Páginas existem. Razão social, CNPJ, endereço e encarregado continuam pendentes. |
| Backup | concluído para a janela | Pacote cifrado em `D:\PROJETO\salesops-backups\producao\sealed`. Restauração local conferiu 2 salões, 10 clientes, 3 contas Auth, 4 identidades, Vault vazio e 20 arquivos. |
| Produção | publicada | Migrações até `consolidation_0700` aplicadas. 2 salões, 10 clientes e 3 contas preservados. `require_subscription=false`. `/api/health` responde `{"ok":true}`. |

## Evidências desta execução

- Laboratório ativo. 3 salões, 3 titulares, 5 clientes. Todas as tabelas públicas com RLS. Políticas de clientes, salões, agenda, pagamentos e antes/depois restringem `owner_id = auth.uid()`.
- Isolamento anônimo: REST de clientes, salões, pagamentos e agenda respondeu 401. Lista do `salon-private` veio vazia. URL pública do arquivo privado respondeu 400. `export_my_salon`, `anonymize_my_clients` e `save_whatsapp_credentials` recusaram a chave anônima.
- Produção: 2 salões, `require_subscription=false`, buckets públicos `email-brand` e `salon-media`. Em `salon-media`: 2 objetos em `clients`, 4 em `before-after`, 1 capa, 1 profissional, 2 do salão, 10 de serviço. 2 clientes e 1 caso de antes/depois apontam para URL pública. O caso de antes/depois não está marcado para vitrine.
- Preview `/` 200, `/api/health` ok, webhook sem token 401, token inválido 401, token válido com corpo vazio 200. Produção `/api/health` continua 307 para `/login`.
- Asaas Sandbox: 5 recebidos, 3 pendentes, 1 vencido, 0 estorno. Uma assinatura ativa restante aponta para salão que existe só em produção.
- Preview autenticado no laboratório, salão fictício Aurora Estúdio. Financeiro pediu confirmação antes de excluir e o cancelamento manteve o lançamento. Link `/agendar/aurora-demo` abriu. Landing manteve 7 dias e os três preços.
- Testes locais: 43/43. TypeScript limpo. Lint: 0 erros, 91 avisos. Auditoria de dependências de produção: 0 vulnerabilidades. Varredura de segredos limpa. Restauração local: `restauracao ok tabelas=4 linhas=4 arquivos=1 vinculo=ok`.
- Computador: Node 24.14.0, npm 11.9.0, Git 2.56.0, GitHub CLI 2.106.1. Cerca de 49 GB livres em C:, 772 GB em D:, 646 GB em E:. Repositório cerca de 1,6 GB.
- Auditoria posterior: `20261216020000` restringia leitura pública de `clients` e `before-after`; `20261216030000` reabriu o bucket `salon-media` inteiro. A vitrine autorizada copia antes/depois de volta para esse bucket, então fechar a pasta pública quebraria a publicação. A contenção correta continua sendo mover o arquivo interno para `salon-private`. No laboratório, `salon-media` está vazio e os 3 arquivos fictícios estão em `salon-private`.
- `asaas_apply_notice` e `asaas_save_pending` seguem executáveis pela chave anônima e dependem do token do webhook. `staff_portal_intro` revela nome do profissional e do salão a quem conhece o slug. Ícones dos três PWAs existem. Termos não repetem o bloco de razão social e CNPJ que privacidade e cookies ainda marcam como pendente. Restos de Sala Virtual ficam no banco e em rótulos internos, sem tela no menu.
- O bucket `backup-lab` existe no laboratório e está privado. Ele não é criado pelas migrações SQL; ficou só no projeto isolado, nos testes e neste registro.
- Contenção de fotos em produção passou a exigir duas fases. `MEDIA_MOVE_PHASE=copy` preserva a origem pública. `MEDIA_MOVE_PHASE=remove` só apaga depois de conferir o hash da cópia privada.
- Destinos locais: `D:\PROJETO\salesops-backups\qa`, `simulacao-producao` e `producao`. Restauração QA: `restauracao ok tabelas=4 linhas=4 arquivos=1 vinculo=ok`. Simulação: `simulacao ok tabelas=4 linhas=4 arquivos=0`. Validação de produção falhou fechada por falta de `PRODUCTION_BACKUP_URL` e `PRODUCTION_BACKUP_KEY`. Preview smoke e isolamento do laboratório seguiram ok. Testes 43/43.

## O que não foi feito

- Nenhum arquivo de produção foi movido ou apagado.
- Nenhuma migração foi aplicada em produção.
- `main`, DNS, domínio oficial, cobrança real e credenciais pessoais não foram alterados.
- Nenhum estorno foi aprovado.
- GitHub 2FA, proteção da `main` e visibilidade do repositório não foram alterados.
- A chave de serviço do laboratório e a chave de produção continuam fora desta conversa.
- A publicação definitiva aguarda a autorização consolidada listada no checklist.

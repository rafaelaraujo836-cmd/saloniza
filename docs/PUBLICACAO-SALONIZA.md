# Procedimento único para publicação da Saloniza

Este roteiro exige aprovação do responsável após revisão externa. Até lá, manter o domínio, o banco real e a branch main inalterados. Nunca promover diretamente um Preview que tenha variáveis do laboratório.

## Ordem desta publicação

1. Congelar o SHA aprovado e conferir Preview, Actions e laboratório.
2. Validar backup de produção em modo `validate` e `simulate`. Só então autorizar a cópia real.
3. Guardar Auth, Vault e segredos à parte.
4. Aplicar no banco de produção apenas as migrações ausentes, na ordem da seção 3.
5. A migração `20261216030000` cria `salon-private`. Ensaiar a mudança das fotos em duas fases: `MEDIA_MOVE_PHASE=copy` e, depois da conferência, `MEDIA_MOVE_PHASE=remove`.
6. Configurar na Vercel de Production as variáveis administrativas e do Asaas, sem reutilizar as do Preview.
7. Publicar o mesmo SHA em Production.
8. Verificar saúde, login, catálogo, checkout e noindex das áreas privadas.
9. Reverter a aplicação e, se preciso, restaurar a cópia, sem apagar o banco.

O que pode ser automatizado depois da autorização: backup, conferência de migrações, build, deploy e checagem de saúde. O que depende do proprietário: autorização de produção, DNS, dados jurídicos, TOTP pessoal, Drive, chave `service_role` do laboratório e homologação humana do Asaas quando o provedor pedir CAPTCHA.

## 1. Preparar a janela

1. Registrar o SHA aprovado, versão ativa da Vercel, versões do banco, políticas RLS, configurações de Auth, tarefas agendadas e nomes das variáveis por ambiente. Conferir o diff desde a versão realmente instalada. Suspender gravações durante migrações incompatíveis e planejar reprocessamento idempotente dos eventos de cobrança.
2. Confirmar revisão jurídica de privacidade, bases de tratamento, consentimento, retenção e contato do controlador. Revisar MFA das contas de infraestrutura e canais de alerta. Nunca incluir dados de clientes ou credenciais no repositório.
3. Confirmar que as telas internas, permissões, recuperação e os fluxos de pagamento passaram na homologação. Registrar evidências sem dados pessoais. Interromper a publicação ao primeiro bloqueio.

## 2. Backup e restauração obrigatórios

Fazer cópia imediata consistente de produção antes de qualquer escrita. A exportação pela API REST não substitui uma cópia completa de PostgreSQL: estrutura, funções, políticas, gatilhos, extensões, esquemas privados e demais dependências precisam de dump suportado pelo provedor. Usar `scripts/backup/production.ts` somente depois de `PRODUCTION_BACKUP_MODE=validate`, ensaio `simulate` e `rehearse` em ambiente segregado, e autorização explícita com `PRODUCTION_BACKUP_AUTHORIZED=1` e `PRODUCTION_BACKUP_EXECUTE=1`. Incluir os dados comerciais do esquema privado, termos congelados, condições demo e histórico de acertos na cópia completa. Proteger separadamente Auth, identidades, fatores e material de recuperação. Inventariar Vault, chaves de criptografia, credenciais de integração e variáveis do servidor em cofre com acesso restrito. Não usar o script de laboratório para produção. A restauração de produção usa `PRODUCTION_BACKUP_MODE=restore`, seleção explícita do pacote e as travas `PRODUCTION_RESTORE_AUTHORIZED=1` e `PRODUCTION_RESTORE_EXECUTE=1`. A autorização de backup não libera a restauração. O workflow `.github/workflows/production-backup.yml` permanece desativado até autorização específica.

Copiar separadamente todos os objetos de Storage com caminhos, metadados, permissões, contagem, bytes e SHA-256. Cifrar cópias, manter chaves fora do arquivo e verificar abertura. Não transferir conteúdo real ao Drive sem autorização específica. Restaurar em destino segregado autorizado para recuperação, sem integração de envio ou cobrança, conferir contagens, vínculos, hashes, políticas e acessos. Nunca carregar dados reais no saloniza-testes. Sem restauração comprovada, interromper.

## 3. Banco e servidor

Comparar as migrações pelo conteúdo além dos identificadores. No laboratório, o registro 20261218000944 reúne os seis arquivos de consolidação. Não aplicar esses arquivos novamente sobre esse registro. A migração trial_business_lab é exclusiva do laboratório. Não importar contas fictícias, sessões, chaves ou configurações desse ambiente.

Partindo da base 8fa10a3, revisar os seguintes grupos e aplicar somente o que estiver ausente, em ordem, após ensaio em cópia de estrutura com dados fictícios.

1. 20261216020000 e 20261216030000 para proteção de cobrança, titularidade, teste e auditoria.
2. 20261216040000 e 20261216050000 para indicação única e separação da vitrine.
3. 20261216180000 para privacidade, segurança e monitoramento.
4. 20261216203000 e 20261217210000 para sessão administrativa e validação. Configurar o SHA-256 da chave exclusiva do servidor em private.admin_gate na mesma janela, antes de reabrir o acesso. Conferir a correspondência sem imprimir o segredo. Validar que o administrador existente pode entrar. Testar a identidade dedicada de recuperação e o método OTP do provedor antes de ativar a exigência pessoal.
5. 20261218010000 até 20261218060000, em sequência, para recuperação, demonstração, convites, ofertas, acertos e verificação de fatores. As substituições de funções conferem trechos da definição anterior. Se a versão divergir, interromper e reconciliar o código antes de prosseguir.
6. 20261218070000 para os textos comerciais do catálogo. No laboratório esse conteúdo já entrou como catalogo_textos_saloniza. Não reaplicar se os rótulos já estiverem atualizados.
7. 20261224010000 para retirar da chave anônima as funções de cobrança e de indicação paga. Aplicar depois que o servidor já tiver `SUPABASE_SERVICE_ROLE_KEY` e a versão que usa essa chave.
8. Conferir contratos, preços históricos e assinaturas pendentes contra o provedor. A captura automática preserva o catálogo vigente na migração e não reconstitui acordos históricos desconhecidos. Confirmar sete dias de Business desde a primeira criação sem redefinir prazos existentes. Preservar personalizações. Manter a cobrança obrigatória desligada.

Inventário sem valores: NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY ou NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY, SUPABASE_SERVICE_ROLE_KEY, ADMIN_SESSION_GATE, ADMIN_MFA_KEY, ASAAS_API_KEY, ASAAS_API_URL, ASAAS_WEBHOOK_TOKEN, HEALTHCHECK_URL, HEALTHCHECK_KEY, BACKUP_KEY, BACKUP_SUPABASE_URL, BACKUP_SUPABASE_KEY, BACKUP_ALLOWED_REF e, quando o Drive for autorizado, as quatro variáveis GOOGLE_DRIVE_*. SENTRY_DSN só entra se o monitoramento externo for ligado. saloniza_integration_key é chave do Vault, não variável da Vercel. Sem ela o token do WhatsApp permanece fora do navegador, mas a cifra de produção ainda depende dessa chave.

Na Vercel, separar NEXT_PUBLIC_SUPABASE_URL e a chave publicável ou anônima das variáveis exclusivas do servidor SUPABASE_SERVICE_ROLE_KEY, ADMIN_SESSION_GATE e ADMIN_MFA_KEY. Conferir os callbacks e URLs permitidas do Google e recuperação. Validar uma conta administrativa única, independente do Auth de salão. Não reutilizar a chave do Preview. Conferir material criptográfico existente antes de qualquer rotação.

## 4. Imagens privadas

Inventariar referências, titulares, permissões e caminhos compartilhados. Confirmar salon-private sem acesso público e salon-media apenas para vitrine autorizada. Fazer ensaio com fotos fictícias. O script scripts/move-private-media.mjs exige RUN_MEDIA_MOVE e uma autorização adicional específica para produção. Em produção ele só aceita MEDIA_MOVE_PHASE=inventory, copy ou remove. A fase copy compara SHA-256 e atualiza o registro, sem apagar a origem. A fase remove só apaga a origem pública se a cópia privada coincidir. Essa remoção é destrutiva. Exigir autorização e backup restaurável. Se houver referências compartilhadas, reconciliar antes. Conferir URLs assinadas e recusa ao acesso anônimo e de outro estabelecimento. Não republicar conteúdo privado para reverter um erro.

## 5. Pagamentos e mensagens

Validar no Sandbox a escolha da oferta, preço, resumo, pagamento pendente e confirmado, duplicidade, valor divergente, cancelamento, vencimento, estorno, contestação, pagamento antecipado e indicações. Não confundir testes locais com confirmação do Asaas. Somente após homologação e autorização comercial, configurar ASAAS_API_URL, ASAAS_API_KEY e ASAAS_WEBHOOK_TOKEN de produção no servidor e webhook HTTPS em /api/asaas/webhook. Conferir vínculo ao estabelecimento e idempotência. Não alterar contratos ou ativar cobrança global automaticamente. Conferir opt-out, modelos e credenciais de WhatsApp por titular. Não usar envio real no ensaio.

## 6. Publicar e verificar

Após aprovação, integrar o SHA revisado pelo processo normal do GitHub e gerar um build com variáveis próprias de produção. Confirmar que / exibe a página pública e que /admin, /app e /profissional possuem identificadores, ícones, manifestos e service workers individuais. Validar também os links de agenda e convite, login, logout independente, troca de senha, isolamento, ausência de cache privado e atualização de aplicações anteriormente instaladas. Testar instalação, encerramento e reabertura em iPhone e Android reais. Configurar pessoalmente TOTP administrativo e guardar códigos de uso único fora do repositório após validar recuperação.

Verificar /api/health, falhas de autenticação, logs sem segredos, uso de banco, Storage, tráfego, duração e erros das funções. Confirmar destino de alertas, relógio das rotinas na branch padrão, cópia externa, retenção e recuperação de incidente. Usar docs/monitoramento.md e docs/resposta-a-incidentes.md.

## 7. Reverter se necessário

Diante de indisponibilidade, exposição de dados, incompatibilidade ou erro de cobrança, suspender gravações e integrações afetadas. Preservar evidências e eventos recebidos desde o backup. Restaurar a versão da aplicação compatível com o banco. Para a dupla de sessões, revisar os scripts de supabase/rollback na ordem validation e lifetime. Eles não revertem a consolidação. Para os outros módulos usar as definições anteriores preservadas e reconciliação das novas gravações. Não apagar tabelas, reexpor arquivos privados ou restaurar o banco sobre transações posteriores sem análise e autorização. Validar novamente acessos, dados e alertas antes da reabertura.

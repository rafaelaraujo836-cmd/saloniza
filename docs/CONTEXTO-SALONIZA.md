# Continuidade da Saloniza

## Candidata visual e operacional

Na branch seguranca-lancamento, a landing mantém o banner, o celular, o painel, a calculadora e o carrossel. A data da demonstração segue o dia útil atual. As áreas autenticadas dos três aplicativos passaram a usar cartões, tabelas, gráficos e estados de carregamento mais consistentes. A política informa que “Lembrar neste computador” guarda só o e-mail. O Preview continua com noindex; a landing de produção permanece indexável. A rotina de produção em scripts/backup/production.ts valida, simula com dados fictícios, ensaia a recuperação em ambiente segregado e só copia ou restaura com autorizações separadas. A exportação pela API não substitui a cópia completa de PostgreSQL. O workflow de produção permanece desativado. O 401 local do Asaas vinha da barra de escape do `$` no arquivo de ambiente; o Next.js já lia a chave correta.

O laboratório confirmou catálogo Starter R$ 69,90, Profissional R$ 99,90 e Business R$ 149,90, teste de 7 dias, cobrança obrigatória desligada, RLS ativa nas tabelas públicas consultadas, uma conta administrativa e nenhum fator administrativo. A alteração temporária do Starter voltou ao catálogo original. Ensaios com rollback cobriram consolidação, não reinício do teste e comissão de R$ 30 sobre serviço de R$ 100. Produção segue somente leitura: require_subscription desligado e migrações a partir de 20261216 ainda ausentes, inclusive 20261218070000.

Passaram TypeScript, lint, 41 testes e build. A exclusão de lançamento no Financeiro pede confirmação no celular e no computador. A chave bruta do arquivo responde 401; a chave lida pelo Next responde 200 no Sandbox. O checkout do laboratório abriu uma assinatura Starter, a confirmação oficial mudou a cobrança para RECEIVED e o webhook local ativou o plano. A confirmação repetida foi recusada. O cancelamento no Asaas marcou o fim da renovação e manteve o período já pago. O estorno Pix ficou aguardando autorização crítica no painel do Sandbox. O Sandbox recusou vencimento anterior a hoje. O script de saúde comprovou queda e recuperação no laboratório; o workflow do GitHub ainda não dispara porque não está na branch padrão. Não houve instalação física em aparelho.

## Revisão visual e funcional no Preview

Na branch seguranca-lancamento, f3feeb6 e 0c14bc8 integram o catálogo e os ajustes visuais. A revisão afa186e corrige o cartão de empresas no celular, separa o plano efetivo do contratado e orienta o primeiro checkout. A migração de textos 0700 foi aplicada somente no saloniza-testes.

O ensaio no [Preview da branch](https://saloniza-git-seguranca-lancamento-araujo3.vercel.app) usou três perfis fictícios simultâneos em Chrome. Foram verificadas as larguras 375, 390, 430, 768 e 1440 px, a calculadora, a demonstração, o convite Pro e a ativação do modo demonstração pelo administrador. A alteração temporária de nome e preço do Starter foi conferida na oferta, comparação, autenticação e resumo de contratação, depois revertida. O administrador fictício validou TOTP, recuperação e rejeição do código reutilizado.

Passaram 31 testes, TypeScript e build com ambiente isolado. O Asaas Sandbox abriu a fatura após o cadastro de documento fictício. O reCAPTCHA impediu o pagamento por cartão. Duas sincronizações não ativaram o plano. Faltam pagamento aprovado, entrega e repetição de webhook válido, estorno, contestação e indicação paga. A validação em navegador com larguras simuladas não cobre instalação em aparelhos físicos.

## Consolidação para revisão

Base preservada em 4cceb56. A série de commits de 136d880 a 2ff0b59 inclui identidade dedicada de recuperação, demonstração, convites, atualização visual, catálogo, checkout, acertos, proteção de cópias e verificações. Ver [roteiro único de publicação](PUBLICACAO-SALONIZA.md). Nada foi publicado em produção.

### Estado do laboratório

- Supabase saloniza-testes registrou as seis migrações 0100 a 0600 juntas como 20261218000944. Não reaplicar por diferença de timestamp. O ajuste trial_business_lab foi autorizado especificamente para o laboratório após ensaio com reversão automática.
- Última leitura confirmou sete dias de Business, cobrança obrigatória desligada, três ofertas, uma conta administrativa, nenhum fator administrativo ativado e nenhum salão marcado como demonstração. Todas as tabelas públicas consultadas tinham RLS ativa. Isso não substitui revisão das políticas.
- O administrador concede ou retira a demonstração em Estabelecimentos após cadastro normal do salão. Usar uma conta nova sem vínculo financeiro ou de indicação. A condição é gravada em private.demo_salons. Mensagens automáticas ficam retidas, pagamentos de assinatura são bloqueados e o botão de simulação não gera fatura. Simulação local não comprova o processamento no provedor.
- Ofertas comerciais vêm de platform_catalog. Alterações em admin_publish_offer ficam em private.plan_history. Verificar assinaturas legadas contra o provedor antes de publicar. O portal conserva as permissões do proprietário. Convites individuais duram 24 horas e são invalidados na reemissão. Usar o mesmo navegador na primeira ativação.
- Pagamentos de atendimento e comissões são confirmados juntos. Acertos individuais e em lote são registros manuais sem transferência bancária. O caixa desconta comissões efetivamente pagas. Salários rateados e despesas recorrentes ainda tornam o indicador uma estimativa. Estorno após acerto precisa de conciliação do titular.

### Evidências e limites

- tests/consolidation.integration.sql e tests/trial-business.integration.sql usam dados fictícios e ROLLBACK. Ensaiados isolamento, vínculo de profissional, revogação, cobrança de atendimento, acerto repetido, estorno, ocultação de oferta e não reinício do teste. Rodar apenas no laboratório, após revisar operações e autorização. A integração de sessão anterior também exige banco isolado.
- Chrome em perfil temporário nas larguras 375, 390, 430, 768 e 1440 para a página pública, os três acessos, cadastro e duas recuperações. Sem testes físicos de instalação. Scripts de validação adicionais em scripts/ci/preview-smoke.mjs e tests/restore-local.test.ts.
- Faltam homologação autenticada completa e confirmação de recuperação por e-mail, aprovação do Asaas Sandbox, instalação física, revisão externa e jurídica, cópia externa integral restaurável e alerta agendado comprovado. A chave pública local não autoriza backup completo. Não registrar segredos nem importar contas fictícias para produção.

## Etapa 1 — sessões e aplicativos

Commit local de preservação 583eeaa. Migrações admin_session_lifetime e admin_session_validation aplicadas apenas em saloniza-testes após ensaio com reversão. A chave ADMIN_SESSION_GATE é sensível e exclusiva do Preview desta branch. O hash correspondente foi cadastrado no banco isolado durante a aplicação, fora do Git. Sem esse vínculo a autenticação falha fechada. Não aplicar automaticamente em outro ambiente. Para reverter, usar os scripts em supabase/rollback na ordem validation e lifetime e retornar o servidor à versão compatível. Preservar as cópias privadas das funções.

A versão anterior permitia salvar a sessão. A causa do relato em celular segue sem confirmação. Agora o cookie administrativo é HttpOnly, Strict e Secure em produção do Next.js. Somente atividade explícita renova o prazo de 15 minutos, limitado a 8 horas. TOTP depende de confirmar o aplicativo e um código de recuperação. Não foi ativado na conta existente. O teste tests/admin-session.integration.sql é exclusivo do ambiente isolado e encerra com rollback.

Manifestos, ícones, escopos e sessões separados em /admin, /app e /profissional. A raiz exibe a landing. Validar instalação física no Android e iOS, e entrega real do e-mail de recuperação antes do lançamento.

## Histórico anterior à etapa 1

Após git fetch, a branch local seguranca-lancamento e sua referência no GitHub apontavam para d55257f, 11 commits à frente de main (8fa10a3). A Vercel indicava READY para o Preview d55257f e a produção 8fa10a3. Conferir novamente antes de publicar. O estado dos deploys não comprova quais migrações ou serviços externos estão ativos.

O Supabase listou produção e saloniza-testes como ACTIVE_HEALTHY. Usar somente saloniza-testes para ensaios. Conferir o destino antes de iniciar o servidor ou aplicar SQL. Não alterar produção, main, DNS, credenciais ou cobranças sem autorização. Sem Cloudflare ou novos custos.

## Desenvolvimento local

Na pasta com package.json, usar npm run dev para Next.js e npm run build para o build com webpack. As dependências já estavam instaladas no levantamento. Ler AGENTS.md e o guia correspondente em node_modules/next/dist/docs antes de programar. Consultar SECURITY.md, docs/seguranca.md e docs/publicacao-segura.md.

Antes deste documento havia 22 arquivos modificados e 20 novos sem rastreamento. Preservar ambos os grupos. Conferir com git status -uall e git diff. Não descartar mudanças. Nenhum teste ou build do conjunto local foi executado neste levantamento.

## Sequência de trabalho

1. Preservar em commit de desenvolvimento os arquivos revisados, excluindo segredos. A branch remota já inclui proteções de planos, teste gratuito, pagamentos, fotos privadas, TOTP, backup e monitoramento. Verificar a ativação separadamente.
2. Investigar o acesso móvel. Em 8fa10a3 e d55257f, lib/admin.ts permite persistir o token quando o login é lembrado. A causa do relato permanece aberta. Comparar navegador limpo e sessão salva com dados fictícios. Revisar lib/admin, app/api/admin, proxy.ts, tests/admin-session.test.ts e a migração 20261216203000_admin_session_lifetime.sql locais. Validar autorização no servidor em cada operação, 15 minutos ociosos, 8 horas totais, revogação, cache, tentativas e histórico. Ensaiar recuperação antes de exigir TOTP. Preservar o único acesso administrativo.
3. Concluir os PWAs Admin (/admin), Saloniza (/app) e Pro (/profissional). Há manifestos e service workers locais. Faltam admin-192.png, admin-512.png, pro-192.png e pro-512.png em public/brand. A raiz ainda redireciona usuários autenticados. Manter a landing em /, links individuais e agendamento público. Validar instalação e isolamento no Android e iPhone.
4. Centralizar o catálogo no banco. A landing ainda importa SUBSCRIPTION_PLANS. Sincronizar administração, oferta, comparação, FAQ, cadastro, assinatura, checkout e regras do servidor. Preservar contratos e personalizações. Referências mensais em reais de 69,90 para Starter, 99,90 para Profissional e 149,90 para Business. Starter com 5 profissionais e 250 clientes. Business por 7 dias a partir do primeiro estabelecimento, sem reinício. Uma mensalidade gratuita por cinco indicações pagantes válidas.
5. Refinar a landing preservando marca, plano escolhido e calculadora ilustrativa. Usar telas reais com dados fictícios. Manter a Sala Virtual removida. Respeitar preferências de WhatsApp por estabelecimento e destinatário.
6. Conferir comissões após pagamento, duplicidade, estornos, acertos e visibilidade por profissional. Prever ciclos diário, semanal, quinzenal e mensal padrão. Separar resultado e caixa.
7. Validar backup externo criptografado de banco e fotos, retenção e restauração. A documentação registra ensaio fictício e pendências de autorização do Drive e configuração do backup. Confirmar agendamento, alertas de queda e recuperação, erros, segundo fator da infraestrutura e revisão jurídica de privacidade. Consultar backups-e-restauracao.md, monitoramento.md, privacidade-lgpd.md e resposta-a-incidentes.md nesta pasta. Manter cobrança obrigatória desligada até homologação do Asaas e autorização.

Atualizar este registro a cada etapa com decisões, testes, versão publicada e pendências, sem dados pessoais ou segredos.

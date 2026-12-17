# Continuidade da Saloniza

## Ponto de retomada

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

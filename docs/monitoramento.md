# Monitoramento

## Erros

`lib/monitor/scrub.ts` corta e-mail, telefone, token, JWT e campos com nome de senha ou segredo antes de qualquer registro. `captureOps` grava só a mensagem já limpa em `ops_incidents`, quando a chave de serviço existe.

O Sentry não está ligado. Para ligar, crie o projeto gratuito, revise o contrato de dados e coloque `SENTRY_DSN` só no servidor. Não ative replay de sessão nem rastreamento de marketing. O teste local prova a limpeza; não prova que um alerta chegou a uma caixa de entrada.

## Disponibilidade

`GET /api/health` responde `{ "ok": true }` ou `{ "ok": false }`. Não informa versão, nome de tabela nem dado de salão.

O workflow `.github/workflows/disponibilidade.yml` só consulta a URL se a variável `HEALTHCHECK_URL` existir no GitHub. Sem essa variável, nada está sendo vigiado. O GitHub avisa o dono do repositório quando o workflow falha. Não crie a variável apontando para produção antes de publicar o endpoint.

## Consumo

Não há alerta automático de 70%, 85% e 95% dentro da Vercel ou da Supabase nesta etapa. Os painéis desses serviços é que mostram armazenamento, transferência e funções. Conferir lá antes de abrir para clientes reais. Nenhum plano foi alterado.

O plano gratuito da Supabase e da Vercel pode não cobrir o uso comercial pretendido, backup baixável e os limites de banco, Storage e funções. Isso precisa ser confirmado na conta, sem contratar daqui.

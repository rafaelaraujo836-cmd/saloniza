# Monitoramento

## Erros

`lib/monitor/scrub.ts` corta e-mail, telefone, token, JWT e campos com nome de senha ou segredo antes de qualquer registro. `captureOps` grava só a mensagem já limpa em `ops_incidents`, quando a chave de serviço existe.

O Sentry não está ligado. Para ligar, crie o projeto gratuito, revise o contrato de dados e coloque `SENTRY_DSN` só no servidor. Não ative replay de sessão nem rastreamento de marketing.

## Disponibilidade

O workflow `.github/workflows/disponibilidade.yml` consulta a saúde a cada 5 minutos. O repositório é público, então os minutos do GitHub Actions não são cobrados. O relógio do GitHub pode atrasar alguns minutos. O agendamento só dispara quando o workflow está na branch padrão; até lá, a checagem manual na branch prova o alerta.

O workflow consulta `https://saloniza.com/api/health` e, se os segredos existirem, também a função `health_ok` do laboratório. A URL pública de produção não precisa de chave. A URL e a chave do laboratório ficam em segredos do GitHub, não no repositório.

Se a resposta não for saudável, o job falha e abre um aviso com o rótulo `disponibilidade`. Quando uma execução seguinte responde, o aviso é comentado e fechado. Uma execução sem segredo configurado não abre nem fecha aviso.

Em 27/12/2026 a produção respondeu `/api/health` com `{"ok":true}`. O workflow da branch padrão passa a checar esse endereço. O Sentry continua desligado. Nenhum plano pago foi contratado.

## Consumo

Não há alerta automático de 70%, 85% e 95% dentro da Vercel ou da Supabase. Os painéis desses serviços é que mostram armazenamento, transferência e funções. Nenhum plano foi alterado.

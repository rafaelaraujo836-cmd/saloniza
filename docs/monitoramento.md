# Monitoramento

## Erros

`lib/monitor/scrub.ts` corta e-mail, telefone, token, JWT e campos com nome de senha ou segredo antes de qualquer registro. `captureOps` grava só a mensagem já limpa em `ops_incidents`, quando a chave de serviço existe.

O Sentry não está ligado. Para ligar, crie o projeto gratuito, revise o contrato de dados e coloque `SENTRY_DSN` só no servidor. Não ative replay de sessão nem rastreamento de marketing.

## Disponibilidade

O workflow `.github/workflows/disponibilidade.yml` consulta a saúde a cada 5 minutos. O repositório é público, então os minutos do GitHub Actions não são cobrados. O relógio do GitHub pode atrasar alguns minutos. O agendamento só dispara quando o workflow está na branch padrão; até lá, a checagem manual na branch prova o alerta.

O alvo configurado é a função `health_ok` do projeto isolado `saloniza-testes`, não o site de produção. A URL e a chave ficam em segredos do GitHub, não no repositório.

Se a resposta não for saudável, o job falha e abre um aviso com o rótulo `disponibilidade`. Quando uma execução seguinte responde, o aviso é comentado e fechado. Uma execução sem segredo configurado não abre nem fecha aviso.

Em 23/12/2026 e de novo em 24/12/2026 o script local comprovou três saídas: `disponível` contra `health_ok` do laboratório, `indisponível` quando o caminho foi trocado, e `monitor sem destino configurado` sem segredo. O Preview da branch respondeu `/api/health` com sucesso. A produção ainda redireciona `/api/health` para `/login` e não tem a função `health_ok`. O disparo manual do workflow no GitHub retornou 404 porque o arquivo ainda não está na branch padrão. Por isso a abertura e o fechamento do aviso no GitHub ainda não foram comprovados.

Não aponte esse segredo para `saloniza.com` antes de publicar o endpoint `/api/health`. O Sentry continua desligado. Nenhum plano pago foi contratado.

## Consumo

Não há alerta automático de 70%, 85% e 95% dentro da Vercel ou da Supabase. Os painéis desses serviços é que mostram armazenamento, transferência e funções. Nenhum plano foi alterado.

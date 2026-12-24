# Segurança da aplicação

## O que já estava na branch

Isolamento por salão, limite de tentativas de login, sessão administrativa por hash, webhook do Asaas conferido no provedor, fotos de clientes e de antes/depois fora da leitura pública, e planos aplicados no servidor.

## O que esta etapa acrescenta

- Segundo fator do administrador, com QR Code, códigos de uso único e bloqueio de reutilização do mesmo passo de 30 segundos.
- Segundo fator opcional do estabelecimento pelo Supabase Auth. O servidor manda a conta de volta ao login quando o token está no nível 1 e o próximo nível exigido é 2.
- Cabeçalhos `X-Frame-Options`, `nosniff`, `Referrer-Policy`, `Permissions-Policy` e uma política de conteúdo compatível com o login e o Supabase.
- Pedidos de privacidade, exportação da conta e anonimização das clientes sem apagar lançamento financeiro.
- Token de WhatsApp fora da coluna lida pelo navegador. A cifra com chave no Vault só acontece depois que a chave `saloniza_integration_key` existir. Sem essa chave, o token fica numa tabela sem permissão para o navegador, e o envio continua no banco.
- Histórico `security_events`, sem atualização comum. A limpeza aceita só a retenção de 24 meses.

## Variáveis

`ADMIN_MFA_KEY` é uma chave de 32 bytes em base64, só no servidor. `SUPABASE_SERVICE_ROLE_KEY` também fica só no servidor. Sem as duas, o administrador ainda entra com senha, mas não consegue ativar o segundo fator.

## Contas de infraestrutura

A verificação do segundo fator de GitHub, Vercel, Supabase Dashboard, Hostinger, Google, Asaas e Meta depende do acesso à conta. Não confundir isso com o segundo fator dos salões nem com o do administrador da aplicação.

Em 24/12/2026 a conta Google usada no Drive estava com verificação em duas etapas ativa. O GitHub da mesma operação ainda mostrava a verificação em duas etapas desligada e sem senha local, com login pelo Google. Os painéis de Vercel, Supabase, Asaas, Hostinger e Meta pediram autenticação nesta sessão e não foram alterados. Nenhum código de recuperação foi registrado.

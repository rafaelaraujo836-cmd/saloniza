# Segurança da Saloniza

Este arquivo descreve o que o código faz. Não significa que a plataforma publicada já esteja com tudo ligado.

- O painel `/admin` tem login próprio. O segundo fator TOTP só passa a ser exigido depois que o administrador ativa e confirma um código.
- A sessão completa do administrador não é criada enquanto o desafio do segundo fator estiver aberto.
- Códigos de recuperação ficam apenas como hash. O segredo TOTP fica cifrado com `ADMIN_MFA_KEY`, que não entra no banco.
- Contas de salão podem ativar o segundo fator do Supabase Auth. Ele não é obrigatório.
- Cookies de sessão, cabeçalhos de segurança e a separação entre salões continuam na aplicação e nas políticas de banco.
- Segredos não devem ser commitados. O workflow de verificação procura padrões conhecidos de chave.

Antes de publicar, aplique a migração só depois de um backup e preencha as variáveis do `.env.example` no ambiente correspondente. Não use a chave de produção nos testes.

# Publicação segura

Não publicar esta branch direto em produção. A ordem recomendada:

1. Confirmar backup restaurável do banco e uma cópia dos arquivos.
2. Revisar a política de privacidade com os dados reais da empresa.
3. Preencher na Vercel, só de produção: `SUPABASE_SERVICE_ROLE_KEY`, `ADMIN_MFA_KEY`, chaves do Asaas de produção quando houver homologação, e o segredo do webhook.
4. Aplicar as migrações no projeto de produção, começando por um ensaio no `saloniza-testes`.
5. Publicar a aplicação.
6. Ativar o segundo fator do administrador e guardar os códigos fora do repositório.
7. Definir `HEALTHCHECK_URL` no GitHub somente depois que `/api/health` existir no domínio.
8. Manter `require_subscription` desligado até a Asaas de produção estar homologada.

O workflow de verificação roda TypeScript, testes, busca de segredo, auditoria de dependência em nível alto e build. Ele não aplica migração e não faz deploy.

Proteja `main` no GitHub quando a conta permitir, exigindo a verificação antes do merge. Não coloque segredo de produção no workflow.

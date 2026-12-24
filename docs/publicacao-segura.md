# Publicação segura

Para a versão consolidada, seguir [o procedimento único](PUBLICACAO-SALONIZA.md). As anotações abaixo registram a preparação anterior.

Não publicar esta branch direto em produção. A ordem recomendada:

1. Confirmar backup restaurável do banco e uma cópia dos arquivos. A rotina já restaurou dados e arquivo fictícios no `saloniza-testes`. A cópia automática externa ainda espera a autorização do Google Drive e a chave do projeto isolado.
2. Revisar a política de privacidade com os dados reais da empresa.
3. Preencher na Vercel, só de produção: `SUPABASE_SERVICE_ROLE_KEY`, `ADMIN_MFA_KEY`, chaves do Asaas de produção quando houver homologação, e o segredo do webhook.
4. Aplicar as migrações no projeto de produção, começando por um ensaio no `saloniza-testes`.
5. Publicar a aplicação.
6. Ativar o segundo fator do administrador e guardar os códigos fora do repositório.
7. Trocar o alvo da disponibilidade para o domínio somente depois que `/api/health` existir em produção. Hoje o alerta aponta para o projeto isolado.
8. Manter `require_subscription` desligado até a Asaas de produção estar homologada.

O workflow de verificação roda TypeScript, lint, testes, busca de segredo, auditoria de dependência em nível alto e build. Ele não aplica migração e não faz deploy.

Proteja `main` no GitHub quando a conta permitir, exigindo a verificação antes do merge. Não coloque segredo de produção no workflow.

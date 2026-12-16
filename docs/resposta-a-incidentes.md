# Resposta a incidentes

Usar este roteiro antes de avisar cliente ou autoridade. A comunicação à ANPD e aos titulares depende de avaliação humana e de autorização. Nada disso é enviado automaticamente.

## Em qualquer caso

1. Conter: tirar o acesso afetado, trocar a credencial comprometida e preservar log sem apagar evidência.
2. Identificar: o que aconteceu, desde quando, quais salões e quais dados.
3. Recuperar: restaurar a última cópia boa e conferir isolamento, login e pagamentos.
4. Registrar: um evento em `security_events` ou uma nota interna, sem senha e sem token.
5. Decidir comunicação: se houver risco relevante a pessoas, o controlador avalia aviso à ANPD e aos titulares. No dado da cliente, o salão é o controlador.

## Situações

- Vazamento: revogar sessão, trocar chave, identificar as linhas e não publicar o conteúdo vazado de novo no chamado.
- Perda do acesso administrativo: usar um código de recuperação ainda não usado. Se também perder os códigos, a recuperação exige acesso ao banco por quem já administra a Supabase.
- Credencial vazada: revogar no provedor, gerar outra e atualizar só o ambiente afetado.
- Exclusão acidental: parar novas escritas, restaurar a cópia e não rodar anonimização de novo.
- Sistema fora: olhar `/api/health`, a Vercel e a Supabase. Avisar quando a volta for confirmada.
- Pagamento ou webhook: não marcar plano como pago sem a confirmação no Asaas. Repetir a sincronização que já existe.
- Backup falhou: tratar como prioridade. Não fazer migração de produção enquanto a última cópia não for restaurada em teste.
- Imagem perdida: conferir `salon-private` e `salon-media`. A cópia de banco não traz o arquivo.
- Falha depois de publicar: promover de novo o deployment anterior na Vercel, sem apagar o banco.

## Evidência

Guardar horário, identificador do evento e o que foi feito. Não guardar a senha, o token, o corpo da mensagem nem a foto no relatório.

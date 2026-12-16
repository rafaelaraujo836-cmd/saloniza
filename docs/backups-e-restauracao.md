# Backups e restauração

## O que o plano do Supabase não faz sozinho

Backup de banco, quando existe no plano, não inclui os arquivos do Storage, os usuários do Auth, as chaves do Vault, as variáveis da Vercel nem a configuração de URL do login. O plano gratuito não entrega cópia baixável para guardar fora da Supabase.

## O que foi implementado

- `lib/backup/archive.ts` cifra um pacote com AES-256-GCM e verifica o SHA-256.
- A retenção de referência é 7 diários, 4 semanais e 3 mensais.
- `scripts/backup/run.ts` grava fora do repositório só a estrutura das migrações quando `BACKUP_DIR` e `BACKUP_KEY` existem. Sem `DATABASE_URL`, ele não copia dados de clientes.
- O teste `tests/security-ops.test.ts` cifra, decifra e confere cliente, horário, pagamento e uma política num pacote fictício.

## O que ainda não está ativo

Não há cópia automática diária dos dados reais nem dos arquivos, porque isso precisa de um destino fora da Supabase e da Vercel, com chave separada, e de autorização para sair dado pessoal desse ambiente. GitHub não deve guardar esse backup.

## Como restaurar um pacote cifrado

1. Decifrar com a mesma `BACKUP_KEY`.
2. Conferir o SHA-256 antes de importar.
3. Restaurar primeiro num banco vazio.
4. Conferir se o horário ainda aponta para a cliente, se o pagamento permanece ligado ao salão e se as políticas de isolamento voltaram.
5. Recolocar à parte os usuários do Auth, os arquivos do Storage, as chaves e as variáveis.
6. Só então repetir o procedimento no banco que voltará ao ar.

## Antes de uma migração de produção

Rodar um backup completo do banco e uma cópia do Storage para o destino autorizado. Guardar o identificador e o horário. Não aplicar a migração se a cópia não tiver sido lida de volta num banco descartável.

## Metas realistas enquanto a cópia externa não existe

- Perda máxima de dados: até 24 horas depois que a cópia diária estiver ligada. Hoje, sem essa cópia, a meta não está cumprida.
- Tempo para voltar: algumas horas para o banco, mais o tempo de repor arquivos, login e chaves. Não há um teste de restauração de produção.

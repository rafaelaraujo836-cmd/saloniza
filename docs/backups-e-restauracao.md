# Backups e restauração

## O que o plano gratuito do Supabase não faz

O plano gratuito não entrega uma cópia baixável do banco. Um backup de banco, quando existe, também não inclui os arquivos do Storage, os usuários do Auth, as chaves do Vault nem as variáveis da Vercel.

## Exportação pela API e cópia completa do PostgreSQL

A rotina atual exporta linhas pela API REST e objetos do Storage. Isso recupera dados comerciais visíveis à chave usada. Não é uma cópia completa de PostgreSQL.

Uma cópia completa precisa incluir estrutura, funções, políticas, gatilhos, extensões, esquemas privados, sequências, permissões e demais dependências do banco. O esquema `private`, as condições de contratos, o histórico de acertos e as marcações de demonstração não saem pela API pública. Auth, Vault e variáveis do servidor também ficam de fora e exigem guarda separada.

Antes de qualquer escrita em produção, a publicação ainda exige essa cópia completa por mecanismo suportado pelo provedor, além do pacote cifrado da aplicação.

## O que a rotina faz

`scripts/backup/run.ts` lê as tabelas públicas e os arquivos do Storage do projeto isolado, tira colunas de token e senha, cifra o pacote com AES-256-GCM e grava o SHA-256. A retenção fica em 7 diários, 4 semanais e 3 mensais. A listagem do Drive percorre todas as páginas. `scripts/backup/restore.ts` confere o SHA-256 e a cifra antes de repor as linhas e os arquivos.

A cópia não inclui `auth.users`, o Vault nem as tabelas de segredo do WhatsApp e do segundo fator do administrador. Esses itens precisam ser recolocados à parte.

A URL de produção é recusada. O padrão só aceita o projeto `saloniza-testes`.

`scripts/backup/production.ts` é a rotina de produção. A criação da cópia exige `PRODUCTION_BACKUP_AUTHORIZED=1` e `PRODUCTION_BACKUP_EXECUTE=1`. A restauração de produção exige outras travas: `PRODUCTION_RESTORE_AUTHORIZED=1` e `PRODUCTION_RESTORE_EXECUTE=1`. A autorização de backup não libera a restauração.

`PRODUCTION_BACKUP_MODE=validate` só confere a configuração. Informa cada item ausente, distingue validação incompleta, validação parcial e configuração pronta para execução, e não lê o banco. `PRODUCTION_BACKUP_MODE=simulate` cifra, confere e restaura um pacote fictício, sem autorização de produção. `PRODUCTION_BACKUP_MODE=rehearse` abre um pacote escolhido e pode repor os dados só no ambiente segregado, sem escrever em produção.

A restauração e o ensaio exigem seleção explícita com `PRODUCTION_BACKUP_FILE`, `PRODUCTION_DRIVE_FILE_NAME` ou `PRODUCTION_DRIVE_FILE_ID`. O último arquivo disponível não é escolhido sozinho.

Um pacote no Google Drive inclui o `.bin`, o `.sha256` e o `.meta.json`. O procedimento oficial baixa esses três arquivos, confere o hash, decifra, valida o manifesto e só então restaura. A leitura do laboratório só entra na simulação com chave de serviço; uma chave pública não é tratada como cópia concluída. Auth, Vault e segredos ficam fora do pacote e precisam de guarda separada.

O workflow `.github/workflows/backup.yml` continua exclusivo do laboratório. O workflow `.github/workflows/production-backup.yml` fica separado e desativado até `PRODUCTION_BACKUP_ENABLED=true` e autorização específica. Esta etapa não executou backup nem restauração de produção. Não leu o banco real nem enviou dados ao Drive.

## Limites após a consolidação

A rotina recusa uma chave pública no modo integral. A exportação pelo REST não cobre o esquema private, inclusive as condições de contratos, o histórico de acertos e as marcações de demonstração. A conta administrativa, tokens e hashes de senha são excluídos. Uma restauração de produção exige cópia protegida adicional dessas estruturas e dos objetos do Storage. O teste local de pacote cifrado verifica um vínculo fictício e um arquivo e rejeita adulteração, sem escrever no banco ou no Drive. Outro teste recupera um pacote equivalente ao enviado ao Drive, com os arquivos de integridade.

## O que foi provado

No `saloniza-testes`, uma cópia com salão, cliente, horário, pagamento e um arquivo fictícios foi cifrada, apagada e lida de volta. O horário voltou ligado à cliente, o pagamento ao salão, e o arquivo com o mesmo SHA-256. A chave anônima não consegue recriar o salão: a regra do banco só deixa o próprio usuário criar a conta. A reposição dessa linha usou privilégio de banco no laboratório, e esse acesso foi removido em seguida. A restauração automática completa precisa da chave `service_role` do projeto isolado.

Nenhum dado real foi enviado para fora.

## Destino externo

O destino do laboratório pode ser local ou a pasta exclusiva `Saloniza — Backups exclusivos de testes`. Em 24/12/2026 ela continha somente o pacote fictício `saloniza-qa-*`, com `.bin`, `.sha256` e `.meta.json`. A conta Google estava com 99,84 GB de 100 GB usados. Sem espaço livre, o envio automático falha. Enquanto o Drive estiver cheio, a cópia local cifrada é o destino válido do laboratório. Drive não é obrigatório para esse ensaio.

O arquivo que sai da máquina já está cifrado. O envio só acontece com `BACKUP_DESTINATION=google-drive` e as quatro variáveis `GOOGLE_DRIVE_CLIENT_ID`, `GOOGLE_DRIVE_CLIENT_SECRET`, `GOOGLE_DRIVE_REFRESH_TOKEN` e `GOOGLE_DRIVE_FOLDER_ID`.

O cliente OAuth de desktop do laboratório foi criado. Faltam o JSON local, o consentimento do proprietário e o refresh token. O cliente web usado pelo login da produção não serve para essa autorização. O script `scripts/backup/authorize-lab-drive.mjs` reutiliza a pasta exclusiva e recusa criar outra pasta quando o escopo `drive.file` não enxerga a pasta antiga.

O GitHub não guarda o arquivo. O workflow diário do laboratório usa o mesmo script, mas só lê o banco quando a chave privilegiada do projeto isolado está autorizada. O Drive só entra se `BACKUP_DESTINATION=google-drive`. O ambiente `backup-laboratorio` já tem `BACKUP_KEY`, `BACKUP_ALLOWED_REF`, `BACKUP_SUPABASE_URL` e `GOOGLE_DRIVE_FOLDER_ID`. Ainda faltam `BACKUP_SUPABASE_KEY` de serviço do laboratório e as três credenciais OAuth do Drive. O agendamento do GitHub passa a valer quando o workflow estiver na branch padrão. Até lá, a homologação usa disparo manual na branch `seguranca-lancamento`.

## Como restaurar

1. Ter a mesma `BACKUP_KEY`.
2. Escolher explicitamente o pacote. Não usar o último arquivo por omissão.
3. Conferir o SHA-256 e o `.meta.json`. O script faz isso antes de decifrar. No Drive, baixar também esses arquivos de integridade.
4. Ensaiar primeiro no ambiente segregado com `PRODUCTION_BACKUP_MODE=rehearse`, sem escrever em produção.
5. Conferir o vínculo do horário com a cliente, o pagamento com o salão e o SHA-256 do arquivo.
6. Recolocar usuários do Auth, tokens, chaves, estrutura, funções, políticas e esquemas privados, que ficam de fora da exportação pela API.
7. Só repetir o procedimento no banco de produção depois de `PRODUCTION_RESTORE_AUTHORIZED=1`, `PRODUCTION_RESTORE_EXECUTE=1` e autorização explícita.

## O que ainda depende de autorização

A cópia automática de tudo o que está no projeto isolado precisa da chave `service_role` desse projeto, guardada fora do repositório, e da pasta no Drive. Sem isso, a rotina não lê o banco no GitHub. A meta de perder no máximo um dia de dados passa a valer quando essa cópia diária estiver saindo.

A cópia e a restauração de produção continuam desligadas no GitHub. O destino local `D:\PROJETO\salesops-backups\producao` já está preparado. Em 27/12/2026 foi gerado um pacote cifrado com dados comerciais, metadados de Auth, funções, políticas e Storage. Esse pacote foi aberto e recarregado no PostgreSQL isolado da máquina. Ele não substitui um `pg_dump` completo: faltam a senha do banco, o Vault, os hashes de senha e os bytes atuais do Storage privado. A chave `service_role` da Vercel não serve para o dump. Sem essa cópia completa, as migrações pendentes de produção não foram aplicadas. Drive não é obrigatório enquanto a conta Google estiver quase cheia. O workflow de produção permanece desativado. O laboratório `saloniza-testes` não recebe dados reais.

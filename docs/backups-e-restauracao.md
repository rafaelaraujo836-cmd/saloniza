# Backups e restauração

## O que o plano gratuito do Supabase não faz

O plano gratuito não entrega uma cópia baixável do banco. Um backup de banco, quando existe, também não inclui os arquivos do Storage, os usuários do Auth, as chaves do Vault nem as variáveis da Vercel.

## O que a rotina faz

`scripts/backup/run.ts` lê as tabelas públicas e os arquivos do Storage do projeto isolado, tira colunas de token e senha, cifra o pacote com AES-256-GCM e grava o SHA-256. A retenção fica em 7 diários, 4 semanais e 3 mensais. `scripts/backup/restore.ts` confere o SHA-256 e a cifra antes de repor as linhas e os arquivos.

A cópia não inclui `auth.users`, o Vault nem as tabelas de segredo do WhatsApp e do segundo fator do administrador. Esses itens precisam ser recolocados à parte.

A URL de produção é recusada. O padrão só aceita o projeto `saloniza-testes`.

`scripts/backup/production.ts` é a rotina de produção. O padrão recusa a execução: sem `PRODUCTION_BACKUP_AUTHORIZED=1` e `PRODUCTION_BACKUP_EXECUTE=1` ela encerra sem ler dados. `PRODUCTION_BACKUP_MODE=validate` só confere a configuração. `PRODUCTION_BACKUP_MODE=simulate` cifra, confere e restaura um pacote fictício, sem autorização de produção. A leitura do laboratório só entra na simulação com chave de serviço; uma chave pública não é tratada como cópia concluída. A cópia efetiva exige URL de produção, chave própria, cifra e destino local ou Drive já autorizado. Auth, Vault e segredos ficam fora do pacote e precisam de guarda separada. Uma execução do workflow sem Drive ou sem chave termina em falha com a frase “Backup não executado”, para não parecer uma cópia concluída. Esta etapa executou `validate` e `simulate` localmente e recusou `execute`. Não leu o banco real nem enviou dados ao Drive.

## Limites após a consolidação

A rotina recusa uma chave pública no modo integral. A exportação pelo REST não cobre o esquema private, inclusive as condições de contratos, o histórico de acertos e as marcações de demonstração. A conta administrativa, tokens e hashes de senha são excluídos. Uma restauração de produção exige cópia protegida adicional dessas estruturas e dos objetos do Storage. O teste local de pacote cifrado verifica um vínculo fictício e um arquivo e rejeita adulteração, sem escrever no banco ou no Drive.

## O que foi provado

No `saloniza-testes`, uma cópia com salão, cliente, horário, pagamento e um arquivo fictícios foi cifrada, apagada e lida de volta. O horário voltou ligado à cliente, o pagamento ao salão, e o arquivo com o mesmo SHA-256. A chave anônima não consegue recriar o salão: a regra do banco só deixa o próprio usuário criar a conta. A reposição dessa linha usou privilégio de banco no laboratório, e esse acesso foi removido em seguida. A restauração automática completa precisa da chave `service_role` do projeto isolado.

Nenhum dado real foi enviado para fora.

## Destino externo

O destino previsto é uma pasta vazia no Google Drive, com os 15 GB gratuitos da conta Google. O arquivo que sairia da máquina já estaria cifrado. O envio só acontece com `BACKUP_DESTINATION=google-drive` e as quatro variáveis `GOOGLE_DRIVE_CLIENT_ID`, `GOOGLE_DRIVE_CLIENT_SECRET`, `GOOGLE_DRIVE_REFRESH_TOKEN` e `GOOGLE_DRIVE_FOLDER_ID`.

Essa autorização ainda não foi feita. Nada foi enviado ao Drive, nem dado fictício.

O GitHub não guarda o arquivo. O workflow diário usa o mesmo script, mas só lê o banco quando a chave, a credencial do projeto isolado e o Drive estão autorizados. O agendamento do GitHub passa a valer quando o workflow estiver na branch padrão.

## Como restaurar

1. Ter a mesma `BACKUP_KEY`.
2. Conferir o SHA-256. O script faz isso antes de decifrar.
3. Rodar a restauração primeiro no projeto isolado, com `BACKUP_APPLY=1`.
4. Conferir o vínculo do horário com a cliente, o pagamento com o salão e o SHA-256 do arquivo.
5. Recolocar usuários do Auth, tokens e chaves, que ficam de fora da cópia.
6. Só repetir o procedimento no banco que voltará ao ar depois de uma autorização explícita.

## O que ainda depende de autorização

A cópia automática de tudo o que está no projeto isolado precisa da chave `service_role` desse projeto, guardada fora do repositório, e da pasta no Drive. Sem isso, a rotina não lê o banco no GitHub. A meta de perder no máximo um dia de dados passa a valer quando essa cópia diária estiver saindo.

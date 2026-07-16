# Migrations do banco de dados

## Decisão adotada

As migrations são executadas por um comando administrativo explícito, usando o `mysql2` já adotado pelo projeto. O bootstrap web não cria tabelas, não executa migrations e não cria usuários.

O executor:

- lê pares `migrations/<id>.sql` e `migrations/<id>.rollback.sql` em ordem lexical;
- registra `id`, checksum SHA-256 e data em `schema_migrations`;
- recusa arquivo sem rollback, migration alterada depois de aplicada e histórico fora de ordem;
- usa um lock exclusivo do MariaDB para impedir duas execuções simultâneas;
- mantém `multipleStatements` desativado;
- exige confirmação explícita para rollback;
- fecha a conexão ao terminar, inclusive em caso de erro.

Essa decisão não transforma o conjunto atual de migrations em um provisionador completo. A primeira migration disponível pressupõe que `usuarios` já exista. O schema vigente foi inspecionado somente por metadados e sua definição normalizada está em `schema/20260715_schema_vigente.sql`, sem dados ou registros fixos.

A migration de recuperação foi aplicada manualmente ao ambiente inspecionado em 14 de julho de 2026, antes da existência de `schema_migrations`. Em 15 de julho, a inspeção confirmou as colunas e o índice esperados e o procedimento dedicado reconciliou o histórico sob autorização separada. O `status` posterior confirmou a migration como aplicada. O executor continua sem marcar migrations como aplicadas sem executar o SQL e não tenta adivinhar o estado do banco.

A migration `20260715_002_cria_sessoes` cria a tabela persistente exigida pelo bootstrap. Após backup e autorização, ela foi aplicada pelo executor no ambiente configurado em 16 de julho de 2026; o `status` e os metadados confirmaram a tabela e suas cinco colunas. Em outros ambientes, deve seguir o procedimento normal de backup, autorização, `status`, `up` e validação; não deve ser adotada como se já estivesse aplicada.

Para esse caso único existe `scripts/adopt-password-reset-migration.js`. Ele não recebe IDs arbitrários e não executa o `ALTER TABLE`: sob o mesmo lock exclusivo do executor, compara a migration com o checksum fixo conhecido, lê os metadados de `usuarios`, valida o histórico existente e somente então cria `schema_migrations`, se necessário, e registra a migration. Qualquer divergência interrompe a operação sem registrar o histórico.

## Convenção dos arquivos

Use identificador crescente e descrição em minúsculas:

```text
AAAAMMDD_NNN_descricao.sql
AAAAMMDD_NNN_descricao.rollback.sql
```

Cada arquivo deve conter uma única instrução SQL. Divida mudanças maiores em migrations menores e ordenadas. Toda alteração estrutural deve possuir rollback revisado, mesmo quando o retorno exigir cuidados operacionais adicionais.

Não edite uma migration aplicada. Crie outra migration incremental. O checksum existe justamente para detectar divergência entre o histórico do banco e o repositório.

## Comandos

O projeto não carrega `.env` automaticamente. Exporte as variáveis do ambiente ou use o suporte do Node.js:

```bash
node --env-file=.env scripts/migrate.js status
node --env-file=.env scripts/migrate.js up
node --env-file=.env scripts/migrate.js down --quantidade=1 --confirmar
```

Os mesmos comandos por npm são:

```bash
npm run db:migrate -- status
npm run db:migrate -- up
npm run db:migrate -- down --quantidade=1 --confirmar
```

Nesse formato, as variáveis já precisam estar exportadas no terminal. Em `NODE_ENV=production`, o rollback também exige `MIGRATIONS_ALLOW_DOWN=sim` somente durante a execução autorizada.

Nenhum desses comandos deve ser incluído no `npm start`, no bootstrap web ou em reinício automático do PM2.

## Adoção da migration de recuperação já aplicada

Este procedimento é exclusivo para `20260714_001_adiciona_recuperacao_senha`. Ele exige uma autorização de escrita separada para o ambiente exato e não deve ser usado em um banco no qual o `ALTER TABLE` ainda não foi aplicado.

Antes da escrita, o comando exige e verifica:

- confirmação contendo o ID completo da migration;
- checksum SHA-256 `572c95a45cbb5f1bc8f45bac9d73f279ab52cf1296635d0a41899336d7591692` para o arquivo versionado;
- `reset_token_hash` com tipo `CHAR(64)` e nulabilidade `NULL`;
- `reset_expires_at` com tipo `DATETIME` e nulabilidade `NULL`;
- índice `uq_usuarios_reset_token_hash` único, integral e composto somente por `reset_token_hash`;
- histórico conhecido, ordenado e com checksums compatíveis;
- aquisição do lock `sistema_dashboard_schema_migrations`.

Depois de confirmar backup, alvo, credenciais de menor privilégio e janela operacional, o comando exato é:

```bash
node --env-file=.env scripts/adopt-password-reset-migration.js --confirmar-adocao=20260714_001_adiciona_recuperacao_senha
```

Com as variáveis já exportadas, o equivalente por npm é:

```bash
npm run db:adopt-password-reset -- --confirmar-adocao=20260714_001_adiciona_recuperacao_senha
```

Uma execução válida registra somente `id`, checksum e data em `schema_migrations`; ela não reaplica a migration. Se o histórico correto já existir, o comando valida novamente schema, checksum e histórico e termina informando `já registrada`, sem duplicar a linha. Coluna ausente, tipo diferente, `NOT NULL`, índice ausente ou não único, checksum alterado e histórico divergente causam recusa.

Após uma execução autorizada, execute `status` e confirme que a migration aparece como `aplicada`. Não execute `up` no ambiente legado antes dessa confirmação. DDL do MariaDB pode realizar commit implícito; uma falha após a criação vazia de `schema_migrations` pode deixar apenas a tabela, e a repetição revisada do comando é segura.

No ambiente configurado, a execução autorizada de 15 de julho de 2026 apresentou `pendente` antes da adoção, `adotada` durante o procedimento e `aplicada` no `status` final. O comando não reaplicou o `ALTER TABLE` nem alterou registros de negócio.

Para produzir um relatório somente de versão e metadados, sem consultar registros das tabelas:

```bash
node --env-file=.env scripts/inspect-schema.js
```

O inspetor executa apenas consultas `SELECT` em `information_schema`, além de `VERSION()` e `DATABASE()`.

## Procedimento de aplicação

1. Obter autorização para o ambiente exato.
2. Confirmar host, porta, banco e usuário sem copiar credenciais para logs ou documentação.
3. Confirmar versão do MariaDB, schema, índices e constraints vigentes.
4. Garantir que a conta tenha somente os privilégios necessários para a alteração.
5. Produzir backup consistente e registrar onde ele foi armazenado, fora do repositório.
6. Testar aplicação e rollback em banco isolado compatível.
7. Executar `status` e revisar migrations pendentes.
8. Executar `up` em janela controlada.
9. Executar novamente `status` e validar o schema esperado.
10. Executar os smoke tests da aplicação e registrar o resultado.

O comando não cria backup. O método de backup depende do ambiente e deve ser definido pelo responsável operacional antes de qualquer DDL compartilhado ou de produção.

## Procedimento de rollback

Rollback é uma ação administrativa excepcional:

1. interromper novas gravações que dependam do schema alterado;
2. avaliar se a migration já recebeu dados incompatíveis com o schema anterior;
3. confirmar backup restaurável;
4. executar o rollback primeiro em cópia isolada;
5. executar `down` com quantidade e confirmação explícitas;
6. validar schema, histórico e aplicação;
7. remover `MIGRATIONS_ALLOW_DOWN` do ambiente imediatamente após o uso.

DDL no MariaDB pode realizar commit implícito. Por isso, a instrução SQL e a gravação em `schema_migrations` não formam uma transação única. Se o processo falhar entre essas operações, não repita comandos às cegas: compare o schema com a migration, preserve o erro e faça a reconciliação revisada antes de continuar.

## Teste isolado

```bash
npm run test:db
```

O teste requer `mariadbd` e `mariadb-install-db` disponíveis no `PATH`. A validação registrada em 15 de julho de 2026 usou MariaDB 10.11.14. O teste cria um diretório temporário, inicia MariaDB sem rede, conecta somente por socket local, aplica a migration real sobre um fixture mínimo e testa aplicação, rollback e adoção. A adoção isolada cobre schema válido, incompleto e divergente, histórico já registrado, concorrência e checksum alterado. Ao final, o processo é encerrado e o diretório é removido.

O fixture representa apenas o estado mínimo anterior à primeira migration. Ele não é seed, dump ou fonte do schema de produção.

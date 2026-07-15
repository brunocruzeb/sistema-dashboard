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

A migration de recuperação já foi aplicada manualmente ao ambiente inspecionado em 14 de julho de 2026, antes da existência de `schema_migrations`. A inspeção de 15 de julho confirmou as colunas e o índice esperados. Mesmo assim, esse ambiente não deve executar `up` até que o histórico anterior seja reconciliado por um procedimento específico, autorizado e revisado. O executor não marca migrations como aplicadas sem executar o SQL e não tenta adivinhar o estado do banco.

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

O teste requer `mariadbd` e `mariadb-install-db` disponíveis no `PATH`. A validação registrada em 15 de julho de 2026 usou MariaDB 10.11.14. O teste cria um diretório temporário, inicia MariaDB sem rede, conecta somente por socket local, aplica a migration real sobre um fixture mínimo, testa concorrência, idempotência e rollback, encerra o processo e remove o diretório.

O fixture representa apenas o estado mínimo anterior à primeira migration. Ele não é seed, dump ou fonte do schema de produção.

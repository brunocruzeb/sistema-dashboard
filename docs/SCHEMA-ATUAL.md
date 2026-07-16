# Schema atual confirmado

## Escopo da inspeção

Em 15 de julho de 2026 foi feita uma conexão autorizada e somente leitura ao banco configurado. Foram consultados apenas `VERSION()`, `DATABASE()` e metadados de `information_schema`; nenhum registro das tabelas de negócio foi lido ou alterado. Depois, sob autorizações separadas, foi criada `schema_migrations`, registrada a migration de recuperação já refletida no schema e, em 16 de julho de 2026, aplicada a migration de sessões persistentes.

O ambiente usa MariaDB 10.11.14, InnoDB e `utf8mb4_general_ci`. A definição normalizada anterior à tabela de sessões está em `schema/20260715_schema_vigente.sql`; o estado atual é reconstruído por essa fonte e pelas migrations versionadas posteriores.

## Inventário

| Tabela | Situação no código atual |
|---|---|
| `cargos` | Usada pelo runtime. |
| `usuarios` | Usada pelo runtime; contém as colunas seguras de recuperação. |
| `configuracoes` | Usada pelo runtime como registro singleton `id = 1`. |
| `clientes` | Existe no banco, mas não possui módulo, rota ou repository ativo. |
| `ordens_servico` | Existe no banco, mas não possui módulo, rota ou repository ativo. |
| `os_anexos` | Estrutura preliminar não consumida pelo runtime. |
| `os_servicos` | Estrutura preliminar não consumida pelo runtime. |
| `password_resets` | Estrutura legada não consumida pela recuperação atual. |
| `schema_migrations` | Histórico administrativo das migrations versionadas. |
| `sessoes` | Store persistente usado pelo `express-session` em produção. |

A existência física das tabelas preliminares não significa que clientes ou ordens de serviço estejam implementados. O modelo também não atende ao plano aprovado de multiempresa, históricos, estados e isolamento por `empresa_id`.

## Compatibilidade e pendências

- A migration `20260714_001_adiciona_recuperacao_senha` já está refletida em `usuarios`, inclusive pelo índice único do hash.
- O histórico foi reconciliado pelo comando dedicado em 15 de julho de 2026. O `status` posterior confirmou `20260714_001_adiciona_recuperacao_senha` como aplicada com o checksum versionado.
- A migration `20260715_002_cria_sessoes` foi aplicada pelo executor em 16 de julho de 2026 e a tabela foi validada por metadados e smoke test de persistência e remoção.
- `usuarios.email` possui dois índices únicos equivalentes; isso foi preservado na fonte do schema, mas não deve ser corrigido sem avaliar compatibilidade.
- `clientes.cpf` e `clientes.cnpj` são únicos globalmente, enquanto o plano exige unicidade por empresa.
- Os estados atuais de `ordens_servico` divergem da máquina de estados aprovada para o MVP.
- As tabelas empresariais ainda não possuem `empresa_id`.
- Não foram lidos dados, contagens, valores de IDs fixos ou conteúdo de configurações; a compatibilidade de dados continua desconhecida.

## Próxima mudança de schema

Antes de criar empresas ou módulos operacionais:

1. revisar a fonte normalizada em banco isolado;
2. definir migrations incrementais e reversíveis para empresa, vínculos e perfis;
3. planejar compatibilidade das tabelas preliminares, sem apagá-las ou tratá-las como prontas;
4. obter backup e autorização separados antes de qualquer nova escrita no ambiente vigente.

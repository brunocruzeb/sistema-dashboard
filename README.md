# Sistema Dashboard

Painel administrativo para uma empresa de assistência técnica, desenvolvido com Node.js, Express, EJS e MariaDB/MySQL.

O sistema oferece autenticação, solicitação e aprovação de acesso, gerenciamento de cargos e personalização da identidade da empresa. Existem referências preliminares a clientes, ordens de serviço e chamados, mas esses módulos ainda não estão implementados no runtime.

> **Estado do projeto:** aplicação em desenvolvimento e em evolução incremental. Os principais fluxos estão separados em módulos testáveis e o runtime possui 18 rotas.

## Documentação do produto e do desenvolvimento

Use os documentos de acordo com a necessidade:

- [Plano do projeto](docs/PLANO-DO-PROJETO.md): visão do produto, MVP, decisões, regras, arquitetura, segurança, testes e fases de desenvolvimento;
- [Análise técnica atual](PROJECT_ANALYSIS.md): fonte de verdade sobre o runtime já implementado;
- [Acesso e ambiente de desenvolvimento](docs/ACESSO-E-DESENVOLVIMENTO.md): preparação do computador, Git e execução local.

Os documentos de produto descrevem o destino planejado. Eles não significam que clientes, equipamentos, chamados, OS, agenda, licença ou multiempresa já estejam implementados.

## Funcionalidades atuais

- Login com regeneração segura da sessão e logout por POST protegido com CSRF.
- Bloqueio de login para usuários pendentes ou inativos.
- Cadastro de usuários com cargo pendente.
- Aprovação, recusa e alteração de cargos por administrador.
- Proteção contra remoção do último administrador e alteração do próprio cargo administrativo.
- Listagem de usuários pendentes e não pendentes.
- Configuração de nome, descrição e logo da empresa.
- Upload validado de logos PNG, JPEG e WebP.
- Envio de e-mails de cadastro e aprovação quando o SMTP está configurado.
- Recuperação de senha com token expirável, armazenado como hash e invalidado após o uso.

## Tecnologias

- Node.js 24 LTS e CommonJS.
- Express 5 e EJS.
- MariaDB/MySQL com `mysql2`.
- `express-session` com sessões persistidas no MariaDB.
- bcrypt.
- Nodemailer com Gmail.
- Multer e Sharp para upload e processamento de logos.
- Tailwind CSS compilado e Font Awesome servidos localmente.
- `node:test` para testes automatizados.

## Arquitetura atual

O projeto continua sendo um monólito Express renderizado no servidor, organizado em módulos funcionais:

```text
src/server.js
   `-- chama src/bootstrap.js
          |
          v
src/bootstrap.js
   |-- compõe banco, sessões persistentes, e-mail e aplicação
   |-- verifica a conexão explicitamente
   |-- valida a tabela de sessões em produção
   |-- abre a porta 3000
   `-- fecha servidor e pool em SIGINT/SIGTERM
          |
          v
src/app.js
   |-- configura Express, sessão e views
   |-- registra middlewares globais
   |-- compõe as 18 rotas atuais
   `-- recebe dependências por injeção
          |
          |-- src/modules/      # rotas e controllers; persistência extraída por fluxo
          |-- src/middlewares/  # políticas HTTP compartilhadas
          `-- src/services/     # e-mail, imagem e armazenamento compartilhados
```

Importar `src/app.js` não inicia servidor nem carrega a infraestrutura de banco. Isso permite montar a aplicação com dependências falsas em testes.

## Estrutura principal

```text
.
├── src/
│   ├── server.js                    # Entrada mínima do processo
│   ├── app.js                       # Fábrica da aplicação Express
│   ├── bootstrap.js                 # Inicialização e encerramento do processo
│   ├── infrastructure/
│   │   ├── database.js              # Pool e ciclo explícito do banco
│   │   └── session-store.js         # Store de sessões no MariaDB
│   ├── middlewares/
│   │   ├── autorizacao.js
│   │   ├── contexto-views.js
│   │   ├── csrf.js
│   │   └── upload-logo.js
│   ├── modules/
│   │   ├── autenticacao/            # Rotas, controller, repository e utilitário de token
│   │   ├── configuracoes/            # routes.js, controller.js e repository.js
│   │   ├── gestao-usuarios/          # routes.js, controller.js, service.js e repository.js
│   │   └── navegacao/                # routes.js e controller.js
│   └── services/
│       ├── armazenamento-logo.js
│       ├── email.js
│       └── processamento-logo.js
├── migrations/                     # Migration SQL incremental e rollback correspondente
├── tests/
│   ├── contracts/                   # Arquitetura, rotas e views
│   ├── infrastructure/              # Banco com dependências falsas
│   ├── integration/                 # Aplicação Express isolada
│   ├── middlewares/
│   ├── modules/                     # Rotas e controllers testados por funcionalidade
│   └── services/
├── views/                            # Templates EJS
├── docs/                             # Produto, arquitetura, decisões e desenvolvimento
├── .env.example                     # Nomes das variáveis de ambiente
├── AGENTS.md                        # Regras de trabalho no projeto
└── PROJECT_ANALYSIS.md              # Memória técnica detalhada
```

## Pré-requisitos

- Node.js 24 LTS, fixado em `.nvmrc`, `.node-version` e `package.json`.
- npm 11, fixado pelo campo `packageManager`.
- MariaDB ou MySQL.
- Credenciais próprias e de privilégio mínimo para o banco.
- Conta SMTP própria, caso o envio de e-mail seja habilitado.

## Instalação

Para liberar acesso ao painel, convidar outro desenvolvedor, preparar o Visual Studio Code no Windows e contribuir por branch e pull request sem acessar a VPS, consulte [Acesso ao sistema e ambiente de desenvolvimento](docs/ACESSO-E-DESENVOLVIMENTO.md).

```bash
git clone https://github.com/brunocruzeb/sistema-dashboard.git
cd sistema-dashboard
npm install
npm run build:assets
```

As dependências usadas pela aplicação estão declaradas em `package.json` e resolvidas em `package-lock.json`. O build gera o Tailwind usado pelas views e copia somente o CSS e as fontes necessárias do Font Awesome para `public/`.

## Configuração

A aplicação lê configurações diretamente do ambiente. O projeto não carrega `.env` automaticamente; o processo, hospedagem ou terminal deve exportar as variáveis antes de executar o Node.js.

Use `.env.example` apenas como referência:

```text
NODE_ENV=development
DB_HOST=localhost
DB_PORT=3306
DB_USER=
DB_PASSWORD=
DB_NAME=
MIGRATIONS_ALLOW_DOWN=
SESSION_SECRET=
SESSION_STORE=
SMTP_USER=
SMTP_PASS=
SMTP_FROM=
APP_BASE_URL=http://localhost:3000
```

Para Gmail:

- `SMTP_USER` deve ser o endereço completo da conta;
- `SMTP_PASS` deve ser uma senha de aplicativo, nunca a senha principal;
- `SMTP_FROM` é opcional e define o remetente apresentado;
- sem `SMTP_USER` e `SMTP_PASS`, a aplicação inicia com envio de e-mails desativado.

Não coloque credenciais reais no repositório, em documentação, testes ou logs.

## Banco de dados

O runtime usa consultas parametrizadas nas tabelas `usuarios`, `cargos`, `configuracoes` e `sessoes`.

`src/infrastructure/database.js` possui exports explícitos para o cliente, verificação e encerramento. `src/bootstrap.js` verifica a conexão antes de abrir a porta e encerra servidor e pool em `SIGINT` ou `SIGTERM`.

Os antigos arquivos da raiz responsáveis pela entrada, pelo banco e pela criação de schema/administrador foram removidos. O projeto não possui seed ou criação automática de administrador. As migrations ficam em `migrations/`, possuem rollback correspondente e são controladas pelo executor explícito e pela tabela `schema_migrations`. Elas nunca são executadas pelo bootstrap.

Consulte [Migrations do banco de dados](docs/MIGRATIONS.md) para convenção, comandos, teste isolado, adoção controlada do histórico legado e procedimentos de aplicação, backup e rollback. O inventário somente de metadados está em [Schema atual confirmado](docs/SCHEMA-ATUAL.md).

Antes de executar qualquer DDL ou migration:

- obtenha autorização explícita;
- faça backup;
- confirme o ambiente;
- compare com o schema vigente;
- prepare rollback.

A migration `20260715_002_cria_sessoes` cria a tabela exigida pelo store persistente. Ela foi aplicada e validada no ambiente configurado em 16 de julho de 2026. O bootstrap apenas valida sua presença e não executa DDL automaticamente; outros ambientes devem revisar e aplicar a migration explicitamente antes de iniciar em produção.

## Execução

Depois de configurar ambiente e banco:

```bash
npm start
```

O comando executa `node src/server.js`. O servidor usa atualmente a porta fixa `3000`.

Para manter a aplicação ativa com PM2 no ambiente HTTP atual:

```bash
pm2 start ecosystem.config.js
pm2 save
```

Quando a aplicação estiver atrás de um proxy reverso com HTTPS, inicie o ambiente de produção:

```bash
pm2 start ecosystem.config.js --env production
pm2 save
```

O arquivo `ecosystem.config.js` carrega as variáveis do `.env`, sem versionar seus valores, e mantém a topologia atual de uma instância em modo `fork`. As sessões ficam no MariaDB e, em produção, o cookie seguro exige acesso por HTTPS.

## Rotas principais

| Rota | Finalidade |
|---|---|
| `/login` | Autenticação |
| `/cadastro` | Solicitação de acesso |
| `/esqueci-senha` | Início da recuperação de senha |
| `/redefinir-senha/:token` | Validação do link e formulário de nova senha |
| `/redefinir-senha` | Redefinição da senha por POST |
| `/dashboard` | Painel geral autenticado |
| `/gestao-usuarios` | Usuários pendentes |
| `/gestao-usuarios/ativos` | Usuários não pendentes |
| `/configuracoes` | Identidade da empresa |
| `/logout` | Encerramento da sessão por POST com CSRF |

A interface ainda contém links para clientes, ordens de serviço, chamados e dashboards que não possuem rotas implementadas.

## Testes e validação

A suíte atual usa apenas recursos já instalados e não acessa banco, SMTP ou serviços compartilhados.

Executar os testes:

```bash
npm test
```

Executar validação de sintaxe e testes:

```bash
npm run check
```

Validar as migrations em uma instância MariaDB temporária, sem rede e sem usar o banco configurado:

```bash
npm run test:db
```

Estado da suíte em 15 de julho de 2026:

- 140 testes aprovados na suíte padrão;
- 6 testes aprovados na integração com MariaDB efêmero;
- caracterização das 18 rotas;
- renderização e contratos essenciais das views;
- autenticação e autorização dos middlewares;
- regras de login, incluindo regeneração da sessão, logout com CSRF, cadastro e recuperação completa de senha;
- transações, rollback e proteções da gestão administrativa;
- atualização otimista e compensações do fluxo de configurações;
- contexto global de empresa e usuário;
- geração e validação de CSRF;
- configuração e falhas do serviço de e-mail;
- upload, transformação e armazenamento de logos;
- criação da aplicação sem conectar ao banco ou abrir uma porta;
- criação do pool sem conexão implícita, verificação sob demanda e encerramento explícito com dependências falsas;
- ordem e falhas da inicialização, além do encerramento por sinais, com bootstrap falso;
- separação arquitetural entre composição, rotas, controllers e repositórios extraídos;
- fluxo HTTP isolado de login, regeneração da sessão, logout com CSRF e autorização administrativa;
- aprovação administrativa e atualizações de configurações, inclusive multipart e conflito otimista, pelo fluxo HTTP real;
- validação, consumo único e troca de senha pelo fluxo HTTP real com banco falso.

Ainda falta ampliar os testes HTTP aos caminhos administrativos restantes. O teste com banco exige que `mariadbd` e `mariadb-install-db` estejam instalados no ambiente de desenvolvimento ou CI.

## Segurança e limitações conhecidas

- A estrutura de `usuarios` foi confirmada e a migration de recuperação foi aplicada e verificada no banco configurado durante esta implementação, em 14 de julho de 2026. Outros ambientes ainda precisam aplicá-la explicitamente.
- O executor de migrations é deliberadamente administrativo e manual. O reconciliador exclusivo adotou no banco configurado o histórico da migration de recuperação já aplicada, e o `status` final confirmou o registro. A fonte normalizada não possui dados e o provisionamento ainda depende da estratégia de registros fixos.
- Em produção, o bootstrap usa um store MariaDB próprio e valida a tabela `sessoes` antes de abrir a porta. Desenvolvimento usa o store somente quando `SESSION_STORE=mariadb`; instâncias isoladas de teste podem continuar sem store externo.
- O login regenera o identificador da sessão após validar credenciais, cargo e status, sem preservar dados da sessão anterior.
- O logout usa POST com token CSRF e destrói a sessão antes de redirecionar ao login.
- Operações públicas de login, cadastro e recuperação não possuem CSRF ou rate limiting.
- O redirecionamento de alteração de cargo ainda aceita o header `Referer`.
- Listagens não possuem paginação.
- Tailwind, Font Awesome e o placeholder da logo são servidos localmente; o `head` comum está centralizado em `views/partials/head.ejs`.
- O estado atual possui um baseline inicial auditado para revisão e rollback.

## Refatoração incremental

Já concluído:

1. testes de caracterização;
2. extração de CSRF;
3. extração de autenticação e autorização;
4. extração do contexto das views;
5. separação do upload, processamento e armazenamento de logos;
6. extração do serviço de e-mail;
7. separação entre fábrica Express e `app.listen()`;
8. extração de login, cadastro e recuperação para um módulo próprio;
9. extração da gestão administrativa para um módulo próprio;
10. extração das configurações e coordenação de logos para um módulo próprio;
11. regeneração segura da sessão após login válido, com identidade gravada somente na nova sessão;
12. alteração do logout para POST com validação CSRF;
13. remoção da conexão implícita do banco e explicitação do ciclo do pool no bootstrap;
14. testes HTTP isolados de autenticação, sessão, CSRF e autorização;
15. extração do ciclo do processo para `src/bootstrap.js` e do banco para `src/infrastructure/database.js`;
16. substituição dos arquivos JavaScript legados da raiz por `src/server.js` e remoção do bootstrap inseguro de schema e administrador;
17. extração dos controllers, redução das rotas a URL/middlewares e organização dos testes por responsabilidade;
18. agrupamento vertical de rota e controller em `src/modules/<funcionalidade>/`, com testes correspondentes em `tests/modules/`;
19. extração do SQL de autenticação para `src/modules/autenticacao/repository.js`, preservando consultas e comportamento;
20. extração do SQL e do ciclo transacional de gestão de usuários para `src/modules/gestao-usuarios/repository.js`;
21. extração do SQL de configurações para `src/modules/configuracoes/repository.js`, preservando a atualização otimista e as compensações de logo;
22. extração das regras transacionais de alteração de cargo para `src/modules/gestao-usuarios/service.js`, sem dependência de HTTP;
23. testes HTTP isolados de aprovação administrativa e configurações com formulário e multipart;
24. recuperação completa de senha com token seguro, expiração, consumo único e migration reversível;
25. executor explícito de migrations com checksum, histórico, lock, rollback controlado e teste em MariaDB efêmero;
26. reconciliador dedicado e idempotente da migration de recuperação já aplicada, com validação exata do schema e checksum sob lock;
27. runtime fixado em Node 24 e manifesto reprodutível, com `mysql2` e `sharp` atualizados;
28. store persistente de sessão no MariaDB, protegido por migration explícita;
29. assets de interface internalizados e `head` EJS centralizado.

Próximas etapas recomendadas:

1. concluir as decisões comerciais e operacionais pendentes da Fase 0;
2. iniciar a fundação técnica da Fase 1 e preparar os perfis local e online sem duplicar a base de código;
3. fortalecer a segurança dos fluxos públicos;
4. iniciar empresa, vínculos e isolamento multiempresa antes dos módulos operacionais.

O roteiro completo e os critérios de saída de cada fase estão no [Plano do projeto](docs/PLANO-DO-PROJETO.md).

A aplicação da migration de sessões permanece uma etapa operacional explícita e bloqueante para novos ambientes; o ambiente configurado já foi atualizado.

## Manutenção da documentação

A documentação não é atualizada automaticamente quando o código muda. Cada alteração deve revisar, conforme o impacto:

- `README.md`, para uso, instalação e estado visível do projeto;
- `PROJECT_ANALYSIS.md`, para arquitetura, riscos e decisões técnicas;
- `docs/PLANO-DO-PROJETO.md`, quando mudar produto, escopo, regras, decisões, arquitetura ou fases;
- `.env.example`, quando houver nova configuração;
- testes de caracterização, quando um contrato mudar intencionalmente.

Uma automação futura pode verificar links, comandos ou divergências estruturais, mas decisões e riscos ainda exigem revisão humana.

## Contribuição

Antes de modificar o projeto:

1. leia `AGENTS.md`, `PROJECT_ANALYSIS.md` e os documentos de produto relacionados à tarefa;
2. confira o estado do Git;
3. trabalhe em uma alteração pequena;
4. preserve consultas parametrizadas e autorização no backend;
5. execute `npm run check`;
6. revise os arquivos alterados;
7. informe impacto, validações e limitações.

Não inclua credenciais, dados reais, dumps ou backups em commits, issues ou respostas.

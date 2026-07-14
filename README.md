# Sistema Dashboard

Painel administrativo para uma empresa de assistência técnica, desenvolvido com Node.js, Express, EJS e MariaDB/MySQL.

O sistema oferece autenticação, solicitação e aprovação de acesso, gerenciamento de cargos e personalização da identidade da empresa. Existem referências preliminares a clientes, ordens de serviço e chamados, mas esses módulos ainda não estão implementados no runtime.

> **Estado do projeto:** aplicação em desenvolvimento e em refatoração incremental. Os principais fluxos já foram separados em módulos testáveis, preservando as 16 rotas e regras atuais.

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
- Início do fluxo de recuperação de senha, ainda incompleto.

## Tecnologias

- Node.js e CommonJS.
- Express 5 e EJS.
- MariaDB/MySQL com `mysql2`.
- `express-session`.
- bcrypt.
- Nodemailer com Gmail.
- Multer e Sharp para upload e processamento de logos.
- Tailwind CSS e Font Awesome via CDN.
- `node:test` para testes automatizados.

## Arquitetura atual

O projeto continua sendo um monólito Express renderizado no servidor, organizado em módulos funcionais:

```text
src/server.js
   `-- chama src/bootstrap.js
          |
          v
src/bootstrap.js
   |-- compõe banco, e-mail e aplicação
   |-- verifica a conexão explicitamente
   |-- abre a porta 3000
   `-- fecha servidor e pool em SIGINT/SIGTERM
          |
          v
src/app.js
   |-- configura Express, sessão e views
   |-- registra middlewares globais
   |-- compõe as 16 rotas atuais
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
│   │   └── database.js              # Pool e ciclo explícito do banco
│   ├── middlewares/
│   │   ├── autorizacao.js
│   │   ├── contexto-views.js
│   │   ├── csrf.js
│   │   └── upload-logo.js
│   ├── modules/
│   │   ├── autenticacao/            # routes.js, controller.js e repository.js
│   │   ├── configuracoes/            # routes.js, controller.js e repository.js
│   │   ├── gestao-usuarios/          # routes.js, controller.js, service.js e repository.js
│   │   └── navegacao/                # routes.js e controller.js
│   └── services/
│       ├── armazenamento-logo.js
│       ├── email.js
│       └── processamento-logo.js
├── tests/
│   ├── contracts/                   # Arquitetura, rotas e views
│   ├── infrastructure/              # Banco com dependências falsas
│   ├── integration/                 # Aplicação Express isolada
│   ├── middlewares/
│   ├── modules/                     # Rotas e controllers testados por funcionalidade
│   └── services/
├── views/                            # Templates EJS
├── .env.example                     # Nomes das variáveis de ambiente
├── AGENTS.md                        # Regras de trabalho no projeto
└── PROJECT_ANALYSIS.md              # Memória técnica detalhada
```

## Pré-requisitos

- Node.js compatível com as dependências declaradas. A versão oficial do projeto ainda não foi fixada.
- npm.
- MariaDB ou MySQL.
- Credenciais próprias e de privilégio mínimo para o banco.
- Conta SMTP própria, caso o envio de e-mail seja habilitado.

## Instalação

```bash
git clone https://github.com/brunocruzeb/sistema-dashboard.git
cd sistema-dashboard
npm install
```

As dependências usadas pela aplicação estão declaradas em `package.json` e resolvidas em `package-lock.json`.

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
SESSION_SECRET=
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

O runtime usa consultas parametrizadas nas tabelas `usuarios`, `cargos` e `configuracoes`.

`src/infrastructure/database.js` possui exports explícitos para o cliente, verificação e encerramento. `src/bootstrap.js` verifica a conexão antes de abrir a porta e encerra servidor e pool em `SIGINT` ou `SIGTERM`.

Os antigos arquivos da raiz responsáveis pela entrada, pelo banco e pela criação de schema/administrador foram removidos. O projeto não possui atualmente migration, seed ou criação automática de administrador. O bootstrap legado não representava de forma confiável o schema usado pelo runtime e não deve ser reconstruído sem confirmar o banco real.

Antes de executar qualquer DDL ou migration:

- obtenha autorização explícita;
- faça backup;
- confirme o ambiente;
- compare com o schema vigente;
- prepare rollback.

## Execução

Depois de configurar ambiente e banco:

```bash
npm start
```

O comando executa `node src/server.js`. O servidor usa atualmente a porta fixa `3000`; ainda não existe supervisor de produção documentado.

## Rotas principais

| Rota | Finalidade |
|---|---|
| `/login` | Autenticação |
| `/cadastro` | Solicitação de acesso |
| `/esqueci-senha` | Início da recuperação de senha |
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

Estado da suíte em 14 de julho de 2026:

- 114 testes aprovados;
- caracterização das 16 rotas;
- renderização e contratos essenciais das views;
- autenticação e autorização dos middlewares;
- regras de login, incluindo regeneração da sessão, logout com CSRF, cadastro e início da recuperação de senha;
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
- aprovação administrativa e atualizações de configurações, inclusive multipart e conflito otimista, pelo fluxo HTTP real.

Ainda falta ampliar os testes HTTP aos caminhos administrativos restantes, além de integração com banco isolado e validação de migrations.

## Segurança e limitações conhecidas

- O schema real do banco ainda não foi confirmado.
- Não existem migrations versionadas.
- A recuperação de senha não funciona de ponta a ponta.
- O token de recuperação é armazenado diretamente e a resposta permite enumeração de e-mails.
- A sessão ainda usa o `MemoryStore` padrão.
- O login regenera o identificador da sessão após validar credenciais, cargo e status, sem preservar dados da sessão anterior.
- O logout usa POST com token CSRF e destrói a sessão antes de redirecionar ao login.
- Operações públicas de login, cadastro e recuperação não possuem CSRF ou rate limiting.
- O redirecionamento de alteração de cargo ainda aceita o header `Referer`.
- Listagens não possuem paginação.
- O diretório do CSS existente não corresponde ao diretório estático configurado.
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
23. testes HTTP isolados de aprovação administrativa e configurações com formulário e multipart.

Próximas etapas recomendadas:

1. confirmar o schema real e criar migrations antes de completar a recuperação de senha;
2. ampliar os caminhos HTTP administrativos restantes e adicionar integração com banco isolado;
3. reavaliar novos serviços somente quando regras futuras justificarem a camada.

A substituição do `MemoryStore` em produção permanece uma tarefa operacional crítica separada, pois depende da configuração e possivelmente de infraestrutura e dependência próprias.

## Manutenção da documentação

A documentação não é atualizada automaticamente quando o código muda. Cada alteração deve revisar, conforme o impacto:

- `README.md`, para uso, instalação e estado visível do projeto;
- `PROJECT_ANALYSIS.md`, para arquitetura, riscos e decisões técnicas;
- `.env.example`, quando houver nova configuração;
- testes de caracterização, quando um contrato mudar intencionalmente.

Uma automação futura pode verificar links, comandos ou divergências estruturais, mas decisões e riscos ainda exigem revisão humana.

## Contribuição

Antes de modificar o projeto:

1. leia `PROJECT_ANALYSIS.md` e `AGENTS.md`;
2. confira o estado do Git;
3. trabalhe em uma alteração pequena;
4. preserve consultas parametrizadas e autorização no backend;
5. execute `npm run check`;
6. revise os arquivos alterados;
7. informe impacto, validações e limitações.

Não inclua credenciais, dados reais, dumps ou backups em commits, issues ou respostas.

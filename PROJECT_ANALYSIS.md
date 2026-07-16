# PROJECT_ANALYSIS.md

## Finalidade deste documento

Este documento registra o estado técnico do projeto iniciado em 14 de julho de 2026 e atualizado em 16 de julho de 2026 após a modernização do runtime, das sessões e dos assets. Ele deve ser atualizado quando uma mudança alterar arquitetura, contratos, riscos, configuração ou operação.

A análise foi produzida pela leitura do repositório, por testes locais isolados e por consultas autorizadas dos metadados do schema. Nenhum registro de negócio foi lido ou alterado; a única escrita posterior foi a criação do histórico e o registro autorizado da migration já refletida no schema. O servidor de produção não foi iniciado, nenhum e-mail real foi enviado e o bootstrap legado de schema e administrador não foi executado. Informações ainda dependentes de dados ou de outros ambientes são apresentadas como incertezas.

## Resumo executivo

O projeto é um painel administrativo Node.js/Express renderizado no servidor com EJS e persistência em MariaDB/MySQL. Não há PHP nem implementação de WMS.

O runtime implementa parcialmente:

- login e logout;
- cadastro pendente de usuários;
- aprovação, recusa e alteração de cargos;
- proteção básica do último administrador;
- listagem de usuários pendentes e não pendentes;
- configuração de nome, descrição e logo da empresa;
- e-mails de cadastro e aprovação;
- recuperação de senha com token expirável, hash e consumo único;
- dashboard geral ainda sem conteúdo operacional.

Clientes, ordens de serviço e chamados aparecem somente na navegação ou em referências históricas do bootstrap removido. Esses itens não devem ser tratados como módulos funcionais.

O projeto continua sendo um monólito, agora organizado por fluxos verticais:

- `src/server.js` é apenas a entrada mínima do processo;
- `src/bootstrap.js` coordena inicialização e encerramento;
- `src/app.js` monta a aplicação Express e compõe os módulos;
- rotas declaram somente URLs, middlewares e controllers;
- controllers concentram a tradução HTTP e a coordenação dos fluxos;
- os repositórios de autenticação, gestão de usuários e configurações concentram o SQL desses módulos;
- o serviço de gestão de usuários concentra as regras transacionais de alteração de cargo;
- middlewares de segurança e contexto foram extraídos;
- e-mail e fluxo de logos foram isolados;
- a aplicação aceita dependências falsas em testes;
- existem 140 testes automatizados aprovados na suíte padrão e seis testes aprovados na integração com MariaDB efêmero.

O estado atual integra o primeiro baseline auditado do branch `main`, permitindo revisão e rollback das próximas mudanças incrementais.

## Direção de produto registrada em 15 de julho de 2026

Foi aprovado `docs/PLANO-DO-PROJETO.md` como documento único para visão de produto, MVP, decisões, regras, arquitetura e fases, sem alteração do runtime.

A direção planejada preserva a base Node.js/Express/EJS e propõe uma única base de código e MariaDB para a edição local e a online. O ambiente configurado foi confirmado em MariaDB 10.11.14 e teve seu schema registrado sem dados; outros ambientes ainda precisam ser verificados antes de migrations. A separação multiempresa, licença, clientes, equipamentos, chamados, OS e agenda permanecem não implementados no runtime.

O planejamento não autoriza por si só migrations, acesso a banco compartilhado, alterações massivas ou implementação de regra ainda marcada como pendente. O escopo implementado nesta análise continua sendo a fonte de verdade sobre o comportamento atual.

## Estado da refatoração

Etapas concluídas:

1. criação de testes de caracterização para rotas e views;
2. extração da geração e validação de CSRF;
3. extração dos middlewares de autenticação e administrador;
4. extração do contexto global das views com injeção do banco;
5. separação entre recepção multipart, processamento e armazenamento de logos;
6. extração do serviço de e-mail com transporte injetável;
7. separação entre criação da aplicação e abertura da porta;
8. extração de login, cadastro e recuperação para um módulo próprio;
9. extração da gestão administrativa de usuários para um módulo próprio;
10. extração das configurações e coordenação de logos para um módulo próprio;
11. regeneração segura da sessão após login válido, com identidade gravada somente na nova sessão;
12. alteração do logout para POST com validação CSRF;
13. remoção da conexão implícita do banco e explicitação do ciclo do pool no bootstrap;
14. testes HTTP isolados de autenticação, sessão, CSRF e autorização;
15. extração do ciclo do processo para `src/bootstrap.js` e do banco para `src/infrastructure/database.js`;
16. remoção dos arquivos JavaScript legados da raiz e adoção de `src/server.js` como entrada única;
17. extração dos controllers, redução das rotas a mapeamento HTTP e organização dos testes por responsabilidade;
18. agrupamento vertical de rota e controller em `src/modules/<funcionalidade>/`, com testes correspondentes em `tests/modules/`;
19. extração do SQL de autenticação para um repositório próprio, mantendo consultas, parâmetros e comportamento;
20. extração do SQL e do ciclo transacional de gestão de usuários para um repositório próprio;
21. extração do SQL de configurações para um repositório próprio, preservando atualização otimista e compensações de arquivos;
22. extração das regras transacionais de alteração de cargo para um serviço de aplicação independente de HTTP;
23. testes HTTP isolados de aprovação administrativa e configurações, incluindo multipart e conflito otimista;
24. conclusão da recuperação de senha com token armazenado como hash, expiração, uso único e migration reversível.

O runtime possui 18 rotas. As extrações preservaram os contratos existentes; a conclusão da recuperação adicionou duas rotas e substituiu a consulta legada que referenciava colunas inexistentes no schema real.

## Arquitetura atual

```text
Processo Node.js
   |
   v
src/server.js
   `-- chama src/bootstrap.js
          |
          v
src/bootstrap.js
   |-- valida SESSION_SECRET
   |-- compõe database, store MariaDB, e-mail e aplicação
   |-- verifica a conexão explicitamente
   |-- valida a tabela de sessões quando o store MariaDB é exigido
   |-- chama criarApp(...)
   |-- app.listen(3000)
   `-- fecha servidor e pool em SIGINT/SIGTERM
          |
          v
src/app.js
   |-- Express e EJS
   |-- parser de formulário
   |-- header X-Content-Type-Options
   |-- arquivos estáticos
   |-- express-session com store MariaDB injetado em produção
   |-- middlewares globais
   |-- compõe módulos de rotas
   `-- middleware de erro
          |
          |-- modules/         rota e controller por funcionalidade
          |-- middlewares/     políticas HTTP compartilhadas
          |-- services/        e-mail, imagem e armazenamento compartilhados
          |
          |-- MariaDB/MySQL
          |-- Gmail SMTP
          |-- Sharp/Multer
          `-- filesystem local
```

### Separação entre aplicação e processo

`src/app.js` exporta `criarApp()` e não importa a infraestrutura de banco nem chama `listen()`. A fábrica recebe:

- pool ou banco compatível com a API usada;
- estado e função de envio de e-mail;
- segredo e modo da sessão;
- ambiente;
- bcrypt;
- middleware de upload;
- processamento e armazenamento de logos.

Essa fronteira permite criar a aplicação em testes sem banco, rede ou porta aberta. `src/server.js` fornece a entrada mínima, enquanto o bootstrap testável fica em `src/bootstrap.js`.

### Fluxo de uma requisição

1. `express.urlencoded()` interpreta formulários que não são multipart.
2. O header `X-Content-Type-Options: nosniff` é aplicado.
3. `express.static()` procura assets em `<raiz>/public`.
4. `express-session` carrega ou cria a sessão.
5. `garantirCsrfToken` cria token para usuário autenticado quando necessário.
6. O middleware de contexto consulta a configuração da empresa.
7. Se há `usuarioId`, consulta cargo e status atuais.
8. A rota aplica autorização e CSRF específicos e chama o controller.
9. O controller coordena o fluxo com repositório, banco, bcrypt, e-mail ou serviços de logo, conforme o módulo.
10. A resposta renderiza EJS, redireciona ou envia texto/HTML.

### Fluxo de inicialização

`src/server.js` apenas chama a inicialização exportada por `src/bootstrap.js`. O bootstrap valida a configuração de sessão e usa os exports explícitos de `src/infrastructure/database.js`; o cliente padrão é criado de forma lazy, a conexão é verificada e, em produção ou com `SESSION_STORE=mariadb`, a tabela persistente também é validada antes da montagem da aplicação e da abertura da porta 3000. Falhas de verificação impedem o `listen()` e tentam encerrar o pool.

Após iniciar, o bootstrap trata `SIGINT` e `SIGTERM`, fecha primeiro o servidor HTTP e depois o pool. Se o fechamento do servidor falhar, o encerramento do pool ainda é tentado.

Importar apenas `src/app.js` não produz conexão nem abertura de porta.

## Estrutura e responsabilidades

```text
.
|-- package.json
|-- package-lock.json
|-- .env.example
|-- src/
|   |-- server.js
|   |-- app.js
|   |-- bootstrap.js
|   |-- infrastructure/
|   |   `-- database.js
|   |-- middlewares/
|   |   |-- autorizacao.js
|   |   |-- contexto-views.js
|   |   |-- csrf.js
|   |   `-- upload-logo.js
|   |-- modules/
|   |   |-- autenticacao/
|   |   |   |-- controller.js
|   |   |   |-- repository.js
|   |   |   `-- routes.js
|   |   |-- configuracoes/
|   |   |   |-- controller.js
|   |   |   |-- repository.js
|   |   |   `-- routes.js
|   |   |-- gestao-usuarios/
|   |   |   |-- controller.js
|   |   |   |-- repository.js
|   |   |   |-- service.js
|   |   |   `-- routes.js
|   |   `-- navegacao/
|   |       |-- controller.js
|   |       `-- routes.js
|   `-- services/
|       |-- armazenamento-logo.js
|       |-- email.js
|       `-- processamento-logo.js
|-- tests/
|   |-- contracts/
|   |-- infrastructure/
|   |-- integration/
|   |-- middlewares/
|   |-- modules/
|   `-- services/
`-- views/
```

### Arquivos da raiz

- `package.json`: dependências e scripts `test` e `check`.
- `package-lock.json`: versões resolvidas das dependências declaradas.
- `ecosystem.config.js`: configura o processo PM2 em uma instância `fork`, carrega o `.env` pelo Node.js e diferencia os ambientes HTTP atual e de produção com HTTPS.
- `.env.example`: nomes de variáveis, sem valores secretos.
- `.gitignore`: ignora dependências, ambientes, logs, uploads e artefatos sensíveis comuns.
- `README.md`: instruções de uso e estado resumido.
- `AGENTS.md`: regras obrigatórias para alterações assistidas.

### `src/app.js`

Monta e compõe a aplicação:

- configuração Express e sessão;
- middlewares globais de CSRF e contexto das views;
- injeção das dependências nos módulos de rotas;
- tratamento final de erros.

O arquivo não contém mais SQL de autenticação, gestão de usuários ou configurações. Ele permanece como raiz de composição para preservar a criação isolada da aplicação e a ordem global dos middlewares.

### Módulos funcionais

- `modules/autenticacao/`: associa login, cadastro e recuperação ao controller e ao repositório do fluxo.
- `modules/gestao-usuarios/`: associa operações administrativas aos middlewares de administrador e CSRF, usa repositório transacional próprio e delega regras de alteração de cargo a um serviço de aplicação.
- `modules/configuracoes/`: mantém autorização, upload e CSRF na ordem existente antes do controller e usa repositório próprio.
- `modules/navegacao/`: registra raiz, dashboard autenticado e logout com CSRF.

Cada módulo mantém `routes.js` e `controller.js` próximos; os três fluxos persistentes também possuem `repository.js`. As rotas não contêm SQL nem constroem respostas; elas preservam métodos, caminhos e ordem dos middlewares.

### Controllers

- `modules/autenticacao/controller.js`: responde por login, regeneração da sessão, cadastro, solicitação e conclusão da recuperação.
- `modules/gestao-usuarios/controller.js`: coordena listagens, recusa e tradução HTTP da alteração de cargos.
- `modules/configuracoes/controller.js`: valida e coordena atualização otimista e compensação de logos.
- `modules/navegacao/controller.js`: renderiza dashboard, redireciona a raiz e encerra a sessão.

Os controllers recebem dependências por fábrica quando o fluxo precisa de serviço, repositório, bcrypt, e-mail, filesystem ou geração aleatória. Os controllers dos três fluxos persistentes não acessam mais `db` diretamente; continuam responsáveis por HTTP, sessão, mensagens, redirecionamentos e compensações externas. Os controllers permanecem acoplados à API HTTP do Express; serviços e repositórios permanecem independentes de `req` e `res`.

### Repositório de autenticação

`modules/autenticacao/repository.js` concentra a busca parametrizada por e-mail, a gravação e validação do hash do token, a atualização atômica da nova senha, a verificação de duplicidade e a criação com cargo pendente. `token-recuperacao.js` concentra geração, formato e SHA-256 do token. O token apresentado ao usuário não é persistido diretamente.

### Repositório de gestão de usuários

`modules/gestao-usuarios/repository.js` concentra bloqueios, consultas, atualização de cargo, recusa de pendente, listagens e o ciclo de conexão, commit, rollback e liberação. As regras administrativas são coordenadas pelo serviço; validação de entrada, respostas HTTP e envio de e-mail posterior ao commit permanecem no controller.

### Repositório de configurações

`modules/configuracoes/repository.js` concentra a busca do registro fixo `id = 1`, a atualização sem logo e a atualização otimista com comparação dos valores anteriores. Processamento, armazenamento, compensação do novo arquivo e remoção da logo antiga após sucesso permanecem no controller e nos serviços de logo.

### Serviço de gestão de usuários

`modules/gestao-usuarios/service.js` concentra busca e validação transacionais de usuário e cargo, proteção contra alteração do próprio cargo administrativo e proteção do último administrador. O serviço retorna resultados independentes de HTTP; validação de entrada, mensagens, status, sessão, redirecionamento e e-mail posterior ao commit permanecem no controller.

A avaliação não identificou benefício atual em criar serviços para autenticação ou configurações: os fluxos de autenticação já são pequenos e separados, enquanto configurações mantém uma coordenação coesa de processamento e compensação de arquivos. Novos serviços devem surgir somente quando regras futuras justificarem a camada.

### Middlewares

- `autorizacao.js`: exige usuário ativo e implementa administrador como `cargoId === 1`.
- `contexto-views.js`: fornece empresa, identidade do usuário, cargo e status em `res.locals`.
- `csrf.js`: gera token hexadecimal de 64 caracteres e valida com comparação constante.
- `upload-logo.js`: configura Multer em memória e normaliza erros do upload.

### Serviços

- `email.js`: cria transporte Gmail quando `SMTP_USER` e `SMTP_PASS` existem; falhas retornam `false`.
- `processamento-logo.js`: valida, gira, limita a 1024×1024 e recomprime PNG, JPEG ou WebP.
- `armazenamento-logo.js`: grava com `flag: 'wx'`, devolve URL pública e remove somente nomes locais válidos.

### Views

- `login.ejs`: autenticação.
- `cadastro.ejs`: solicitação de acesso.
- `esqueci-senha.ejs`: início da recuperação.
- `resetar-senha.ejs`: validação e formulário de definição da nova senha.
- `aviso.ejs`: confirmação de cadastro.
- `dashboard.ejs`: dashboard geral vazio.
- `configuracoes.ejs`: identidade e upload de logo.
- `gestao-usuarios.ejs`: aprovação e recusa de pendentes.
- `gestao-ativos.ejs`: alteração de cargo.
- partials: sidebar, tabs, tabs de gestão e header.

`public/css/style.css` e o Tailwind compilado são servidos localmente. Font Awesome e o placeholder da logo também foram internalizados, e as nove views principais reutilizam `views/partials/head.ejs`.

## Dependências

Dependências diretas declaradas e instaladas:

- `express` 5;
- `ejs`;
- `mysql2`;
- `bcrypt`;
- `express-session`;
- `nodemailer`;
- `multer`;
- `sharp`.

O manifesto fixa Node 24 e npm 11, contém metadados de pacote privado e é acompanhado por `.nvmrc` e `.node-version`. `mysql2` está na linha 3.23 e `sharp` na linha 0.35.

Em 16 de julho de 2026, a VPS configurada foi atualizada de Node 20.20.2 para Node 24.18.0 pelo repositório NodeSource já adotado. O processo e o daemon PM2 foram confirmados no novo runtime, com `NODE_ENV=production`; o serviço systemd do PM2 permanece ativo e habilitado.

Todas as dependências usadas pelo runtime constam no manifesto e no lockfile.

Módulos nativos relevantes:

- `crypto`;
- `path`;
- `fs/promises`;
- módulos `node:*` usados nos testes.

O frontend possui pipeline local de assets: Tailwind é compilado a partir de `assets/css/tailwind.css`, e o script dedicado copia somente o CSS e as fontes do Font Awesome para `public/vendor`.

## Rotas existentes

| Método | Rota | Proteção | Responsabilidade |
|---|---|---|---|
| GET | `/` | Pública | Redireciona para login |
| GET | `/login` | Pública | Renderiza login |
| POST | `/login` | Pública | Autentica e grava sessão |
| GET | `/esqueci-senha` | Pública | Renderiza solicitação |
| POST | `/esqueci-senha` | Pública | Cria token e tenta enviar e-mail |
| GET | `/redefinir-senha/:token` | Token de recuperação | Valida token e renderiza nova senha |
| POST | `/redefinir-senha` | Token de recuperação | Valida e atualiza a senha, consumindo o token |
| GET | `/cadastro` | Pública | Renderiza cadastro |
| POST | `/cadastro` | Pública | Cria usuário pendente |
| POST | `/admin/alterar-cargo` | Administrador + CSRF | Altera cargo |
| POST | `/admin/aprovar-usuario` | Administrador + CSRF | Aprova pendente |
| POST | `/admin/recusar-usuario` | Administrador + CSRF | Exclui usuário ainda pendente |
| GET | `/gestao-usuarios` | Administrador | Lista pendentes |
| GET | `/gestao-usuarios/ativos` | Administrador | Lista não pendentes |
| GET | `/dashboard` | Autenticado e ativo | Dashboard geral |
| GET | `/configuracoes` | Administrador | Renderiza configurações |
| POST | `/configuracoes/atualizar` | Administrador + multipart + CSRF | Atualiza empresa e logo |
| POST | `/logout` | CSRF | Destrói sessão |

### Links sem rota correspondente

- `/visualizar-clientes`;
- `/cadastrar-cliente`;
- `/listar-os`;
- `/nova-os`;
- `/listar-chamados`;
- `/novo-chamado`;
- `/dashboard-tecnico`;
- `/dashboard-os`;
- `/dashboard-chamados`;
- `/financeiro`.

## Regras de negócio atuais

### Autenticação

- Busca usuário por e-mail.
- Compara senha com bcrypt.
- Bloqueia `cargo_id = 5`.
- Bloqueia `status = 'inativo'`.
- Regenera o identificador da sessão somente após essas validações.
- Salva `usuarioId` e `usuarioNome` somente na nova sessão, sem preservar dados anteriores.
- Em falha de regeneração, não grava a identidade e redireciona para `/login` sem expor detalhes internos.
- Ignora o checkbox “Manter conectado”.

### Cadastro

- Verifica duplicidade de e-mail.
- Gera hash bcrypt com custo 10.
- Insere com `cargo_id = 5`.
- Tenta enviar e-mail, mas não desfaz cadastro se o SMTP falhar.
- Não valida confirmação de senha no servidor.
- Não possui política estruturada de nome, e-mail ou senha.

### Administração de cargos

- Converte e valida IDs inteiros positivos.
- Abre transação e bloqueia usuários administrativos e usuário alvo.
- Confirma existência do usuário e do cargo.
- Impede remover o próprio cargo administrativo.
- Impede remover o último administrador.
- Envia e-mail depois do commit quando pendente é aprovado.
- Redireciona usando `Referer` quando presente.

### Recusa de usuário

Exclui somente quando o ID existe e o usuário ainda possui `cargo_id = 5`.

### Recuperação de senha

- Requer SMTP configurado.
- Gera 32 bytes aleatórios em hexadecimal.
- Persiste somente o SHA-256 do token e uma expiração de uma hora.
- Usa `APP_BASE_URL` ou `http://localhost:3000`.
- Responde de forma idêntica para e-mail existente ou ausente.
- Invalida o token se o envio falhar.
- Exige senha confirmada de 8 a 72 bytes e cria o hash com bcrypt de custo 10.
- Atualiza a senha e limpa token e expiração na mesma consulta condicionada à validade, impedindo reutilização.

### Configurações e logos

- Usa registro fixo `configuracoes.id = 1`.
- Valida nome e descrição por presença/tamanho.
- Upload aceita um arquivo de até 2 MB.
- Sharp aceita PNG, JPEG ou WebP, limita pixels de entrada e dimensão de saída.
- O nome local contém 64 caracteres hexadecimais aleatórios.
- Atualização com nova logo usa comparação otimista dos valores anteriores.
- Em conflito ou falha, tenta remover o novo arquivo.
- Após sucesso, tenta remover a antiga logo somente se ela for local e seguir o formato gerado.

## Banco de dados

### Acesso

`src/infrastructure/database.js` exige `DB_USER`, `DB_PASSWORD` e `DB_NAME`. Host e porta possuem defaults `localhost` e `3306`. O pool possui limite de 10 conexões e fila sem limite.

As credenciais não estão hardcoded no código atual. A conta e seus privilégios dependem do ambiente real e não foram verificados.

Criar o cliente não abre conexão. `src/bootstrap.js` chama a verificação antes do `listen()` e encerra o pool durante o desligamento. Não existe adaptador legado na raiz: os consumidores do runtime recebem o cliente explicitamente pela composição da aplicação.

As consultas de runtime observadas são parametrizadas.

### Tabelas usadas no runtime

- `usuarios`;
- `cargos`;
- `configuracoes`.

### Provisionamento do schema

O bootstrap legado que misturava DDL, seeds e criação de administrador foi removido. Ele divergia das consultas do runtime e não constituía uma fonte confiável do schema.

A tabela `usuarios` foi inspecionada em modo somente leitura em 14 de julho de 2026. Ela não possuía colunas de recuperação, embora a consulta legada referenciasse `reset_token` e `reset_expires`. Após backup, a migration `20260714_001_adiciona_recuperacao_senha.sql` foi aplicada ao banco configurado durante a implementação e foram verificados `reset_token_hash`, `reset_expires_at` e o índice único do hash. Outros ambientes ainda precisam executar a migration explicitamente. Existe rollback correspondente, que não foi executado.

O projeto não possui seeds nem criação automática de administrador. O executor administrativo em `scripts/migrate.js` aplica ou reverte pares versionados, registra checksum e data em `schema_migrations`, recusa histórico divergente e usa lock exclusivo. Ele não é chamado pelo bootstrap. Para o único caso legado conhecido, `scripts/adopt-password-reset-migration.js` adota exclusivamente `20260714_001_adiciona_recuperacao_senha`: exige confirmação com o ID completo e valida checksum fixo, colunas, tipos, nulabilidade, índice único e histórico sob o mesmo lock antes de registrar. O procedimento é idempotente e não reaplica o `ALTER TABLE`. Em 15 de julho de 2026 ele foi executado sob autorização separada; o estado passou de `pendente` para `aplicada`. A definição normalizada e sem dados do ambiente inspecionado está em `schema/20260715_schema_vigente.sql`; o provisionamento funcional ainda depende dos registros fixos e de uma estratégia aprovada para dados iniciais. DDL continua dependendo de backup, revisão do ambiente e autorização explícita.

Em 15 de julho de 2026, a inspeção completa de metadados confirmou oito tabelas de aplicação: `cargos`, `usuarios`, `configuracoes`, `clientes`, `ordens_servico`, `os_anexos`, `os_servicos` e `password_resets`. A reconciliação acrescentou somente a nona tabela administrativa, `schema_migrations`. As cinco estruturas preliminares ou legadas não são consumidas pelo runtime atual e não representam módulos implementados. O inventário e as divergências em relação ao plano estão em `docs/SCHEMA-ATUAL.md`.

A migration `20260715_002_cria_sessoes` define a tabela `sessoes` e seu rollback. Após backup e autorização, ela foi aplicada e validada no banco configurado em 16 de julho de 2026. O bootstrap valida a presença da tabela antes de abrir a porta em produção; aplicação em outros ambientes e qualquer rollback continuam dependendo de backup, confirmação do alvo e autorização explícita.

## Sessões e segurança

### Controles existentes

- `SESSION_SECRET` obrigatório por ambiente.
- `saveUninitialized: false` e `resave: false`.
- cookie `httpOnly`.
- `sameSite: 'lax'`.
- cookie `secure` em produção com `trust proxy = 1`.
- duração de sete dias.
- persistência de sessões no MariaDB em produção, ou em desenvolvimento com `SESSION_STORE=mariadb`.
- bloqueio de usuários pendentes e inativos.
- regeneração do identificador após login válido.
- autorização administrativa no backend.
- CSRF em logout, aprovação, recusa, alteração de cargo e configurações.
- SQL parametrizado.
- EJS escapando saídas feitas com `<%=`.
- header `X-Content-Type-Options: nosniff`.

### Riscos restantes

- Login, cadastro e recuperação não possuem rate limiting.
- Operações públicas mutáveis não possuem CSRF.
- Recuperação permite enumeração de e-mail.
- `Referer` é usado como destino de redirecionamento administrativo.
- Não há Helmet, CSP completa ou política de URLs externas.
- Não há auditoria de ações administrativas.
- Validação server-side é parcial.
- Não há rotação documentada do segredo de sessão; a limpeza de registros expirados ainda precisa de rotina operacional periódica.

Não foram encontrados segredos reais hardcoded no código atual. Isso não comprova que credenciais antigas nunca foram expostas fora do estado disponível; qualquer histórico externo deve ser avaliado separadamente.

## Integrações externas

### Gmail SMTP

O serviço usa Nodemailer com `service: 'gmail'` e autenticação por `SMTP_USER` e `SMTP_PASS`. A senha esperada operacionalmente é uma senha de aplicativo. `SMTP_FROM` é opcional.

Sem usuário e senha completos, o envio fica desativado e a aplicação continua iniciando.

Cadastro e aprovação não falham quando o envio falha. Recuperação retorna indisponibilidade quando o SMTP não está configurado ou não consegue enviar.

### Imagens e filesystem

Multer mantém o arquivo em memória com limites explícitos. Sharp é uma dependência nativa e deve ser validado no sistema operacional de deploy. Logos locais são gravadas em `public/uploads/logos` quando a rota é realmente utilizada.

Banco e filesystem não compartilham transação atômica; o código aplica compensações, mas falhas de processo ainda podem deixar inconsistências.

### Integrações não encontradas

Não há evidência de ERP, pagamentos, emissão fiscal, transportadoras, webhooks, filas, object storage ou observabilidade externa.

## Testes e validação

Scripts disponíveis:

- `npm test`: executa `node --test tests`.
- `npm run check`: valida a sintaxe da entrada, do bootstrap e da infraestrutura de banco e executa a suíte.
- `npm run test:db`: inicia MariaDB temporário sem rede e valida aplicação, concorrência, histórico, rollback e adoção da migration.
- `npm run db:adopt-password-reset -- --confirmar-adocao=<id>`: reconciliação administrativa exclusiva da migration de recuperação já aplicada.
- `npm run db:migrate -- <status|up|down>`: operação administrativa explícita, nunca executada pelo bootstrap.

Estado atual:

- a suíte padrão não exige banco real;
- a integração separada usa somente MariaDB efêmero por socket local;
- nenhum teste envia e-mail;
- testes de logos usam memória ou diretório temporário;
- a fábrica Express é criada sem conexão ou porta aberta;
- a fábrica do cliente de banco usa dependências falsas e não conecta durante a construção.

Cobertura atual:

- mapa das 18 rotas;
- contratos e renderização das views;
- visibilidade administrativa na sidebar;
- autenticação e autorização dos middlewares;
- geração e validação de CSRF;
- contexto de empresa e usuário com banco falso;
- serviço de e-mail com transporter falso;
- limites e erros de multipart;
- PNG, JPEG, WebP, redimensionamento e arquivos inválidos;
- gravação exclusiva e remoção segura de logos;
- separação de `criarApp()` e `app.listen()`;
- regras de login, incluindo ordem e falha da regeneração da sessão, cadastro e recuperação completa com dependências falsas;
- método, token CSRF, destruição da sessão e redirecionamento do logout;
- cadeia HTTP real de parser, cookie, regeneração de sessão, CSRF e autorização com banco falso;
- cadeia HTTP de aprovação administrativa e configurações, incluindo upload multipart e compensação em conflito otimista;
- cadeia HTTP de validação e consumo único do token de recuperação;
- configuração do pool, ausência de conexão implícita, verificação sob demanda, propagação de falha e encerramento explícito;
- ordem do bootstrap, registro de sinais e encerramento seguro diante de falhas do banco ou servidor;
- contrato arquitetural que impede SQL e construção de respostas dentro das rotas;
- contratos e testes dos repositórios que mantêm SQL e ciclo transacional fora dos controllers extraídos;
- contrato e testes do serviço de gestão de usuários independente de HTTP;
- transação, rollback, proteção administrativa e e-mail posterior ao commit;
- validação, update otimista e compensação de arquivos em configurações.
- carregamento ordenado, checksum, histórico e proteções do executor de migrations;
- aplicação concorrente, idempotência e rollback da migration real em MariaDB efêmero.
- adoção válida, schema incompleto ou divergente, histórico prévio, concorrência e checksum alterado no reconciliador dedicado.

Limitações dos testes:

- a cobertura HTTP inclui autenticação, sessão, logout, autorização, aprovação administrativa e caminhos centrais de configurações;
- recusa, listagens e outros erros administrativos ainda são exercitados principalmente em testes isolados;
- os testes HTTP usam banco falso e store isolado em memória; o store MariaDB possui contrato unitário e sua migration é exercitada apenas na integração efêmera;
- o fixture de banco representa somente o mínimo anterior à primeira migration, não o schema inicial completo;
- a integração depende dos binários locais `mariadbd` e `mariadb-install-db`;
- não medem concorrência, carga ou comportamento de produção.

## Acoplamentos e organização restantes

- IDs `1`, `5` e registro de configuração `1` continuam implícitos.
- Views dependem de um conjunto implícito de `res.locals`.
- E-mail ainda é aguardado dentro da requisição.
- Configurações são consultadas em toda requisição que alcança o middleware.
- Cargo e status são consultados em toda requisição autenticada.
- Regras de visibilidade permanecem parcialmente duplicadas nas views.
- Existe executor e uma fonte normalizada do schema; ainda falta definir os dados iniciais indispensáveis. A migration de sessões já foi aplicada no ambiente configurado.

## Duplicação e problemas visuais

- Páginas públicas ainda repetem o shell, card e campos, embora o `head` tenha sido centralizado.
- JavaScript de exibição de senha está repetido.
- Páginas administrativas ainda repetem parte do shell; o carregamento de assets foi centralizado.
- `dashboard.ejs` sobrescreve título recebido e contém texto inconsistente.
- Abas e sidebar incluem destinos sem implementação.

Esses itens devem ser tratados depois que os contratos das rotas principais estiverem protegidos por testes comportamentais.

## Gargalos potenciais

- consulta da empresa por requisição;
- consulta de cargo/status por requisição autenticada;
- envio SMTP síncrono no caminho HTTP;
- bcrypt no processo web;
- listagens sem paginação;
- fila ilimitada no pool;
- ausência de timeouts explícitos;
- limpeza de sessões expiradas ainda sem agendamento automático;
- ausência de métricas e tracing.

O impacto real não pode ser quantificado sem volume, planos de execução, métricas e testes de carga.

## Tratamento de erros e observabilidade

Existe um middleware final de erro, mas o tratamento ainda varia entre controllers:

- redirects silenciosos;
- texto simples;
- HTML com script;
- logs diretos no console;
- captura local de algumas exceções;
- rejeições assíncronas deixadas para Express 5 em outros controllers.

Não há logging estruturado, correlação, métricas, tracing ou auditoria.

## Arquivos críticos

### `src/app.js`

É a raiz de composição da aplicação. Alterações devem preservar a ordem dos middlewares globais, o registro das rotas e as dependências injetadas, sem importar a infraestrutura de banco nem abrir porta.

### Módulos funcionais

Os arquivos `routes.js` em `src/modules/` declaram caminhos, métodos, middlewares e controllers. Mudanças devem preservar a ordem de autorização, upload e CSRF.

### Controllers

Os arquivos `controller.js` em `src/modules/` concentram respostas HTTP e coordenação dos fluxos. Mudanças devem preservar sessões, mensagens, regras, transações e compensações relevantes, salvo alteração comportamental explicitamente aprovada.

### Repositórios

Os arquivos `repository.js` concentram o SQL dos módulos persistentes. O repositório de gestão de usuários também controla o ciclo transacional, enquanto o de configurações preserva a comparação otimista; mudanças devem manter placeholders, locks, `affectedRows`, ordem de commit ou rollback e liberação única da conexão quando aplicável.

### Serviços de aplicação

Arquivos `service.js` devem existir somente para regras coesas que se beneficiem de independência de HTTP. O serviço de gestão de usuários não recebe `req` ou `res` e deve preservar autoproteção administrativa, proteção do último administrador e cancelamento da transação sem atualização.

### `src/server.js`

É a entrada mínima do processo e apenas chama `src/bootstrap.js`.

### `src/bootstrap.js`

Compõe infraestrutura, store de sessões, e-mail e aplicação; verifica o banco e a tabela `sessoes` antes de abrir a porta e coordena o encerramento do servidor e do pool em `SIGINT` e `SIGTERM`.

### `src/infrastructure/database.js`

Configura o pool de forma lazy e expõe criação, verificação e encerramento explícitos. Não deve conter DDL, seeds ou criação de contas.

### `src/infrastructure/session-store.js`

Implementa o contrato do `express-session` sobre SQL parametrizado no MariaDB. A estrutura é criada somente pela migration versionada; o store não executa DDL.

### Middlewares de segurança

`autorizacao.js` e `csrf.js` protegem rotas administrativas. Alterações exigem testes de acesso permitido e negado.

### Serviços de logo

Armazenamento e banco não são atômicos. Manter validação de URL local e compensação de arquivo.

### Views administrativas

Botões e formulários não substituem autorização do backend. Campos CSRF devem ser preservados.

## Dívida técnica priorizada

### Crítica

1. Definir dados iniciais e compatibilidade das tabelas preliminares sem depender de produção.
2. Garantir que novos ambientes apliquem a migration de sessões antes do deploy.

### Alta

1. Adicionar validação estruturada e rate limiting.
2. Restringir redirects a destinos internos.
3. Criar tratamento de erros e logging consistentes.
4. Definir uma rotina operacional de limpeza das sessões expiradas.

### Média

1. Cachear configurações com estratégia clara de invalidação.
2. Paginar listagens.
3. Retirar e-mail do caminho crítico somente com infraestrutura adequada.
4. Consolidar partials e layouts EJS.
5. Resolver links e views órfãs com decisão de produto.
6. Centralizar IDs e limites configuráveis.

### Baixa

1. Remover comentários temporários e carregamentos duplicados.
2. Fixar versão suportada do Node.js.
3. Adicionar lint e formatação.
4. Documentar deploy e rollback reais.

## Próxima evolução recomendada

Manter o monólito modular atual, sem criar camadas vazias nem reescrever a aplicação. O roteiro detalhado passa a ser `docs/PLANO-DO-PROJETO.md`, começando pela Fase 0 de confirmação do ambiente e schema e pela Fase 1 de fundação técnica.

A extração vertical de autenticação, gestão de usuários e configurações foi concluída:

```text
.
|-- src/
|   |-- server.js
|   |-- app.js
|   |-- bootstrap.js
|   |-- infrastructure/
|   |   `-- database.js
|   |-- middlewares/
|   |-- modules/
|   |   |-- autenticacao/
|   |   |   |-- controller.js
|   |   |   |-- repository.js
|   |   |   `-- routes.js
|   |   |-- gestao-usuarios/
|   |   |   |-- controller.js
|   |   |   |-- repository.js
|   |   |   |-- service.js
|   |   |   `-- routes.js
|   |   |-- configuracoes/
|   |   |   |-- controller.js
|   |   |   |-- repository.js
|   |   |   `-- routes.js
|   |   `-- navegacao/
|   |       |-- controller.js
|   |       `-- routes.js
|   `-- services/
`-- views/
```

O acesso SQL dos três fluxos persistentes e o único serviço de aplicação atualmente justificado já foram extraídos. O próximo ciclo deve continuar incrementalmente, sem criar camadas vazias. Prioridades imediatas compatíveis com o novo plano:

1. concluir as decisões comerciais e operacionais pendentes para encerrar formalmente a Fase 0;
2. iniciar a fundação técnica da Fase 1 que não dependa dessas decisões;
3. planejar migrations compatíveis de empresas, vínculos e configuração por empresa;
4. fortalecer validação, rate limiting, erros e logging;
5. manter a aplicação autorizada da migration de sessões como pré-requisito de novos ambientes;
6. preservar as tabelas preliminares até existir plano de compatibilidade e dados;
7. ampliar os caminhos HTTP administrativos restantes durante mudanças focadas;
8. reavaliar novos serviços somente quando regras futuras justificarem a camada.

A regeneração de sessão, a mudança de logout e a recuperação completa foram concluídas em alterações independentes. A migration foi aplicada ao banco configurado durante a implementação e seu histórico foi adotado pelo procedimento dedicado. Outros ambientes continuam dependendo da aplicação explícita da migration ou de reconciliação própria quando comprovadamente estiverem no mesmo estado legado.

A migration de sessões está aplicada no banco configurado; continua sendo pré-requisito operacional em qualquer novo ambiente.

## Como trabalhar sem quebrar funcionalidades

1. Verificar Git antes e depois.
2. Não executar banco, SMTP, bootstrap ou migrations sem autorização.
3. Fazer uma alteração pequena por vez.
4. Preservar métodos, URLs, campos, sessão, `res.locals` e SQL durante extrações.
5. Manter IDs de administrador `1` e pendente `5` até mudança aprovada.
6. Continuar usando placeholders SQL.
7. Não alterar schema sem migration e plano de compatibilidade.
8. Executar `npm run check`.
9. Revisar rotas, permissões e CSRF no diff.
10. Atualizar documentação afetada.
11. Informar limitações que dependam do ambiente real.

## Manutenção da documentação

Não existe geração automática de documentação. Código, `README.md`, `PROJECT_ANALYSIS.md`, `.env.example` e testes podem divergir se não forem revisados juntos.

Responsabilidades:

- `README.md`: instalação, execução, configuração e estado resumido.
- `PROJECT_ANALYSIS.md`: arquitetura, regras, riscos, dívida e decisões.
- `docs/PLANO-DO-PROJETO.md`: visão de negócio, MVP, decisões, regras, arquitetura, fases e critérios de conclusão.
- `.env.example`: contrato de configuração sem segredos.
- testes: contratos executáveis que devem mudar apenas quando o comportamento mudar intencionalmente.

Automação futura pode verificar comandos, links, estrutura e cobertura mínima, mas não substitui revisão humana de regras e riscos.

## Informações ainda desconhecidas

- Dados reais, contagens e valores fixos do banco; somente metadados foram inspecionados.
- Schema e versão de outros ambientes além do banco configurado.
- Índices, constraints ou correções manuais existentes.
- Se o bootstrap legado removido já foi executado em algum ambiente.
- Versão oficial de Node.js em produção.
- Proxy reverso, TLS e topologia de deploy.
- Conta e privilégios reais do banco.
- Existência e qualidade dos backups.
- Volume de usuários e dados.
- Estratégia de logs e monitoramento externa.
- Integrações mantidas fora do repositório.
- Política oficial completa de cargos.
- Preços finais, contrato de suporte, licença e responsabilidade por backup.
- Detalhes técnicos do instalador, atualização e rollback da edição local.

Esses pontos precisam ser confirmados antes de decisões que dependam do ambiente real.

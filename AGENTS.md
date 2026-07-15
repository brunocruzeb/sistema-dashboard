# Objetivo do Projeto

Este projeto é um painel administrativo para uma empresa de assistência técnica. A aplicação gerencia autenticação, cadastro e aprovação de usuários, cargos, configurações da empresa e serve como base para módulos futuros de clientes, chamados e ordens de serviço.

Trate o escopo implementado como a fonte de verdade. Não presuma que o sistema já possui funcionalidades completas de WMS, estoque ou módulos apenas mencionados na interface.

# Como trabalhar neste projeto

- Leia `PROJECT_ANALYSIS.md` antes de iniciar uma tarefa.
- Para trabalho de produto ou novos módulos, leia também `docs/PLANO-DO-PROJETO.md`.
- Diferencie comportamento implementado, decisão adotada, hipótese e pendência. Documentação de futuro não significa que o recurso já existe.
- Compreenda o fluxo completo afetado, incluindo rota, middleware, consulta, sessão e view, antes de modificar código.
- Verifique o estado do Git antes e depois do trabalho e preserve alterações existentes do usuário.
- Faça alterações pequenas, focadas e estritamente relacionadas à solicitação.
- Preserve o comportamento e a compatibilidade com dados, rotas, views e sessões existentes, salvo quando a tarefa pedir mudança explícita.
- Evite refatorações amplas, reorganizações de arquitetura e mudanças de estilo sem solicitação.
- Não corrija problemas adjacentes fora do escopo sem autorização; registre-os como observações quando forem relevantes.
- Explique o motivo das alterações e os impactos esperados.
- Ao concluir, informe os arquivos modificados, as validações executadas e qualquer limitação restante.
- Quando uma informação depender do banco real ou do ambiente de produção, declare a incerteza em vez de assumir.

# Arquivos críticos

- `src/server.js`: entrada mínima do processo; deve apenas iniciar o bootstrap.
- `src/bootstrap.js`: compõe infraestrutura, e-mail, aplicação, abertura da porta e encerramento do processo.
- `src/infrastructure/database.js`: configura o pool e seu ciclo explícito. Não chame a verificação de conexão em testes que não pretendam acessar banco.
- `src/modules/*/routes.js`: deve declarar somente URLs, ordem dos middlewares e controllers.
- `src/modules/*/controller.js`: traduz requisições e respostas HTTP e coordena as dependências do fluxo; preserve contratos e regras existentes durante extrações.
- `src/modules/*/repository.js`: quando existente, concentra SQL e ciclo transacional do módulo; preserve consultas e parâmetros ao alterar a fronteira com o controller.
- `src/modules/*/service.js`: quando existente, concentra regras de aplicação independentes de HTTP; não mova mensagens, redirects ou objetos `req`/`res` para essa camada.
- `package.json` e `package-lock.json`: mantenha-os sincronizados quando uma mudança de dependência for expressamente necessária.
- `views/partials/sidebar.ejs` e `views/partials/tabs.ejs`: contêm navegação e visibilidade baseada em cargos. Alterações visuais não substituem autorização no backend.
- `views/gestao-usuarios.ejs` e `views/gestao-ativos.ejs`: iniciam operações administrativas sobre usuários e cargos; preserve validação e controle de acesso.
- `PROJECT_ANALYSIS.md`: é a memória técnica do projeto. Atualize-o somente quando a tarefa solicitar ou quando houver autorização explícita para registrar uma mudança estrutural relevante.
- `docs/PLANO-DO-PROJETO.md`: registra visão de negócio, MVP, regras, decisões, arquitetura e fases; deve ser consultado antes de implementar novos módulos e atualizado quando uma decisão mudar.

# Banco de dados

- Não conecte, consulte ou altere bancos compartilhados ou de produção sem autorização explícita.
- O bootstrap legado de schema e administrador foi removido por não representar de forma confiável o banco real. Não o reintroduza como substituto de migrations.
- Confirme o schema vigente antes de criar migrations ou mudar consultas e estruturas.
- Mantenha consultas SQL parametrizadas com placeholders. Nunca concatene diretamente entradas do usuário.
- Não altere nomes de tabelas, colunas, constraints, IDs de cargos ou registros fixos sem migration e plano de compatibilidade.
- Prefira migrations versionadas, incrementais e reversíveis para mudanças futuras de schema.
- Não inclua criação de usuários, credenciais ou dados de produção em migrations genéricas.
- Use transações quando uma regra exigir múltiplas gravações atômicas.
- Valide valores de IDs e transições de estado antes de executar `INSERT`, `UPDATE` ou `DELETE`.
- Use uma conta com o menor privilégio necessário; não introduza nova dependência do usuário administrativo do banco.
- Antes de propor otimizações, confirme volume de dados, índices e planos de execução quando essas informações estiverem disponíveis.

# Segurança

- Nunca exponha, copie para documentação, logs ou respostas os segredos existentes no código.
- Não adicione credenciais, tokens, senhas, chaves de sessão, hosts privados ou segredos ao repositório. Use configuração por ambiente.
- Considere credenciais já versionadas como comprometidas e recomende rotação, mas não faça rotação sem autorização.
- Proteja toda rota sensível no backend. Ocultar links ou botões em EJS não constitui autorização.
- Preserve a regra atual de administrador como `cargo_id === 1` e de pendente como `cargo_id === 5` até que uma mudança aprovada defina outra política.
- Ao modificar login, considere status do usuário, cargo pendente, rate limiting, regeneração da sessão e mensagens que evitem enumeração de contas.
- Ao modificar sessões, considere cookies `secure`, `httpOnly`, `sameSite`, expiração e armazenamento persistente compatível com produção.
- Ao modificar cargos, valide usuário e cargo, impeça escalada indevida de privilégio e proteja o último administrador.
- Valide, normalize e limite toda entrada recebida por body, query, params e headers.
- Aplique proteção CSRF a operações que alteram estado.
- Mantenha senhas protegidas com algoritmo apropriado e nunca registre senha em texto puro.
- Tokens de recuperação devem ser imprevisíveis, expiráveis, de uso único e armazenados de forma segura.
- Não confie diretamente em `Referer`, URLs ou destinos fornecidos pelo cliente para redirecionamentos.
- Evite revelar erros internos, SQL, caminhos, credenciais ou detalhes de infraestrutura ao usuário final.

# Convenções

- Use Node.js e Express no backend; não introduza PHP ou outro framework sem solicitação explícita.
- Mantenha CommonJS com `require` e `module.exports` enquanto não houver uma migração arquitetural aprovada.
- Use `async/await` para operações assíncronas e trate erros de maneira consistente.
- Preserve `camelCase` para funções e variáveis JavaScript.
- Preserve `snake_case` para tabelas e colunas SQL.
- Use nomes de rotas em português e kebab-case, seguindo o padrão atual.
- Use EJS para renderização no servidor e saída escapada por padrão.
- Reutilize partials quando isso reduzir duplicação sem ampliar desnecessariamente o escopo.
- Mantenha SQL parametrizado e isole regras novas em funções pequenas quando possível.
- Não introduza IDs, URLs, portas ou configurações mágicas; centralize valores configuráveis de forma compatível com o projeto.
- Escreva comentários somente quando explicarem intenção, regra ou risco não evidente. Remova marcadores temporários antes de concluir.
- Preserve a linguagem predominante em português para rotas, mensagens e regras de domínio.
- Mantenha o manifesto e o lockfile coerentes e evite dependências para tarefas que possam ser resolvidas com recursos já disponíveis.

# Restrições

- Não execute comandos destrutivos, scripts de bootstrap, migrations ou seeds sem autorização explícita.
- Não altere schema, dados ou configuração do banco sem autorização.
- Não inicie serviços ou publique a aplicação quando a tarefa for apenas de análise ou edição.
- Não assuma que links, views, tabelas preliminares ou comentários representam funcionalidades implementadas.
- Não invente requisitos de WMS, clientes, chamados, ordens de serviço ou permissões ausentes.
- Não remova código, rotas, campos ou templates sem entender seus consumidores e confirmar que a remoção pertence ao escopo.
- Não faça alterações massivas, renomeações globais ou reorganizações de diretório sem solicitação.
- Não instale nem crie dependências desnecessárias.
- Não altere arquivos fora do escopo e não sobrescreva trabalho do usuário.
- Não use visibilidade da interface como substituto para controles de acesso no servidor.
- Não trate a ausência de testes como permissão para ignorar validação; faça verificações proporcionais ao risco.
- Não publique, envie e-mails reais ou acione integrações externas sem autorização explícita.

# Fluxo de trabalho

Antes e durante qualquer alteração:

1. Entenda a solicitação, o resultado esperado, as restrições e o que está fora do escopo.
2. Consulte o registro de decisões e não implemente uma regra marcada como pendente sem validação.
3. Localize os arquivos, rotas, views, consultas, regras e integrações envolvidos.
4. Explique de forma breve o plano e os riscos relevantes antes de editar.
5. Implemente a menor mudança completa capaz de atender à tarefa.
6. Valide sintaxe, comportamento, segurança e compatibilidade em proporção ao risco, sem acionar banco ou serviços externos sem autorização.
7. Revise o diff e confirme que somente arquivos necessários foram alterados.
8. Atualize os documentos afetados sem apresentar planejamento como funcionalidade entregue.
9. Resuma o resultado, liste os arquivos modificados, informe as validações executadas e destaque o que não pôde ser confirmado.

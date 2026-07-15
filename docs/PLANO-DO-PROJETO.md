# Plano do projeto

## Objetivo

Este é o documento único de produto e desenvolvimento. Ele reúne visão de negócio, escopo do MVP, decisões vigentes, regras operacionais, arquitetura e fases de implementação.

O estado real do runtime, contratos e riscos existentes continua documentado em `PROJECT_ANALYSIS.md`.

O sistema existente ainda oferece autenticação, aprovação de usuários, cargos e configuração básica. Clientes, equipamentos, chamados, ordens de serviço, agenda, licença e multiempresa são planejamento e não devem ser apresentados como funcionalidades prontas.

## Como ler

- Para entender e explicar o produto, leia da Visão do produto até o Critério de aceite do MVP.
- Para programar, continue pela Decisão arquitetural principal e pelas Fases de implementação.
- Para saber o que já existe de verdade no código, consulte `PROJECT_ANALYSIS.md`.

## Visão do produto

Um sistema simples para organizar o atendimento de uma assistência técnica, desde o cadastro do cliente até a entrega do equipamento ou a conclusão do serviço.

O produto substituirá controles espalhados em papel, planilhas, cadernos e conversas:

```text
Cliente
   -> equipamento ou local do serviço
      -> chamado
         -> ordem de serviço, quando necessária
            -> conclusão e entrega
```

O primeiro perfil de referência será uma assistência pequena de informática, celulares ou eletrônicos, com atendimento principal no balcão e visitas ocasionais. O objetivo não é criar um ERP completo, e sim permitir que o usuário encontre o histórico e execute as ações principais com poucas telas e poucos cliques.

## Estratégia do produto

- manter o mesmo núcleo nas versões local e online;
- validar comercialmente a versão online primeiro, porque o projeto já opera como aplicação web hospedada e esse formato facilita correções e acesso móvel;
- preparar a edição local na mesma arquitetura e empacotá-la após estabilizar o fluxo principal;
- usar MariaDB nos dois formatos;
- manter o modo temporariamente offline da versão online fora do MVP;
- oferecer a edição local como aplicação web instalada, sem criar outro sistema ou aplicativo nativo.

## Escopo do MVP

### Incluído

- empresa, usuários, vínculos, perfis básicos, licença e impressão;
- clientes PF e PJ;
- equipamentos e histórico;
- chamados, atribuição, estados e histórico;
- OS manual ou originada de chamado;
- catálogo simples de produtos e serviços, sem estoque;
- valores informativos, sem caixa ou contas a receber;
- agenda básica de visitas;
- fotos de entrada e anexos;
- dashboard e relatórios operacionais;
- backup e restauração;
- interface responsiva para computador e celular.

### Fora do MVP

- emissão fiscal e contabilidade;
- estoque avançado, compras e inventário;
- financeiro completo, integração bancária e conciliação;
- aplicativo nativo;
- sincronização offline da edição online;
- inteligência artificial e automações complexas;
- WhatsApp automatizado;
- múltiplas filiais avançadas;
- assinatura digital;
- relatórios financeiros ou gerenciais avançados.

## Decisões vigentes do MVP

| Tema | Decisão |
|---|---|
| Cliente de referência | Assistência pequena, com balcão e visitas ocasionais. |
| Primeiro piloto | Online; edição local depois da estabilização. |
| Banco | MariaDB em local e online. |
| Equipamento | Opcional no chamado e na OS. |
| Técnico | Usuário com perfil Técnico, sem cadastro separado no MVP. |
| Chamado e OS | No máximo uma OS por chamado; OS manual também é permitida. |
| Agenda | Agenda básica de visitas incluída. |
| Arquivos | Fotos e anexos incluídos; assinatura permanece manual. |
| Usuários | Plano básico com até dois usuários ativos; sem limite por navegador. |
| Dispositivos | Online acessível externamente; local acessível no computador principal e na LAN. |
| Catálogo | Produtos e serviços básicos sem controle de estoque. |
| Pagamento | Informação na OS, sem representar caixa ou conta a receber. |
| Unidade e filial | Empresa é o limite de dados e licença; unidades e filiais ficam para o futuro. |
| Plataforma local | Windows 11 de 64 bits inicialmente. |

## Regras operacionais

### Clientes e endereços

- CPF e CNPJ são opcionais;
- quando informados, devem ser válidos e únicos dentro da empresa;
- o MVP possui um endereço principal por cliente;
- a visita guarda uma cópia do endereço usado, preservando o histórico se o cadastro mudar;
- a consulta de CNPJ é opcional e nunca impede o cadastro manual sem internet.

### Equipamentos e credenciais

- o equipamento sempre pertence a um cliente e a uma empresa;
- chamado e OS podem existir sem equipamento para suportar instalações e serviços externos;
- senha ou padrão de desbloqueio não é mantido permanentemente no equipamento;
- quando necessário, o atendimento guarda credencial temporária com autorização do cliente, criptografia, acesso restrito e auditoria;
- a credencial é apagada na entrega da OS ou no fechamento do chamado.

### Chamados

Cliente e problema relatado são obrigatórios. Equipamento e técnico podem ser definidos depois da abertura. A prioridade padrão é Normal e a origem padrão é Manual.

Status:

- **Aberto:** registrado e ainda não iniciado;
- **Em atendimento:** trabalho em andamento;
- **Aguardando cliente:** depende de resposta ou autorização;
- **Aguardando peça:** depende de material;
- **Em visita:** atendimento externo;
- **Resolvido:** serviço concluído, aguardando confirmação;
- **Fechado:** atendimento encerrado;
- **Cancelado:** encerrado sem conclusão.

O fluxo normal é `Aberto -> Em atendimento -> Resolvido -> Fechado`. Estados de espera ou visita podem aparecer durante o atendimento. Resolvido pode voltar para Em atendimento com justificativa. Fechado e Cancelado são finais, e cancelamento exige justificativa.

### Ordens de serviço

- uma OS pode ser criada manualmente ou a partir de um chamado;
- a conversão reaproveita os dados e é transacional, protegida contra duplicidade;
- o chamado permanece Em atendimento enquanto a OS está aberta;
- a entrega da OS marca o chamado como Resolvido;
- o cancelamento da OS devolve o chamado para Em atendimento.

Status:

- **Aberta**;
- **Em diagnóstico**;
- **Aguardando aprovação**;
- **Aprovada**;
- **Em manutenção**;
- **Aguardando peça**;
- **Pronta**;
- **Entregue**;
- **Cancelada**.

O fluxo normal é `Aberta -> Em diagnóstico -> Aguardando aprovação -> Aprovada -> Em manutenção -> Pronta -> Entregue`. Quando não houver aprovação, Em diagnóstico pode seguir diretamente para Em manutenção. Aguardando peça pode ocorrer durante diagnóstico ou manutenção. Uma OS Pronta pode voltar para Em manutenção antes da entrega. Entregue e Cancelada são finais.

Toda transição registra usuário, data, estado anterior e estado novo. Cancelamento exige justificativa. Para marcar a OS como Pronta, deve existir diagnóstico ou descrição do serviço. Valores podem ser zero em garantia, cortesia ou diagnóstico sem cobrança.

### Valores e catálogo

- produtos e serviços são itens diferenciados por tipo;
- cada item preserva descrição, quantidade e valor unitário usados naquela OS;
- o servidor calcula subtotal, desconto monetário e total;
- o total nunca pode ser negativo;
- forma de pagamento e indicação de pagamento são apenas informações operacionais.

### Agenda

- data e horário;
- cliente e endereço;
- técnico responsável;
- vínculo opcional com chamado ou OS;
- observações;
- visualização diária e semanal;
- sem roteirização, recorrência complexa ou integração com calendários externos no MVP.

### Fotos, anexos e assinatura

- até dez imagens por equipamento, chamado ou OS;
- entrada PNG, JPEG ou WebP de até 10 MB;
- recompressão para no máximo 2 MB e 1600 x 1600 pixels;
- retenção junto ao histórico;
- exclusão administrativa autorizada e auditada;
- assinatura em papel no MVP, com captura digital somente depois do piloto.

### Impressão da OS

A impressão contém empresa e logo, número da OS, status, datas, cliente, contato, equipamento quando houver, defeito, diagnóstico, serviços, itens, valores, técnico, prazo, observações e espaços para assinaturas manuais. Chamados e OS possuem numeração sequencial própria por empresa, independente do ID interno.

### Perfis

- **Administrador:** usuários, configurações, licença e operação completa dos módulos contratados;
- **Gerente:** operação, distribuição de atendimentos e relatórios, sem administrar licença ou segurança;
- **Atendente:** clientes, equipamentos, chamados e agenda;
- **Técnico:** atendimentos atribuídos, diagnóstico, OS e visitas;
- **Consulta:** visualização permitida;
- **Pendente:** estado do vínculo, não perfil profissional;
- **Financeiro:** somente quando existir o módulo financeiro.

### Licença e acesso

- licença pertence à empresa;
- permissão pertence ao vínculo do usuário com a empresa;
- um usuário pode participar de várias empresas com perfis diferentes;
- versão local tem uso permanente, com suporte e atualização separados;
- licença local pertence a uma instalação principal e pode ser transferida por reemissão;
- versão online tem mensalidade, sete dias de tolerância e depois modo somente leitura;
- expiração nunca exclui dados e preserva consulta e exportação;
- módulos e limites são verificados no backend.

### Backup

- local: diário, sete cópias diárias, quatro semanais e alerta depois de 48 horas sem sucesso;
- o cliente mantém cópia fora do disco principal, salvo serviço adicional contratado;
- online: backup diário fora do servidor, retenção de 30 dias e teste trimestral de restauração.

### Dashboard e relatórios

O dashboard mostra chamados por status e técnico, OS prontas, visitas e serviços concluídos no dia. Os relatórios iniciais cobrem chamados, OS, serviços, histórico de cliente/equipamento e valores operacionais de OS. Valores de OS não são apresentados como caixa recebido.

## Critério de aceite do MVP

O MVP estará funcional quando um usuário autorizado conseguir entrar na empresa correta, cadastrar cliente, usar equipamento opcional, abrir e atribuir chamado, registrar histórico, transformar em OS, incluir diagnóstico e valores, concluir, entregar, imprimir, consultar agenda e relatórios e demonstrar backup e restauração em teste.

Preços finais, textos jurídicos, identidade visual definitiva da impressão e nomes comerciais dos planos devem ser concluídos antes da venda, mas não bloqueiam o desenvolvimento do fluxo principal.

## Decisão arquitetural principal

Manter um monólito modular Node.js/Express com EJS e uma única base de código. A versão local e a online serão perfis de implantação do mesmo produto, com diferenças concentradas na composição da infraestrutura.

```text
                        Código compartilhado
                                |
             +------------------+------------------+
             |                                     |
        Perfil local                          Perfil online
     banco por instalação                banco multiempresa
      arquivos no disco                 armazenamento remoto
      sessão persistente                 sessão persistente
    licença assinada local                licença central
             |                                     |
             +---------- mesmos módulos -----------+
```

Não estão aprovados microserviços, uma SPA completa, Electron ou um segundo backend.

## Glossário curto

- **Monólito modular:** uma aplicação implantada como uma unidade, mas organizada internamente por módulos de negócio.
- **Multiempresa:** várias empresas usam o sistema sem que uma consiga acessar os dados da outra.
- **Repository:** arquivo responsável pelas consultas SQL de um módulo.
- **Migration:** alteração versionada e revisável da estrutura do banco.
- **Store de sessão:** local persistente onde o servidor mantém as sessões autenticadas.
- **Idempotência:** proteção para repetir uma solicitação sem criar o mesmo resultado duas vezes.
- **Armazenamento de objetos:** serviço externo próprio para guardar arquivos na versão online.
- **Progressive enhancement:** páginas funcionam pelo servidor e o JavaScript apenas melhora a experiência.

## Princípios

- continuar a evolução incremental da arquitetura atual;
- preservar CommonJS, Express e EJS até decisão explícita de migração;
- criar módulos por capacidade de negócio, sem camadas vazias;
- manter regras de aplicação independentes de HTTP quando houver complexidade real;
- concentrar SQL nos repositories;
- injetar infraestrutura pelo bootstrap;
- tratar empresa, autorização e licença no backend;
- manter o perfil local capaz de operar sem rede externa;
- preparar migração local para online, sem implementar sincronização contínua no MVP;
- não misturar funcionalidades futuras com o escopo entregue.

## Perfis de implantação

### Compartilhado

- módulos e regras de negócio;
- rotas e controllers;
- views responsivas;
- schema e migrations;
- validação, autorização e auditoria;
- contratos de armazenamento, sessão, e-mail, licença e relógio;
- suite de testes.

### Local

- Windows 11 de 64 bits como primeira plataforma oficialmente suportada;
- processo web instalado no computador principal;
- acesso por navegador e, quando habilitado, pela rede local;
- uma instância de banco por cliente;
- arquivos em diretório administrado pela aplicação;
- store de sessão persistente no próprio ambiente;
- licença verificada por assinatura digital;
- e-mail e consulta de CNPJ opcionais;
- backup manual e automático;
- assets totalmente locais.

### Online

- processo web hospedado;
- banco compartilhado com separação por `empresa_id`;
- armazenamento de arquivos externo;
- store de sessão compatível com múltiplas instâncias;
- e-mail e demais integrações configuradas por ambiente;
- licença centralizada com cache e auditoria;
- TLS, backups externos e observabilidade.

## Banco de dados

### Direção para o MVP

Usar MariaDB nos dois perfis. O runtime atual já usa `mysql2` e SQL compatível com esse banco, portanto a decisão reduz migração, testes duplicados e diferenças entre local e online.

PostgreSQL não será introduzido no MVP. Uma troca futura exigirá decisão arquitetural própria, migration completa e adoção nos dois perfis; não será mantido um dialeto por edição.

### Requisitos antes de novas tabelas

1. confirmar versão do MariaDB, schema, índices e constraints do ambiente vigente;
2. definir uma fonte completa do schema inicial;
3. escolher executor de migrations e tabela de histórico;
4. criar banco isolado para integração;
5. documentar backup e rollback;
6. nunca executar migrations automaticamente no bootstrap web.

### Modelo planejado

#### Identidade e empresa

- `usuarios`: identidade global e autenticação;
- `empresas`: titular dos dados e da licença;
- `usuarios_empresas`: vínculo, perfil e status;
- `perfis`;
- `permissoes`;
- `perfil_permissoes`.

O `cargo_id` global atual deverá ser migrado de forma compatível. Até essa migration ser planejada, administrador continua sendo `cargo_id = 1` e pendente continua sendo `cargo_id = 5`.

#### Licença

- `planos`;
- `modulos`;
- `plano_modulos`;
- `licencas`;
- limites efetivos, como número de usuários.

Não é necessário persistir preços comerciais no banco operacional enquanto eles não forem definitivos. O sistema precisa conhecer códigos estáveis de módulos e limites, não textos promocionais.

#### Operação

- `clientes`;
- endereço principal do cliente e cópia histórica no compromisso;
- `equipamentos`;
- `chamados`;
- `chamado_historico`;
- `ordens_servico`;
- `ordem_servico_itens`;
- `ordem_servico_historico`;
- `itens_catalogo`;
- `compromissos_agenda`;
- `arquivos`;
- `auditoria`.

### Regras para tabelas empresariais

- possuir `empresa_id` obrigatório;
- usar índices iniciados por `empresa_id` nas consultas principais;
- considerar a empresa em chaves únicas;
- impedir relacionamento entre registros de empresas diferentes;
- armazenar valores monetários em tipo decimal;
- registrar criação, atualização e autor quando aplicável;
- manter histórico para transições importantes;
- definir exclusão lógica ou inativação por entidade, sem adotar uma regra genérica indiscriminada;
- prever identificador imutável utilizável na migração local para online.

O acesso a dados empresariais deve receber `empresaId` explicitamente. Não criar método genérico capaz de buscar um registro empresarial somente pelo `id`.

## Contexto de empresa

Após autenticar:

1. buscar vínculos ativos do usuário;
2. se não houver vínculo, negar acesso operacional;
3. se houver um, selecioná-lo;
4. se houver vários, exibir seleção;
5. gravar apenas o identificador da empresa atual na sessão;
6. revalidar usuário, vínculo, perfil e licença em requisições protegidas;
7. permitir troca para outra empresa em que o usuário possua vínculo ativo.

O middleware de contexto deverá fornecer uma estrutura explícita, por exemplo identidade, empresa atual, vínculo, permissões e módulos. Views podem usar esse contexto para apresentação, mas a autorização deve ser repetida no backend da operação.

## Módulos planejados

### Empresas e configurações

- substituir o singleton `configuracoes.id = 1` por configuração vinculada à empresa;
- manter identidade, logo e impressão;
- preservar armazenamento e compensação segura de arquivos;
- proteger alteração por permissão e licença.

### Membros e permissões

- convite ou cadastro dentro da empresa;
- aprovação, inativação e troca de perfil por vínculo;
- proteção do último administrador da empresa;
- limites de usuários por licença;
- auditoria das alterações.

O cadastro público atual não deve ser removido até existir uma migration funcional e de dados para o novo fluxo.

### Clientes

- PF e PJ em um modelo validado;
- documento normalizado quando informado;
- pesquisa e paginação;
- endereço e contatos;
- inativação em vez de remoção quando houver histórico;
- consulta de CNPJ como integração opcional e tolerante a falhas;
- CPF/CNPJ opcional, validado e único por empresa quando informado;
- um endereço principal no MVP e endereço copiado no compromisso para preservar o histórico.

### Equipamentos

- sempre pertencem a uma empresa e a um cliente;
- identificação e estado de entrada;
- histórico obtido pelos relacionamentos com chamados e OS;
- credencial temporária vinculada ao atendimento, nunca mantida permanentemente no equipamento;
- criptografia, acesso restrito, auditoria e remoção automática da credencial ao encerrar o atendimento;
- fotos por meio do módulo de arquivos.

### Chamados

- criação, edição, atribuição, estado e prioridade;
- histórico de transições em que novos eventos são acrescentados sem apagar os anteriores;
- anexos opcionais;
- validação de técnico pertencente à mesma empresa;
- máquina de estados registrada na seção Regras operacionais deste documento;
- paginação, filtros e indicadores.

### Ordens de serviço

- criação manual ou conversão transacional de chamado;
- uma OS por chamado no MVP, protegida por constraint e idempotência;
- diagnóstico, execução, datas e estados;
- itens com descrição, quantidade, valor unitário e desconto preservados como fotografia histórica;
- cálculo total no servidor;
- impressão sem dependência de recursos externos;
- histórico das transições.

A impressão seguirá o conteúdo mínimo definido na visão do produto. Chamados e OS terão numeração sequencial própria por empresa, protegida contra duplicidade. Entregue e Cancelada serão estados finais.

### Agenda

- agenda básica incluída no MVP;
- compromisso associado a técnico e endereço;
- vínculos opcionais com chamado ou OS;
- validação de empresa em todos os relacionamentos;
- visualização diária e semanal, sem integrações externas ou roteirização.

### Arquivos

- metadados no banco;
- conteúdo no filesystem local ou object storage online;
- caminho ou chave com prefixo por empresa;
- até dez imagens por equipamento, chamado ou OS;
- entrada PNG, JPEG ou WebP de até 10 MB, recomprimida para no máximo 2 MB e 1600 x 1600 pixels;
- hash para integridade;
- autorização no download;
- retenção junto ao histórico e exclusão administrativa auditada;
- assinatura digital separada dos anexos comuns quando implementada.

### Dashboard e relatórios

- chamados por status e técnico;
- OS prontas aguardando entrega;
- visitas agendadas;
- serviços concluídos no dia;
- relatórios por período de chamados, OS e serviços;
- histórico de cliente e equipamento;
- valores de OS apresentados como informação operacional, sem representar caixa recebido.

### Auditoria

Registrar ações relevantes, sem gravar senhas, tokens ou conteúdo sensível:

- login e falhas relevantes;
- troca de empresa;
- alteração de perfil e licença;
- visualização de credencial de equipamento, se existir;
- transições de chamado e OS;
- exclusão, cancelamento e restauração;
- backup e restauração administrativos.

## API e camada web

EJS continuará sendo a interface principal do MVP. Uma API JSON será adicionada apenas quando trouxer benefício real para busca, atualização parcial, futura PWA ou integração.

Diretrizes:

- prefixo `/api/v1` para JSON;
- controllers HTML e API compartilham services, não respostas HTTP;
- rotas empresariais tornam o contexto explícito;
- vínculo com a empresa é validado mesmo que o `empresaId` venha da sessão ou URL;
- validação de `body`, `query`, `params` e headers;
- paginação e limites máximos;
- erros JSON padronizados;
- proteção contra submissão duplicada em conversões e operações financeiras futuras;
- autenticação por sessão e CSRF para a interface web;
- tokens próprios somente quando integrações externas forem aprovadas.

## Frontend

- manter EJS responsivo;
- consolidar shell, partials e componentes gradualmente;
- usar progressive enhancement;
- criar seletor de empresa visível;
- privilegiar ficha única do cliente e ações rápidas;
- diferenciar status por texto e cor, sem depender somente de cor;
- oferecer busca, filtros, paginação e estados vazios;
- criar CSS de impressão versionado;
- hospedar CSS, JavaScript, ícones, fontes e imagens localmente;
- não apresentar módulos futuros como se estivessem disponíveis;
- validar uso em teclado, celular e leitores de tela nas jornadas principais.

## Segurança

### Fundação

- store de sessão persistente;
- cookies `secure`, `httpOnly` e `sameSite` conforme ambiente;
- regeneração e revogação de sessão;
- CSRF em mutações baseadas em cookie;
- rate limiting em autenticação, cadastro e recuperação;
- validação centralizada e limites de entrada;
- redirects internos permitidos por lista;
- headers de segurança e CSP;
- erros sem detalhes internos;
- logs estruturados e sem dados pessoais desnecessários.

### Multiempresa

- autorização e licenciamento no backend;
- empresa obrigatória no repository;
- constraints e testes contra referências cruzadas;
- arquivos isolados por empresa;
- testes negativos sistemáticos entre empresa A e B;
- nenhum cache sem empresa na chave.

### Dados sensíveis

- senhas de usuários sempre protegidas por hash apropriado;
- tokens imprevisíveis, expirados e de uso único;
- credencial de equipamento, se aprovada, com criptografia de campo e auditoria;
- política de retenção para fotos, assinatura, CPF e CNPJ;
- backups protegidos e acesso de menor privilégio;
- requisitos de LGPD definidos antes do piloto com dados reais.

## Licenciamento

Criar um serviço de aplicação único para responder:

- licença está ativa?
- módulo está liberado?
- limite foi atingido?
- qual comportamento é permitido em tolerância ou somente leitura?

### Local

- licença assinada com chave privada mantida fora da instalação;
- aplicação contém apenas chave pública de verificação;
- uso, suporte e atualização representados separadamente;
- nenhuma dependência de consulta online para iniciar o trabalho;
- uma instalação principal identificada na licença e transferência por reemissão controlada.

### Online

- estado centralizado por empresa;
- cache curto com invalidação;
- sete dias de tolerância e posterior modo somente leitura;
- expiração nunca exclui dados;
- exportação continua disponível conforme contrato.

## Backup e operação

### Local

- backup manual;
- rotina automática diária;
- arquivo contendo banco e metadados dos arquivos necessários;
- retenção de sete cópias diárias e quatro semanais;
- cópia em destino diferente do disco principal quando configurada;
- alerta depois de 48 horas sem backup bem-sucedido;
- restauração guiada e testada;
- atualização com backup anterior e plano de rollback.

### Online

- backup diário fora do servidor principal;
- retenção de 30 dias;
- criptografia e controle de acesso;
- teste trimestral de restauração;
- logs, métricas de saúde e alertas;
- procedimento de incidente e rollback.

O procedimento técnico ainda deverá definir perda máxima aceitável e tempo máximo de recuperação antes de produção.

## Estratégia de testes

### Unitários

- validação e normalização;
- permissões e licenças;
- máquinas de estado;
- cálculo da OS;
- conversão de chamado;
- regras de limites.

### Integração com banco isolado

- migrations e rollback;
- constraints;
- transações e concorrência;
- isolamento entre empresas;
- paginação e pesquisas;
- migração de dados atuais.

### HTTP e contratos

- autenticação, sessão e CSRF;
- seleção e troca de empresa;
- perfil e licença;
- uploads;
- respostas HTML e JSON;
- rotas e contratos arquiteturais.

### Ponta a ponta

- cliente -> equipamento opcional -> chamado -> OS -> impressão;
- criação manual de OS;
- cancelamento e conclusão;
- usuário com duas empresas;
- tentativa de acesso cruzado;
- licença sem módulo ou limite esgotado.

### Perfis de implantação

- edição local com acesso externo bloqueado;
- edição online com empresas compartilhando a infraestrutura;
- contrato comum dos dois armazenamentos;
- licença local válida, inválida e alterada;
- backup e restauração;
- migração assistida local para online.

## Fases de implementação

Cada fase termina com testes, revisão do diff, documentação e demonstração do resultado. Nenhuma fase autoriza acesso a banco compartilhado ou produção.

### Fase 0 — Confirmar ambiente e preparar o schema

- confirmar a versão do MariaDB e inspecionar o schema real com autorização;
- revisar as decisões de produto já adotadas e registrar qualquer exceção necessária;
- confirmar preços, contratos e requisitos operacionais do Windows 11;
- registrar decisões arquiteturais;
- definir executor e histórico de migrations.

Saída: decisões bloqueantes aprovadas e plano de migration revisável.

Estado técnico em 15 de julho de 2026: o executor explícito, a tabela de histórico, o checksum, o lock concorrente, o rollback controlado e os testes em MariaDB efêmero foram implementados. O schema do ambiente configurado foi inspecionado somente por metadados e registrado em fonte normalizada sem dados. O reconciliador dedicado validou exatamente o schema e o checksum sob o mesmo lock, adotou o histórico sob autorização separada e o `status` final confirmou a migration como aplicada. A reconciliação técnica está concluída; a fase somente poderá ser encerrada formalmente depois da confirmação das decisões comerciais e operacionais ainda pendentes.

### Fase 1 — Fundação técnica

- integração com banco isolado;
- execução controlada e testes de migrations;
- configuração por perfil de implantação;
- store de sessão persistente;
- validação, rate limiting, erros e logging;
- assets totalmente locais;
- contratos de armazenamento, licença e relógio.

Saída: aplicação atual mais segura, testável e capaz de iniciar nos dois perfis.

### Fase 2 — Empresa, vínculo e permissões

- empresas e vínculos;
- perfil por empresa;
- seleção e troca de empresa;
- configuração por empresa;
- último administrador por empresa;
- isolamento obrigatório nos repositories;
- migração compatível dos dados atuais.

Saída: fundação multiempresa operante, ainda sem módulos de atendimento.

### Fase 3 — Licenciamento

- módulos e limites;
- verificação no backend;
- licença local assinada;
- estado online;
- telas mínimas de plano;
- testes da matriz perfil x módulo x limite.

Saída: recursos liberados por empresa de forma auditável.

### Fase 4 — Clientes e equipamentos

- cadastros e buscas;
- histórico e inativação;
- equipamentos opcionais no atendimento;
- fotos de entrada e anexos com os limites aprovados;
- credencial temporária criptografada e auditada;
- consulta opcional de CNPJ.

Saída: base cadastral utilizável pelo fluxo de atendimento.

### Fase 5 — Chamados

- abertura, atribuição e edição;
- estados, transições e histórico conforme a visão do produto;
- finalização e cancelamento;
- filtros, paginação e indicadores;
- anexos do MVP.

Saída: atendimento básico completo sem OS.

### Fase 6 — OS, catálogo e impressão

- criação manual;
- conversão transacional e idempotente;
- diagnóstico e itens;
- cálculo de valores;
- conclusão, entrega e histórico;
- impressão offline.

Saída: jornada principal completa.

### Fase 7 — Agenda e relatórios

- visitas, técnico, endereço e vínculos;
- visualizações diária e semanal;
- dashboard e relatórios operacionais;
- indicadores definidos no MVP.

Saída: agenda básica, dashboard e relatórios operacionais entregues.

### Fase 8 — Produto online

- infraestrutura, TLS e segredos;
- armazenamento de arquivos e sessões de produção;
- backup diário, retenção e restauração trimestral;
- observabilidade;
- isolamento e carga;
- licença online e modo somente leitura;
- operação e incidentes.

Saída: ambiente online pronto para o primeiro piloto controlado.

### Fase 9 — Produto local

- instalador assistido para Windows 11 de 64 bits;
- processo executado como serviço do Windows;
- operação em computador principal e rede local;
- licença offline e transferência controlada;
- backup e restauração;
- pacote de atualização iniciado por administrador, com backup anterior e rollback em caso de falha;
- teste sem internet;
- recuperação administrativa de acesso.

Saída: pacote local pronto para piloto controlado após estabilização do produto online.

### Fase 10 — Piloto e fechamento do MVP

- executar roteiro de aceite;
- coletar dificuldades reais;
- corrigir bloqueadores do fluxo;
- testar migração e restauração;
- medir a utilidade da agenda, fotos, impressão e relatórios;
- congelar escopo antes de módulos futuros.

Saída: MVP validado ou lista objetiva de correções.

## Critérios de conclusão de cada módulo

Um módulo não está concluído apenas porque sua tela aparece. Deve possuir:

- regra e escopo aprovados;
- autorização e licença no backend;
- isolamento por empresa quando aplicável;
- validação server-side;
- migrations e rollback revisados;
- testes unitários, de repository e HTTP proporcionais ao risco;
- estados vazios, erros e responsividade;
- logs e auditoria necessários;
- documentação atualizada;
- diff focado e sem alterações não relacionadas.

## Restrições atuais

- não conectar ou alterar banco compartilhado sem autorização;
- não executar migrations ou seeds automaticamente;
- não usar preços sugeridos como requisitos definitivos;
- não expor links de módulos não implementados como produto disponível;
- não implementar agenda, assinatura ou credencial de equipamento antes das decisões correspondentes;
- não iniciar sincronização offline da edição online no MVP;
- não duplicar a base de código entre local e online.

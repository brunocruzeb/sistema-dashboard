# Acesso ao sistema e ambiente de desenvolvimento

Este guia explica como liberar o acesso de um usuário ao painel e como outro desenvolvedor pode trabalhar no projeto usando o Visual Studio Code. O desenvolvedor não precisa acessar diretamente a VPS para alterar o código.

## 1. Acesso como usuário do sistema

1. Abra a URL do sistema fornecida pelo administrador.
2. Na tela de login, acesse **Cadastre-se**.
3. Preencha nome, e-mail e senha e envie a solicitação.
4. Aguarde a aprovação de um administrador.
5. O administrador deve abrir **Gestão de Acesso**, selecionar o cargo correto e aprovar a solicitação.
6. Depois da aprovação, entre novamente pela tela de login.

O cargo de administrador deve ser concedido somente a quem realmente precisa administrar usuários, cargos e configurações. Se o SMTP estiver desativado, o usuário pode não receber o e-mail de aprovação, mas poderá entrar normalmente depois que a aprovação for concluída no painel.

## 2. Começar a programar

### O que instalar

- [Git for Windows](https://git-scm.com/download/win);
- [Node.js 24 LTS](https://nodejs.org/);
- [Visual Studio Code](https://code.visualstudio.com/).

O repositório é público, portanto qualquer pessoa pode visualizar e clonar o projeto sem senha. Para contribuir, o proprietário deve adicionar a conta GitHub do desenvolvedor em **Settings > Collaborators > Add people**. O desenvolvedor deve aceitar o convite e trabalhar com a própria conta, em uma branch separada; não é necessário acessar a VPS nem compartilhar credenciais.

### Clonar e abrir

Abra o terminal do Visual Studio Code e execute:

```bash
git clone https://github.com/brunocruzeb/sistema-dashboard.git
cd sistema-dashboard
code .
npm ci
npm run build:assets
```

O `npm ci` instala exatamente as dependências registradas no `package-lock.json`, e `npm run build:assets` recompila Tailwind e copia os arquivos locais do Font Awesome. Se o comando `code .` não funcionar, abra a pasta `sistema-dashboard` usando **File > Open Folder** no Visual Studio Code.

Configure seu nome e o e-mail usado no GitHub. Isso precisa ser feito apenas uma vez no computador:

```bash
git config --global user.name "Seu Nome"
git config --global user.email "seu-email-do-github@exemplo.com"
```

### Antes de alterar o projeto

Leia primeiro:

- `AGENTS.md` e `PROJECT_ANALYSIS.md` para entender o runtime e as regras de trabalho;
- `docs/PLANO-DO-PROJETO.md` para entender produto, regras, arquitetura e fases.

Os documentos de planejamento não significam que a funcionalidade já existe. Confirme o código e os testes antes de alterar contratos.

```bash
git checkout main
git pull --ff-only origin main
git switch -c nome-curto-da-alteracao
```

Use uma branch diferente para cada mudança. Não desenvolva nem faça `push` diretamente na `main`.

### Depois de fazer as alterações

```bash
npm run check
git status
git add caminho/do/arquivo-alterado
git commit -m "Descreva resumidamente a alteração"
git fetch origin
git rebase origin/main
git push -u origin nome-curto-da-alteracao
```

Depois do `push`, abra uma pull request da branch para a `main`, descreva a mudança e as validações executadas e aguarde a revisão dos arquivos e checks disponíveis. Somente uma PR atualizada, aprovada e com as validações concluídas deve ser integrada na `main`. Se o rebase indicar conflito, interrompa o envio e peça ajuda antes de continuar.

No primeiro `push`, o GitHub pode abrir o navegador para autenticação. O desenvolvedor usa a própria conta GitHub e não precisa de chave SSH nem de acesso à VPS. A deploy key cadastrada no repositório pertence exclusivamente ao fluxo de leitura **VPS → GitHub**; sua chave privada permanece somente na VPS e nunca deve ser enviada a outro desenvolvedor.

Não compartilhe conta do GitHub, senha, token, chave SSH, usuário `root` ou o arquivo `.env`. Cada pessoa deve usar sua própria conta e suas próprias credenciais.

## 3. Executar o sistema localmente (opcional)

Quem precisa apenas editar o código e executar `npm run check` pode ignorar esta seção. Para navegar pelo sistema localmente, também será necessário um MariaDB/MySQL separado de desenvolvimento.

### Configurar o ambiente

No terminal PowerShell do Visual Studio Code, crie o arquivo local de configuração:

```powershell
Copy-Item .env.example .env
```

Preencha o `.env` com credenciais de um ambiente de desenvolvimento. Gere um segredo de sessão próprio com:

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

Copie o resultado para `SESSION_SECRET` no `.env`. Não envie esse valor pelo GitHub e não faça commit do `.env`.

### Banco necessário

A aplicação verifica o MariaDB/MySQL antes de abrir a porta. O repositório ainda não possui migrations capazes de criar todo o banco do zero. Portanto, o responsável pelo projeto precisa fornecer ao desenvolvedor um banco separado de desenvolvimento com schema compatível.

As migrations incrementais possuem executor e teste isolado próprios. Consulte `docs/MIGRATIONS.md`; nunca aponte esses comandos para produção ou banco compartilhado sem autorização, backup e revisão do schema.

Não use nem compartilhe as credenciais do banco de produção. Se ainda não existir banco de desenvolvimento, o desenvolvedor poderá editar o código e executar os testes isolados, mas não conseguirá iniciar e navegar por todo o sistema localmente.

### Iniciar o sistema

Com o `.env` preenchido e o banco de desenvolvimento disponível, execute:

```bash
node --env-file=.env src/server.js
```

Abra no navegador:

```text
http://localhost:3000
```

Para encerrar, volte ao terminal e pressione `Ctrl+C`.

## 4. Atualização da VPS

Enviar um commit para a `main` atualiza o GitHub, mas ainda não atualiza automaticamente a VPS. Enquanto o deploy automático não estiver configurado, somente o responsável pelo servidor deve executar na VPS:

```bash
cd ~/sistema-dashboard
git pull --ff-only origin main
npm ci
npm run build:assets
npm run check
pm2 restart ecosystem.config.js --env production --update-env
pm2 save
```

Antes do primeiro restart em um novo ambiente, o responsável deve revisar e aplicar, com backup e autorização explícita, a migration `20260715_002_cria_sessoes`. O ambiente configurado foi atualizado em 16 de julho de 2026; o bootstrap não cria a tabela automaticamente e recusa iniciar em produção enquanto ela estiver ausente.

O desenvolvedor não precisa receber acesso `root` à VPS para realizar o fluxo normal de código. Se algum dia o acesso direto for realmente necessário, crie um usuário individual com permissões mínimas e use o plugin **Remote - SSH** do Visual Studio Code; nunca compartilhe o usuário `root`.

A VPS usa uma deploy key somente leitura para buscar o repositório por SSH. Essa chave não concede acesso à VPS, não substitui a conta GitHub de colaboradores e não deve ser reutilizada nos computadores da equipe.

## 5. Checklist antes de enviar alterações

- Atualizou a `main` antes de começar e criou uma branch própria.
- Alterou somente os arquivos necessários.
- Não adicionou `.env`, senhas, tokens, dumps ou dados reais.
- Executou `npm run check` com sucesso.
- Revisou `git status` e o diff.
- Escreveu uma mensagem de commit clara.
- Abriu uma PR para a `main` com resumo e validações.
- Confirmou com o outro desenvolvedor que não há mudanças concorrentes no mesmo arquivo.

Como duas pessoas podem trabalhar no mesmo código, combinem quem está alterando cada parte e usem as PRs para revisar a integração. Nunca use `push --force` para resolver conflitos.

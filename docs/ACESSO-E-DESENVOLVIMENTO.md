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

## 2. Acesso ao código no GitHub

O repositório é privado. O proprietário deve convidar cada desenvolvedor individualmente:

1. Abra o repositório no GitHub.
2. Acesse **Settings** e a área de **Collaborators**.
3. Selecione **Add people** e informe a conta GitHub do desenvolvedor.
4. O desenvolvedor deve aceitar o convite recebido pelo GitHub.

Não compartilhe conta do GitHub, senha, token, chave SSH, usuário `root` ou o arquivo `.env`. Cada pessoa deve usar sua própria conta e suas próprias credenciais.

## 3. Programas necessários no Windows

Ter somente o Visual Studio Code não é suficiente. Instale também:

- Git for Windows;
- Node.js 20, que é a versão principal validada atualmente no servidor;
- Visual Studio Code, caso ainda não seja o **Visual Studio Code** e sim o Visual Studio completo;
- MariaDB ou MySQL somente se for manter um banco de desenvolvimento na própria máquina.

Depois de instalar o Git, abra um novo terminal no Visual Studio Code e configure a identificação dos commits:

```bash
git config --global user.name "Seu Nome"
git config --global user.email "seu-email-do-github@exemplo.com"
```

## 4. Clonar e abrir o projeto no Visual Studio Code

1. No Visual Studio Code, pressione `Ctrl+Shift+P`.
2. Execute **Git: Clone**.
3. Informe:

   ```text
   https://github.com/brunocruzeb/sistema-dashboard.git
   ```

4. Escolha uma pasta local e abra o projeto clonado.
5. Quando solicitado, autentique-se no GitHub com a conta que aceitou o convite.
6. Abra **Terminal > New Terminal** e instale as dependências:

   ```bash
   npm ci
   ```

## 5. Configurar o ambiente local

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

Não use nem compartilhe as credenciais do banco de produção. Se ainda não existir banco de desenvolvimento, o desenvolvedor poderá editar o código e executar os testes isolados, mas não conseguirá iniciar e navegar por todo o sistema localmente.

## 6. Iniciar o sistema localmente

Com o `.env` preenchido e o banco de desenvolvimento disponível, execute:

```bash
node --env-file=.env src/server.js
```

Abra no navegador:

```text
http://localhost:3000
```

Para encerrar, volte ao terminal e pressione `Ctrl+C`.

## 7. Trabalhar diretamente na `main`

O fluxo atual escolhido para este projeto envia as alterações diretamente para a `main`. Antes de começar qualquer tarefa:

```bash
git checkout main
git pull --ff-only origin main
```

Depois de alterar o código:

```bash
npm run check
git status
git add caminho/do/arquivo-alterado
git commit -m "Descreva resumidamente a alteração"
git pull --rebase origin main
git push origin main
```

No Visual Studio Code, essas operações também aparecem na área **Source Control**. Mesmo usando os botões da interface, execute `npm run check` antes do commit.

Como duas pessoas podem modificar a `main`, combinem quem está trabalhando em cada parte. Nunca use `push --force` para resolver conflitos. Se o `pull` indicar conflito, interrompa o envio, resolva os arquivos com cuidado e valide novamente.

Uma Pull Request continua sendo a opção mais segura quando duas pessoas trabalham ao mesmo tempo, porque permite revisar e testar a mudança antes de ela entrar na `main`.

## 8. Atualização da VPS

Enviar um commit para a `main` atualiza o GitHub, mas ainda não atualiza automaticamente a VPS. Enquanto o deploy automático não estiver configurado, somente o responsável pelo servidor deve executar na VPS:

```bash
cd ~/sistema-dashboard
git pull --ff-only origin main
npm ci
npm run check
pm2 restart ecosystem.config.js --update-env
pm2 save
```

O desenvolvedor não precisa receber acesso `root` à VPS para realizar o fluxo normal de código. Se algum dia o acesso direto for realmente necessário, crie um usuário individual com permissões mínimas e use o plugin **Remote - SSH** do Visual Studio Code; nunca compartilhe o usuário `root`.

## 9. Checklist antes de enviar alterações

- Atualizou a `main` antes de começar.
- Alterou somente os arquivos necessários.
- Não adicionou `.env`, senhas, tokens, dumps ou dados reais.
- Executou `npm run check` com sucesso.
- Revisou `git status` e o diff.
- Escreveu uma mensagem de commit clara.
- Confirmou com o outro desenvolvedor que não há mudanças concorrentes no mesmo arquivo.

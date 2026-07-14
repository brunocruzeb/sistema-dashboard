const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const test = require('node:test');

const { registrarRotasAutenticacao } = require('../../src/modules/autenticacao/routes');

function criarAppFake() {
    const rotas = new Map();

    return {
        rotas,
        get(caminho, handler) {
            rotas.set(`GET ${caminho}`, handler);
        },
        post(caminho, handler) {
            rotas.set(`POST ${caminho}`, handler);
        }
    };
}

function criarDbFake(respostas = []) {
    const chamadas = [];

    return {
        chamadas,
        async execute(sql, parametros) {
            chamadas.push({ sql, parametros });
            const resposta = respostas.shift();
            if (resposta instanceof Error) throw resposta;
            return resposta;
        }
    };
}

function criarResposta() {
    return {
        statusCode: null,
        redirecionamento: null,
        view: null,
        dadosView: undefined,
        corpo: null,
        status(codigo) {
            this.statusCode = codigo;
            return this;
        },
        redirect(destino) {
            this.redirecionamento = destino;
            return this;
        },
        render(view, dados) {
            this.view = view;
            this.dadosView = dados;
            return this;
        },
        send(corpo) {
            this.corpo = corpo;
            return this;
        }
    };
}

function criarRotas(opcoes = {}) {
    const app = criarAppFake();
    registrarRotasAutenticacao(app, {
        db: criarDbFake(),
        bcryptApi: {
            compare: async () => false,
            hash: async () => 'hash-de-teste'
        },
        env: {},
        ...opcoes
    });
    return app.rotas;
}

test('registra somente as rotas públicas de login, cadastro e recuperação', () => {
    const rotas = criarRotas();

    assert.deepEqual([...rotas.keys()], [
        'GET /login',
        'POST /login',
        'GET /esqueci-senha',
        'POST /esqueci-senha',
        'GET /redefinir-senha/:token',
        'POST /redefinir-senha',
        'GET /cadastro',
        'POST /cadastro'
    ]);
});

test('mantém o contrato das views públicas', () => {
    const rotas = criarRotas();
    const respostaLogin = criarResposta();
    const respostaRecuperacao = criarResposta();
    const respostaCadastro = criarResposta();

    rotas.get('GET /login')({ query: { erro: 'Falha' } }, respostaLogin);
    rotas.get('GET /esqueci-senha')({}, respostaRecuperacao);
    rotas.get('GET /cadastro')({ query: {} }, respostaCadastro);

    assert.deepEqual(
        [respostaLogin.view, respostaLogin.dadosView],
        ['login', { erro: 'Falha' }]
    );
    assert.deepEqual(
        [respostaRecuperacao.view, respostaRecuperacao.dadosView],
        ['esqueci-senha', undefined]
    );
    assert.deepEqual(
        [respostaCadastro.view, respostaCadastro.dadosView],
        ['cadastro', { erro: null }]
    );
});

test('login válido regenera a sessão antes de gravar a identidade somente na nova sessão', async () => {
    const usuario = {
        id: 27,
        nome: 'Maria',
        senha: 'hash-armazenado',
        cargo_id: 2,
        status: 'ativo'
    };
    const db = criarDbFake([[[usuario]]]);
    const comparacoes = [];
    const eventosSessao = [];
    const rotas = criarRotas({
        db,
        bcryptApi: {
            async compare(...argumentos) {
                comparacoes.push(argumentos);
                eventosSessao.push('comparar senha');
                return true;
            }
        }
    });
    const novaSessao = new Proxy({}, {
        set(alvo, propriedade, valor) {
            eventosSessao.push(`gravar ${String(propriedade)}`);
            alvo[propriedade] = valor;
            return true;
        }
    });
    const sessaoAnterior = {
        dadoTemporario: 'não deve sobreviver',
        regenerate(callback) {
            eventosSessao.push('regenerar sessão');
            req.session = novaSessao;
            callback();
        }
    };
    const req = {
        body: { email: 'maria@example.test', senha: 'senha-informada' },
        session: sessaoAnterior
    };
    const res = criarResposta();

    await rotas.get('POST /login')(req, res);

    assert.deepEqual(db.chamadas, [{
        sql: 'SELECT * FROM usuarios WHERE email = ?',
        parametros: ['maria@example.test']
    }]);
    assert.deepEqual(comparacoes, [['senha-informada', 'hash-armazenado']]);
    assert.deepEqual(eventosSessao, [
        'comparar senha',
        'regenerar sessão',
        'gravar usuarioId',
        'gravar usuarioNome'
    ]);
    assert.notEqual(req.session, sessaoAnterior);
    assert.deepEqual(novaSessao, { usuarioId: 27, usuarioNome: 'Maria' });
    assert.equal('dadoTemporario' in novaSessao, false);
    assert.equal('usuarioId' in sessaoAnterior, false);
    assert.equal('usuarioNome' in sessaoAnterior, false);
    assert.equal(res.redirecionamento, '/dashboard');
});

test('login preserva os bloqueios por credencial, cargo pendente e status inativo', async t => {
    const cenarios = [
        {
            nome: 'credencial inválida',
            usuario: { senha: 'hash', cargo_id: 2, status: 'ativo' },
            senhaValida: false,
            destino: '/login?erro=Email+ou+senha+incorretos.'
        },
        {
            nome: 'cadastro pendente',
            usuario: { senha: 'hash', cargo_id: 5, status: 'ativo' },
            senhaValida: true,
            destino: '/login?erro=Seu+cadastro+ainda+está+aguardando+aprovação.'
        },
        {
            nome: 'usuário inativo',
            usuario: { senha: 'hash', cargo_id: 2, status: 'inativo' },
            senhaValida: true,
            destino: '/login?erro=Seu+acesso+está+inativo.'
        }
    ];

    for (const cenario of cenarios) {
        await t.test(cenario.nome, async () => {
            const db = criarDbFake([[[cenario.usuario]]]);
            const rotas = criarRotas({
                db,
                bcryptApi: { compare: async () => cenario.senhaValida }
            });
            let regeneracoes = 0;
            const sessao = {
                regenerate() {
                    regeneracoes += 1;
                }
            };
            const req = { body: { email: 'pessoa@example.test', senha: 'senha' }, session: sessao };
            const res = criarResposta();

            await rotas.get('POST /login')(req, res);

            assert.equal(res.redirecionamento, cenario.destino);
            assert.equal(regeneracoes, 0);
            assert.equal(req.session, sessao);
            assert.equal('usuarioId' in req.session, false);
            assert.equal('usuarioNome' in req.session, false);
        });
    }
});

test('falha ao regenerar a sessão não autentica e preserva a resposta segura do login', async () => {
    const usuario = {
        id: 31,
        nome: 'Carlos',
        senha: 'hash-armazenado',
        cargo_id: 2,
        status: 'ativo'
    };
    const erroInterno = new Error('detalhe interno da store');
    let regeneracoes = 0;
    const sessaoAnterior = {
        dadoTemporario: 'sessão anterior',
        regenerate(callback) {
            regeneracoes += 1;
            callback(erroInterno);
        }
    };
    const rotas = criarRotas({
        db: criarDbFake([[[usuario]]]),
        bcryptApi: { compare: async () => true }
    });
    const req = {
        body: { email: 'carlos@example.test', senha: 'senha-correta' },
        session: sessaoAnterior
    };
    const res = criarResposta();

    await rotas.get('POST /login')(req, res);

    assert.equal(regeneracoes, 1);
    assert.equal(req.session, sessaoAnterior);
    assert.equal('usuarioId' in req.session, false);
    assert.equal('usuarioNome' in req.session, false);
    assert.equal(res.redirecionamento, '/login');
    assert.equal(res.corpo, null);
    assert.equal(res.redirecionamento.includes(erroInterno.message), false);
});

test('recuperação indisponível não consulta o banco quando SMTP não está configurado', async () => {
    const db = criarDbFake();
    const rotas = criarRotas({ db, smtpConfigurado: false });
    const res = criarResposta();

    await rotas.get('POST /esqueci-senha')({ body: { email: 'pessoa@example.test' } }, res);

    assert.equal(res.statusCode, 503);
    assert.equal(res.corpo, 'A recuperação de senha por e-mail está temporariamente indisponível.');
    assert.deepEqual(db.chamadas, []);
});

test('recuperação rejeita e-mail malformado antes de consultar o banco', async () => {
    const db = criarDbFake();
    const rotas = criarRotas({ db, smtpConfigurado: true });
    const res = criarResposta();

    await rotas.get('POST /esqueci-senha')({ body: { email: 'email-invalido' } }, res);

    assert.equal(res.statusCode, 400);
    assert.equal(res.corpo, 'Informe um e-mail válido.');
    assert.deepEqual(db.chamadas, []);
});

test('recuperação grava token de uma hora e envia o link com a URL configurada', async () => {
    const db = criarDbFake([[{ affectedRows: 1 }]]);
    const emails = [];
    const rotas = criarRotas({
        db,
        smtpConfigurado: true,
        env: {
            SMTP_FROM: 'sistema@example.test',
            APP_BASE_URL: 'https://painel.example.test'
        },
        async enviarEmail(mensagem) {
            emails.push(mensagem);
            return true;
        }
    });
    const res = criarResposta();

    await rotas.get('POST /esqueci-senha')({ body: { email: 'pessoa@example.test' } }, res);

    assert.equal(db.chamadas.length, 1);
    assert.equal(
        db.chamadas[0].sql,
        'UPDATE usuarios SET reset_token_hash = ?, reset_expires_at = DATE_ADD(NOW(), INTERVAL 1 HOUR) WHERE email = ?'
    );
    const [tokenHash, email] = db.chamadas[0].parametros;
    assert.match(tokenHash, /^[a-f0-9]{64}$/);
    assert.equal(email, 'pessoa@example.test');
    assert.equal(emails.length, 1);
    assert.equal(emails[0].from, '"FD Técnicos" <sistema@example.test>');
    assert.equal(emails[0].to, email);
    const token = emails[0].text.match(/\/redefinir-senha\/([a-f0-9]{64})$/)?.[1];
    assert.ok(token);
    assert.equal(crypto.createHash('sha256').update(token).digest('hex'), tokenHash);
    assert.equal(res.corpo, 'Se o e-mail estiver cadastrado, enviaremos as instruções para redefinir a senha.');
});

test('recuperação evita enumeração de e-mail e invalida token quando o envio falha', async t => {
    await t.test('e-mail inexistente', async () => {
        const rotas = criarRotas({
            db: criarDbFake([[{ affectedRows: 0 }]]),
            smtpConfigurado: true
        });
        const res = criarResposta();

        await rotas.get('POST /esqueci-senha')({ body: { email: 'ausente@example.test' } }, res);

        assert.equal(res.corpo, 'Se o e-mail estiver cadastrado, enviaremos as instruções para redefinir a senha.');
    });

    await t.test('falha de envio', async () => {
        const rotas = criarRotas({
            db: criarDbFake([[{ affectedRows: 1 }], [{ affectedRows: 1 }]]),
            smtpConfigurado: true,
            enviarEmail: async () => false
        });
        const res = criarResposta();

        await rotas.get('POST /esqueci-senha')({ body: { email: 'pessoa@example.test' } }, res);

        assert.equal(res.statusCode, 503);
        assert.equal(res.corpo, 'Não foi possível enviar o e-mail de recuperação. Tente novamente mais tarde.');
    });
});

test('link de recuperação válido renderiza o formulário e link expirado é rejeitado', async t => {
    const token = 'a'.repeat(64);

    await t.test('token válido', async () => {
        const db = criarDbFake([[[{ id: 7 }]]]);
        const rotas = criarRotas({ db });
        const res = criarResposta();

        await rotas.get('GET /redefinir-senha/:token')({ params: { token } }, res);

        assert.equal(res.view, 'resetar-senha');
        assert.deepEqual(res.dadosView, { token, erro: null });
        assert.deepEqual(db.chamadas, [{
            sql: 'SELECT id FROM usuarios WHERE reset_token_hash = ? AND reset_expires_at > NOW() LIMIT 1',
            parametros: [crypto.createHash('sha256').update(token).digest('hex')]
        }]);
    });

    await t.test('token expirado', async () => {
        const rotas = criarRotas({ db: criarDbFake([[[]]]) });
        const res = criarResposta();

        await rotas.get('GET /redefinir-senha/:token')({ params: { token } }, res);

        assert.equal(res.statusCode, 400);
        assert.equal(res.dadosView.token, null);
        assert.match(res.dadosView.erro, /inválido ou expirou/);
    });
});

test('redefinição valida a confirmação e consome o token ao atualizar a senha', async () => {
    const token = 'b'.repeat(64);
    const db = criarDbFake([[{ affectedRows: 1 }]]);
    const hashes = [];
    const rotas = criarRotas({
        db,
        bcryptApi: {
            async hash(...argumentos) {
                hashes.push(argumentos);
                return 'hash-seguro';
            }
        }
    });
    const res = criarResposta();

    await rotas.get('POST /redefinir-senha')({
        body: { token, novaSenha: 'nova-senha-segura', confirmarSenha: 'nova-senha-segura' }
    }, res);

    assert.deepEqual(hashes, [['nova-senha-segura', 10]]);
    assert.deepEqual(db.chamadas, [{
        sql: 'UPDATE usuarios SET senha = ?, reset_token_hash = NULL, reset_expires_at = NULL WHERE reset_token_hash = ? AND reset_expires_at > NOW()',
        parametros: ['hash-seguro', crypto.createHash('sha256').update(token).digest('hex')]
    }]);
    assert.equal(res.view, 'aviso');
    assert.equal(res.dadosView.titulo, 'Senha Redefinida');
});

test('redefinição rejeita senhas divergentes antes de criar hash ou consultar o banco', async () => {
    const db = criarDbFake();
    let hashes = 0;
    const rotas = criarRotas({
        db,
        bcryptApi: {
            async hash() {
                hashes += 1;
            }
        }
    });
    const res = criarResposta();

    await rotas.get('POST /redefinir-senha')({
        body: {
            token: 'c'.repeat(64),
            novaSenha: 'primeira-senha',
            confirmarSenha: 'segunda-senha'
        }
    }, res);

    assert.equal(res.statusCode, 400);
    assert.match(res.dadosView.erro, /não coincidem/);
    assert.equal(hashes, 0);
    assert.deepEqual(db.chamadas, []);
});

test('cadastro preserva a consulta de duplicidade e o redirecionamento existente', async () => {
    const db = criarDbFake([[[{ id: 10 }]]]);
    const rotas = criarRotas({ db });
    const res = criarResposta();

    await rotas.get('POST /cadastro')({
        body: { nome: 'Pessoa', email: 'existente@example.test', senha: 'senha' }
    }, res);

    assert.deepEqual(db.chamadas, [{
        sql: 'SELECT id FROM usuarios WHERE email = ?',
        parametros: ['existente@example.test']
    }]);
    assert.equal(res.redirecionamento, '/cadastro?erro=Este+e-mail+já+está+em+uso.');
});

test('cadastro mantém custo do hash, cargo pendente, e-mail e view de confirmação', async () => {
    const db = criarDbFake([[[]], [{ affectedRows: 1 }]]);
    const hashes = [];
    const emails = [];
    const rotas = criarRotas({
        db,
        bcryptApi: {
            async hash(...argumentos) {
                hashes.push(argumentos);
                return 'hash-gerado';
            }
        },
        env: { SMTP_USER: 'sistema@example.test' },
        async enviarEmail(mensagem) {
            emails.push(mensagem);
            return true;
        }
    });
    const res = criarResposta();

    await rotas.get('POST /cadastro')({
        body: { nome: 'João', email: 'joao@example.test', senha: 'senha-informada' }
    }, res);

    assert.deepEqual(hashes, [['senha-informada', 10]]);
    assert.deepEqual(db.chamadas, [
        {
            sql: 'SELECT id FROM usuarios WHERE email = ?',
            parametros: ['joao@example.test']
        },
        {
            sql: 'INSERT INTO usuarios (nome, email, senha, cargo_id) VALUES (?, ?, ?, 5)',
            parametros: ['João', 'joao@example.test', 'hash-gerado']
        }
    ]);
    assert.equal(emails.length, 1);
    assert.equal(emails[0].from, '"FD Técnicos" <sistema@example.test>');
    assert.equal(emails[0].to, 'joao@example.test');
    assert.equal(res.view, 'aviso');
    assert.equal(res.dadosView.titulo, 'Cadastro em Análise');
});

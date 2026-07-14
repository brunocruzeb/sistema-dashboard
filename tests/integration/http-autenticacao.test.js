const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const http = require('node:http');
const test = require('node:test');

const { criarApp } = require('../../src/app');

function criarDbFake(usuarios) {
    const usuariosPorEmail = new Map(usuarios.map(usuario => [usuario.email, usuario]));
    const usuariosPorId = new Map(usuarios.map(usuario => [usuario.id, usuario]));
    const chamadas = [];

    return {
        chamadas,
        async execute(sql, parametros = []) {
            chamadas.push({ sql, parametros });

            if (sql === 'SELECT nome_empresa, logo_url, descricao FROM configuracoes WHERE id = 1') {
                return [[{
                    nome_empresa: 'Empresa HTTP',
                    logo_url: '/logo-http.png',
                    descricao: 'Teste isolado'
                }]];
            }

            if (sql === 'SELECT * FROM usuarios WHERE email = ?') {
                const usuario = usuariosPorEmail.get(parametros[0]);
                return [usuario ? [usuario] : []];
            }

            if (sql === 'SELECT cargo_id, status FROM usuarios WHERE id = ?') {
                const usuario = usuariosPorId.get(parametros[0]);
                return [usuario ? [{ cargo_id: usuario.cargo_id, status: usuario.status }] : []];
            }

            if (sql === 'SELECT id FROM usuarios WHERE reset_token_hash = ? AND reset_expires_at > NOW() LIMIT 1') {
                const usuario = [...usuariosPorId.values()]
                    .find(item => item.reset_token_hash === parametros[0]);
                return [usuario ? [{ id: usuario.id }] : []];
            }

            if (sql === 'UPDATE usuarios SET senha = ?, reset_token_hash = NULL, reset_expires_at = NULL WHERE reset_token_hash = ? AND reset_expires_at > NOW()') {
                const usuario = [...usuariosPorId.values()]
                    .find(item => item.reset_token_hash === parametros[1]);
                if (!usuario) return [{ affectedRows: 0 }];
                usuario.senha = parametros[0];
                usuario.reset_token_hash = null;
                return [{ affectedRows: 1 }];
            }

            throw new Error(`Consulta inesperada no teste HTTP: ${sql}`);
        }
    };
}

function criarAplicacaoTeste(usuarios) {
    return criarApp({
        db: criarDbFake(usuarios),
        sessionSecret: 'segredo-isolado-dos-testes-http',
        bcryptApi: {
            async compare(senha, hash) {
                return senha === 'senha-correta' && hash === 'hash-de-teste';
            },
            async hash(senha, custo) {
                assert.equal(custo, 10);
                return `hash:${senha}`;
            }
        }
    });
}

async function iniciarServidorTeste(t, app) {
    const servidor = http.createServer(app);
    await new Promise((resolve, reject) => {
        servidor.once('error', reject);
        servidor.listen(0, '127.0.0.1', resolve);
    });
    t.after(() => new Promise((resolve, reject) => {
        servidor.close(erro => erro ? reject(erro) : resolve());
    }));
    return servidor.address().port;
}

function requisitar(porta, {
    caminho,
    metodo = 'GET',
    cookie = null,
    formulario = null
}) {
    const corpo = formulario ? new URLSearchParams(formulario).toString() : '';
    const headers = {};

    if (cookie) headers.Cookie = cookie;
    if (formulario) {
        headers['Content-Type'] = 'application/x-www-form-urlencoded';
        headers['Content-Length'] = Buffer.byteLength(corpo);
    }

    return new Promise((resolve, reject) => {
        const req = http.request({
            host: '127.0.0.1',
            port: porta,
            path: caminho,
            method: metodo,
            headers
        }, res => {
            const partes = [];
            res.on('data', parte => partes.push(parte));
            res.on('end', () => resolve({
                statusCode: res.statusCode,
                headers: res.headers,
                corpo: Buffer.concat(partes).toString('utf8')
            }));
        });

        req.on('error', reject);
        if (corpo) req.write(corpo);
        req.end();
    });
}

function extrairCookie(resposta) {
    const setCookie = resposta.headers['set-cookie'];
    return setCookie?.[0].split(';', 1)[0] || null;
}

const usuarioComum = {
    id: 21,
    nome: 'Maria HTTP',
    email: 'maria@example.test',
    senha: 'hash-de-teste',
    cargo_id: 4,
    status: 'ativo'
};

const usuarioAdmin = {
    id: 1,
    nome: 'Admin HTTP',
    email: 'admin@example.test',
    senha: 'hash-de-teste',
    cargo_id: 1,
    status: 'ativo'
};

async function autenticar(porta, email, cookie = null) {
    return requisitar(porta, {
        caminho: '/login',
        metodo: 'POST',
        cookie,
        formulario: { email, senha: 'senha-correta' }
    });
}

test('login HTTP regenera o cookie e mantém somente a identidade na nova sessão', async t => {
    const app = criarAplicacaoTeste([usuarioComum]);
    app.get('/__teste/criar-sessao', (req, res) => {
        req.session.dadoAnterior = 'não deve sobreviver';
        res.sendStatus(204);
    });
    app.get('/__teste/ler-sessao', (req, res) => {
        res.json({
            usuarioId: req.session.usuarioId,
            usuarioNome: req.session.usuarioNome,
            dadoAnterior: req.session.dadoAnterior
        });
    });
    const porta = await iniciarServidorTeste(t, app);

    const sessaoAnterior = await requisitar(porta, { caminho: '/__teste/criar-sessao' });
    const cookieAnterior = extrairCookie(sessaoAnterior);
    const login = await autenticar(porta, usuarioComum.email, cookieAnterior);
    const cookieNovo = extrairCookie(login);
    const sessaoAtual = await requisitar(porta, {
        caminho: '/__teste/ler-sessao',
        cookie: cookieNovo
    });
    const dashboard = await requisitar(porta, { caminho: '/dashboard', cookie: cookieNovo });

    assert.ok(cookieAnterior);
    assert.ok(cookieNovo);
    assert.notEqual(cookieNovo, cookieAnterior);
    assert.equal(login.statusCode, 302);
    assert.equal(login.headers.location, '/dashboard');
    assert.deepEqual(JSON.parse(sessaoAtual.corpo), {
        usuarioId: usuarioComum.id,
        usuarioNome: usuarioComum.nome
    });
    assert.equal(dashboard.statusCode, 200);
    assert.match(dashboard.corpo, /Maria HTTP/);
});

test('credencial inválida não cria sessão autenticada no fluxo HTTP', async t => {
    const app = criarAplicacaoTeste([usuarioComum]);
    const porta = await iniciarServidorTeste(t, app);

    const login = await requisitar(porta, {
        caminho: '/login',
        metodo: 'POST',
        formulario: { email: usuarioComum.email, senha: 'senha-incorreta' }
    });
    const dashboard = await requisitar(porta, { caminho: '/dashboard' });

    assert.equal(login.statusCode, 302);
    assert.equal(login.headers.location, '/login?erro=Email+ou+senha+incorretos.');
    assert.equal(extrairCookie(login), null);
    assert.equal(dashboard.statusCode, 302);
    assert.equal(dashboard.headers.location, '/login');
});

test('logout HTTP rejeita CSRF inválido e destrói a sessão somente com token válido', async t => {
    const app = criarAplicacaoTeste([usuarioComum]);
    const porta = await iniciarServidorTeste(t, app);
    const login = await autenticar(porta, usuarioComum.email);
    const cookie = extrairCookie(login);
    const dashboard = await requisitar(porta, { caminho: '/dashboard', cookie });
    const token = dashboard.corpo.match(/name="csrfToken" value="([a-f0-9]{64})"/)?.[1];

    const logoutInvalido = await requisitar(porta, {
        caminho: '/logout',
        metodo: 'POST',
        cookie,
        formulario: { csrfToken: 'token-inválido' }
    });
    const sessaoPreservada = await requisitar(porta, { caminho: '/dashboard', cookie });
    const logoutValido = await requisitar(porta, {
        caminho: '/logout',
        metodo: 'POST',
        cookie,
        formulario: { csrfToken: token }
    });
    const sessaoEncerrada = await requisitar(porta, { caminho: '/dashboard', cookie });

    assert.match(token, /^[a-f0-9]{64}$/);
    assert.equal(logoutInvalido.statusCode, 403);
    assert.equal(logoutInvalido.corpo, 'Requisição inválida.');
    assert.equal(sessaoPreservada.statusCode, 200);
    assert.equal(logoutValido.statusCode, 302);
    assert.equal(logoutValido.headers.location, '/login');
    assert.equal(sessaoEncerrada.statusCode, 302);
    assert.equal(sessaoEncerrada.headers.location, '/login');
});

test('autorização HTTP nega usuário comum e permite administrador ativo', async t => {
    const app = criarAplicacaoTeste([usuarioComum, usuarioAdmin]);
    const porta = await iniciarServidorTeste(t, app);
    const loginComum = await autenticar(porta, usuarioComum.email);
    const loginAdmin = await autenticar(porta, usuarioAdmin.email);

    const acessoComum = await requisitar(porta, {
        caminho: '/configuracoes',
        cookie: extrairCookie(loginComum)
    });
    const acessoAdmin = await requisitar(porta, {
        caminho: '/configuracoes',
        cookie: extrairCookie(loginAdmin)
    });

    assert.equal(acessoComum.statusCode, 403);
    assert.match(acessoComum.corpo, /Acesso Negado!/);
    assert.equal(acessoAdmin.statusCode, 200);
    assert.match(acessoAdmin.corpo, /Configurações do Sistema/);
});

test('redefinição HTTP valida o link e consome o token após trocar a senha', async t => {
    const token = 'd'.repeat(64);
    const usuario = {
        ...usuarioComum,
        reset_token_hash: crypto.createHash('sha256').update(token).digest('hex')
    };
    const app = criarAplicacaoTeste([usuario]);
    const porta = await iniciarServidorTeste(t, app);

    const formulario = await requisitar(porta, {
        caminho: `/redefinir-senha/${token}`
    });
    const redefinicao = await requisitar(porta, {
        caminho: '/redefinir-senha',
        metodo: 'POST',
        formulario: {
            token,
            novaSenha: 'senha-nova-segura',
            confirmarSenha: 'senha-nova-segura'
        }
    });
    const reutilizacao = await requisitar(porta, {
        caminho: '/redefinir-senha',
        metodo: 'POST',
        formulario: {
            token,
            novaSenha: 'outra-senha-segura',
            confirmarSenha: 'outra-senha-segura'
        }
    });

    assert.equal(formulario.statusCode, 200);
    assert.match(formulario.corpo, /action="\/redefinir-senha"/);
    assert.equal(redefinicao.statusCode, 200);
    assert.match(redefinicao.corpo, /Senha Redefinida/);
    assert.equal(usuario.senha, 'hash:senha-nova-segura');
    assert.equal(usuario.reset_token_hash, null);
    assert.equal(reutilizacao.statusCode, 400);
    assert.match(reutilizacao.corpo, /inválido ou expirou/);
});

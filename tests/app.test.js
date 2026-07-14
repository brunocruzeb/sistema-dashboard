const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');

const { criarApp } = require('../src/app');

function criarDbFake() {
    const chamadas = [];

    return {
        chamadas,
        async execute(...argumentos) {
            chamadas.push(['execute', ...argumentos]);
            throw new Error('O banco não deve ser consultado durante a criação da aplicação.');
        },
        async getConnection(...argumentos) {
            chamadas.push(['getConnection', ...argumentos]);
            throw new Error('O banco não deve ser conectado durante a criação da aplicação.');
        }
    };
}

function listarRotasDaAplicacao(app) {
    return app.router.stack
        .filter(camada => camada.route)
        .flatMap(camada => Object.keys(camada.route.methods).map(metodo => ({
            metodo: metodo.toUpperCase(),
            caminho: camada.route.path
        })))
        .sort((rotaA, rotaB) =>
            `${rotaA.caminho}:${rotaA.metodo}`.localeCompare(`${rotaB.caminho}:${rotaB.metodo}`)
        );
}

test('cria a aplicação sem consultar ou conectar ao banco', () => {
    const db = criarDbFake();

    const app = criarApp({
        db,
        sessionSecret: 'segredo-exclusivo-de-teste',
        enviarEmail: async () => true
    });

    assert.equal(typeof app, 'function');
    assert.deepEqual(db.chamadas, []);
    assert.equal(app.get('view engine'), 'ejs');
    assert.equal(app.get('views'), path.resolve(__dirname, '..', 'views'));
});

test('registra as 18 rotas atuais na aplicação criada', () => {
    const app = criarApp({
        db: criarDbFake(),
        sessionSecret: 'segredo-exclusivo-de-teste'
    });
    const rotas = listarRotasDaAplicacao(app);

    assert.equal(rotas.length, 18);
    assert.deepEqual(rotas, [
        ['GET', '/'],
        ['GET', '/cadastro'],
        ['POST', '/cadastro'],
        ['GET', '/configuracoes'],
        ['POST', '/configuracoes/atualizar'],
        ['GET', '/dashboard'],
        ['GET', '/esqueci-senha'],
        ['POST', '/esqueci-senha'],
        ['GET', '/gestao-usuarios'],
        ['GET', '/gestao-usuarios/ativos'],
        ['GET', '/login'],
        ['POST', '/login'],
        ['GET', '/redefinir-senha/:token'],
        ['POST', '/redefinir-senha'],
        ['POST', '/logout'],
        ['POST', '/admin/alterar-cargo'],
        ['POST', '/admin/aprovar-usuario'],
        ['POST', '/admin/recusar-usuario']
    ].map(([metodo, caminho]) => ({ metodo, caminho }))
        .sort((rotaA, rotaB) =>
            `${rotaA.caminho}:${rotaA.metodo}`.localeCompare(`${rotaB.caminho}:${rotaB.metodo}`)
        ));
});

test('logout exige CSRF válido antes de destruir a sessão e redirecionar', () => {
    const app = criarApp({
        db: criarDbFake(),
        sessionSecret: 'segredo-exclusivo-de-teste'
    });
    const rotaLogout = app.router.stack.find(camada => camada.route?.path === '/logout').route;
    const [verificarCsrf, encerrarSessao] = rotaLogout.stack.map(camada => camada.handle);
    const token = 'a'.repeat(64);
    let destruicoes = 0;
    let redirecionamento = null;
    const req = {
        body: { csrfToken: token },
        session: {
            csrfToken: token,
            destroy(callback) {
                destruicoes += 1;
                callback();
            }
        }
    };
    const res = {
        redirect(destino) {
            redirecionamento = destino;
        }
    };

    verificarCsrf(req, res, () => encerrarSessao(req, res));

    assert.equal(rotaLogout.methods.post, true);
    assert.equal(rotaLogout.methods.get, undefined);
    assert.equal(destruicoes, 1);
    assert.equal(redirecionamento, '/login');
});

test('logout com CSRF inválido não destrói a sessão', () => {
    const app = criarApp({
        db: criarDbFake(),
        sessionSecret: 'segredo-exclusivo-de-teste'
    });
    const rotaLogout = app.router.stack.find(camada => camada.route?.path === '/logout').route;
    const [verificarCsrf] = rotaLogout.stack.map(camada => camada.handle);
    let destruicoes = 0;
    let statusCode = null;
    let corpo = null;
    const req = {
        body: { csrfToken: 'token-inválido' },
        session: {
            csrfToken: 'a'.repeat(64),
            destroy() {
                destruicoes += 1;
            }
        }
    };
    const res = {
        status(codigo) {
            statusCode = codigo;
            return this;
        },
        send(conteudo) {
            corpo = conteudo;
            return this;
        }
    };

    verificarCsrf(req, res, () => assert.fail('CSRF inválido não deve alcançar o handler'));

    assert.equal(statusCode, 403);
    assert.equal(corpo, 'Requisição inválida.');
    assert.equal(destruicoes, 0);
});

test('exige segredo de sessão ao montar a aplicação', () => {
    assert.throws(
        () => criarApp({ db: criarDbFake() }),
        /SESSION_SECRET deve ser definido no ambiente\./
    );
});

test('mantém a entrada mínima e listen apenas no bootstrap', () => {
    const raizProjeto = path.resolve(__dirname, '..');
    const codigoApp = fs.readFileSync(path.join(raizProjeto, 'src', 'app.js'), 'utf8');
    const codigoEntrada = fs.readFileSync(path.join(raizProjeto, 'src', 'server.js'), 'utf8');
    const codigoBootstrap = fs.readFileSync(path.join(raizProjeto, 'src', 'bootstrap.js'), 'utf8');

    for (const arquivoLegado of ['index.js', 'db.js', 'criar-adm.js']) {
        assert.equal(fs.existsSync(path.join(raizProjeto, arquivoLegado)), false);
    }

    assert.doesNotMatch(codigoApp, /\.listen\s*\(/);
    assert.doesNotMatch(codigoEntrada, /\.listen\s*\(/);
    assert.doesNotMatch(codigoEntrada, /verificarConexao|encerrarConexoes/);
    assert.match(codigoEntrada, /require\('\.\/bootstrap'\)/);
    assert.match(codigoBootstrap, /app\.listen\(porta,/);
    assert.match(codigoBootstrap, /await database\.verificarConexao\(\)/);
    assert.match(codigoBootstrap, /await database\.encerrarConexoes\(\)/);
});

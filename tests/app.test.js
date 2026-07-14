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

test('registra as 16 rotas atuais na aplicação criada', () => {
    const app = criarApp({
        db: criarDbFake(),
        sessionSecret: 'segredo-exclusivo-de-teste'
    });
    const rotas = listarRotasDaAplicacao(app);

    assert.equal(rotas.length, 16);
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
        ['GET', '/logout'],
        ['POST', '/admin/alterar-cargo'],
        ['POST', '/admin/aprovar-usuario'],
        ['POST', '/admin/recusar-usuario']
    ].map(([metodo, caminho]) => ({ metodo, caminho }))
        .sort((rotaA, rotaB) =>
            `${rotaA.caminho}:${rotaA.metodo}`.localeCompare(`${rotaB.caminho}:${rotaB.metodo}`)
        ));
});

test('exige segredo de sessão ao montar a aplicação', () => {
    assert.throws(
        () => criarApp({ db: criarDbFake() }),
        /SESSION_SECRET deve ser definido no ambiente\./
    );
});

test('mantém listen apenas no ponto de entrada', () => {
    const raizProjeto = path.resolve(__dirname, '..');
    const codigoApp = fs.readFileSync(path.join(raizProjeto, 'src', 'app.js'), 'utf8');
    const codigoEntrada = fs.readFileSync(path.join(raizProjeto, 'index.js'), 'utf8');

    assert.doesNotMatch(codigoApp, /\.listen\s*\(/);
    assert.match(codigoEntrada, /app\.listen\(3000,/);
});

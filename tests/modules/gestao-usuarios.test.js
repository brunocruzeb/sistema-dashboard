const assert = require('node:assert/strict');
const test = require('node:test');

const { verificarAdmin } = require('../../src/middlewares/autorizacao');
const { verificarCsrf } = require('../../src/middlewares/csrf');
const { registrarRotasGestaoUsuarios } = require('../../src/modules/gestao-usuarios/routes');

function criarAppFake() {
    const rotas = [];

    return {
        rotas,
        get(caminho, ...handlers) {
            rotas.push({ metodo: 'GET', caminho, handlers });
        },
        post(caminho, ...handlers) {
            rotas.push({ metodo: 'POST', caminho, handlers });
        }
    };
}

function criarResposta() {
    return {
        statusCode: null,
        corpo: null,
        redirecionamento: null,
        view: null,
        dadosView: null,
        status(codigo) {
            this.statusCode = codigo;
            return this;
        },
        send(corpo) {
            this.corpo = corpo;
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
        }
    };
}

function criarLoggerFake() {
    const erros = [];

    return {
        erros,
        error(...argumentos) {
            erros.push(argumentos);
        }
    };
}

function criarDbExecuteFake(respostas = []) {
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

function criarDbTransacionalFake(respostas = [], eventos = []) {
    const connection = {
        async beginTransaction() {
            eventos.push({ operacao: 'beginTransaction' });
        },
        async execute(sql, parametros) {
            eventos.push({ operacao: 'execute', sql, parametros });
            const resposta = respostas.shift();
            if (resposta instanceof Error) throw resposta;
            return resposta;
        },
        async commit() {
            eventos.push({ operacao: 'commit' });
        },
        async rollback() {
            eventos.push({ operacao: 'rollback' });
        },
        release() {
            eventos.push({ operacao: 'release' });
        }
    };

    return {
        eventos,
        async getConnection() {
            eventos.push({ operacao: 'getConnection' });
            return connection;
        }
    };
}

function criarRotas(opcoes = {}) {
    const app = criarAppFake();
    registrarRotasGestaoUsuarios(app, {
        db: criarDbExecuteFake(),
        env: {},
        logger: criarLoggerFake(),
        ...opcoes
    });
    return app.rotas;
}

function obterRota(rotas, metodo, caminho) {
    const rota = rotas.find(item => item.metodo === metodo && item.caminho === caminho);
    assert.ok(rota, `Rota ${metodo} ${caminho} não registrada`);
    return rota;
}

function obterHandler(rotas, metodo, caminho) {
    return obterRota(rotas, metodo, caminho).handlers.at(-1);
}

test('registra as cinco rotas com autorização administrativa e CSRF na ordem atual', () => {
    const rotas = criarRotas();

    assert.deepEqual(rotas.map(({ metodo, caminho }) => [metodo, caminho]), [
        ['POST', '/admin/alterar-cargo'],
        ['POST', '/admin/aprovar-usuario'],
        ['POST', '/admin/recusar-usuario'],
        ['GET', '/gestao-usuarios'],
        ['GET', '/gestao-usuarios/ativos']
    ]);

    for (const caminho of [
        '/admin/alterar-cargo',
        '/admin/aprovar-usuario',
        '/admin/recusar-usuario'
    ]) {
        const rota = obterRota(rotas, 'POST', caminho);
        assert.equal(rota.handlers[0], verificarAdmin);
        assert.equal(rota.handlers[1], verificarCsrf);
        assert.equal(rota.handlers.length, 3);
    }

    for (const caminho of ['/gestao-usuarios', '/gestao-usuarios/ativos']) {
        const rota = obterRota(rotas, 'GET', caminho);
        assert.equal(rota.handlers[0], verificarAdmin);
        assert.equal(rota.handlers.length, 2);
    }
});

test('aprovação bloqueia registros, confirma antes do e-mail e libera a conexão uma vez', async () => {
    const eventos = [];
    const db = criarDbTransacionalFake([
        [[{ id: 1 }, { id: 9 }]],
        [[{ email: 'pendente@example.test', cargo_id: 5 }]],
        [[{ id: 4 }]],
        [{ affectedRows: 1 }]
    ], eventos);
    const rotas = criarRotas({
        db,
        env: { SMTP_FROM: 'sistema@example.test' },
        async enviarEmail(mensagem) {
            eventos.push({ operacao: 'enviarEmail', mensagem });
            return true;
        }
    });
    const req = {
        body: { usuarioId: '25', cargoId: '4' },
        session: { usuarioId: 1 },
        get(nome) {
            assert.equal(nome, 'Referer');
            return '/gestao-usuarios';
        }
    };
    const res = criarResposta();

    await obterHandler(rotas, 'POST', '/admin/aprovar-usuario')(req, res);

    assert.deepEqual(eventos.slice(0, 8), [
        { operacao: 'getConnection' },
        { operacao: 'beginTransaction' },
        {
            operacao: 'execute',
            sql: 'SELECT id FROM usuarios WHERE cargo_id = 1 FOR UPDATE',
            parametros: undefined
        },
        {
            operacao: 'execute',
            sql: 'SELECT email, cargo_id FROM usuarios WHERE id = ? FOR UPDATE',
            parametros: [25]
        },
        {
            operacao: 'execute',
            sql: 'SELECT id FROM cargos WHERE id = ?',
            parametros: [4]
        },
        {
            operacao: 'execute',
            sql: 'UPDATE usuarios SET cargo_id = ? WHERE id = ?',
            parametros: [4, 25]
        },
        { operacao: 'commit' },
        { operacao: 'release' }
    ]);
    assert.equal(eventos[8].operacao, 'enviarEmail');
    assert.deepEqual(eventos[8].mensagem, {
        from: '"FD Técnicos" <sistema@example.test>',
        to: 'pendente@example.test',
        subject: 'Conta Aprovada!',
        text: 'Parabéns! Seu cadastro foi aprovado e seu acesso ao sistema está liberado.'
    });
    assert.equal(eventos.filter(evento => evento.operacao === 'release').length, 1);
    assert.equal(res.redirecionamento, '/gestao-usuarios');
});

test('alteração rejeita IDs inválidos antes de obter conexão', async () => {
    const eventos = [];
    const rotas = criarRotas({ db: criarDbTransacionalFake([], eventos) });
    const res = criarResposta();

    await obterHandler(rotas, 'POST', '/admin/alterar-cargo')({
        body: { usuarioId: 'inválido', novoCargoId: '2' },
        session: {},
        get: () => null
    }, res);

    assert.equal(res.statusCode, 400);
    assert.equal(res.corpo, 'Usuário ou cargo inválido.');
    assert.deepEqual(eventos, []);
});

test('alteração preserva validações de usuário, cargo e administradores', async t => {
    const cenarios = [
        {
            nome: 'usuário inexistente',
            respostas: [
                [[{ id: 1 }]],
                [[]]
            ],
            sessionUsuarioId: 1,
            status: 404,
            mensagem: 'Usuário não encontrado.'
        },
        {
            nome: 'cargo inexistente',
            respostas: [
                [[{ id: 1 }]],
                [[{ email: 'usuario@example.test', cargo_id: 2 }]],
                [[]]
            ],
            sessionUsuarioId: 1,
            status: 400,
            mensagem: 'Cargo inválido.'
        },
        {
            nome: 'próprio cargo administrativo',
            respostas: [
                [[{ id: 10 }, { id: 11 }]],
                [[{ email: 'admin@example.test', cargo_id: 1 }]],
                [[{ id: 2 }]]
            ],
            sessionUsuarioId: 10,
            status: 400,
            mensagem: 'Não é permitido alterar o próprio cargo administrativo.'
        },
        {
            nome: 'último administrador',
            respostas: [
                [[{ id: 10 }]],
                [[{ email: 'admin@example.test', cargo_id: 1 }]],
                [[{ id: 2 }]]
            ],
            sessionUsuarioId: 99,
            status: 400,
            mensagem: 'Não é permitido remover o último administrador.'
        }
    ];

    for (const cenario of cenarios) {
        await t.test(cenario.nome, async () => {
            const eventos = [];
            const db = criarDbTransacionalFake(cenario.respostas, eventos);
            const rotas = criarRotas({ db });
            const res = criarResposta();

            await obterHandler(rotas, 'POST', '/admin/alterar-cargo')({
                body: { usuarioId: '10', novoCargoId: '2' },
                session: { usuarioId: cenario.sessionUsuarioId },
                get: () => null
            }, res);

            assert.equal(res.statusCode, cenario.status);
            assert.equal(res.corpo, cenario.mensagem);
            assert.equal(eventos.filter(evento => evento.operacao === 'rollback').length, 1);
            assert.equal(eventos.filter(evento => evento.operacao === 'commit').length, 0);
            assert.equal(eventos.filter(evento => evento.operacao === 'release').length, 1);
            assert.equal(
                eventos.some(evento => evento.sql === 'UPDATE usuarios SET cargo_id = ? WHERE id = ?'),
                false
            );
        });
    }
});

test('falha transacional executa rollback, libera a conexão e responde sem detalhes internos', async () => {
    const erro = new Error('falha simulada');
    const eventos = [];
    const logger = criarLoggerFake();
    const db = criarDbTransacionalFake([
        [[{ id: 1 }, { id: 2 }]],
        [[{ email: 'usuario@example.test', cargo_id: 2 }]],
        [[{ id: 4 }]],
        erro
    ], eventos);
    const rotas = criarRotas({ db, logger });
    const res = criarResposta();

    await obterHandler(rotas, 'POST', '/admin/alterar-cargo')({
        body: { usuarioId: '20', novoCargoId: '4' },
        session: { usuarioId: 1 },
        get: () => null
    }, res);

    assert.equal(eventos.filter(evento => evento.operacao === 'rollback').length, 1);
    assert.equal(eventos.filter(evento => evento.operacao === 'commit').length, 0);
    assert.equal(eventos.filter(evento => evento.operacao === 'release').length, 1);
    assert.deepEqual(logger.erros, [[erro]]);
    assert.equal(res.statusCode, 500);
    assert.equal(res.corpo, 'Erro ao processar.');
});

test('recusa valida o ID e exclui somente usuário ainda pendente', async t => {
    await t.test('ID inválido', async () => {
        const db = criarDbExecuteFake();
        const rotas = criarRotas({ db });
        const res = criarResposta();

        await obterHandler(rotas, 'POST', '/admin/recusar-usuario')({
            body: { usuarioId: '0' }
        }, res);

        assert.equal(res.statusCode, 400);
        assert.equal(res.corpo, 'Usuário inválido.');
        assert.deepEqual(db.chamadas, []);
    });

    await t.test('usuário pendente', async () => {
        const db = criarDbExecuteFake([[{ affectedRows: 1 }]]);
        const rotas = criarRotas({ db });
        const res = criarResposta();

        await obterHandler(rotas, 'POST', '/admin/recusar-usuario')({
            body: { usuarioId: '31' }
        }, res);

        assert.deepEqual(db.chamadas, [{
            sql: 'DELETE FROM usuarios WHERE id = ? AND cargo_id = 5',
            parametros: [31]
        }]);
        assert.equal(res.redirecionamento, '/gestao-usuarios');
    });

    await t.test('usuário não pendente ou inexistente', async () => {
        const db = criarDbExecuteFake([[{ affectedRows: 0 }]]);
        const rotas = criarRotas({ db });
        const res = criarResposta();

        await obterHandler(rotas, 'POST', '/admin/recusar-usuario')({
            body: { usuarioId: '32' }
        }, res);

        assert.equal(res.statusCode, 404);
        assert.equal(res.corpo, 'Usuário pendente não encontrado.');
    });
});

test('listagens preservam consultas e contratos das views', async () => {
    const pendentes = [{ id: 5, nome: 'Pendente', email: 'pendente@example.test' }];
    const ativos = [{ id: 6, nome: 'Ativo', email: 'ativo@example.test', cargo_id: 2 }];
    const cargos = [{ id: 1, nome: 'adm' }, { id: 2, nome: 'gerente' }];
    const db = criarDbExecuteFake([
        [pendentes],
        [cargos],
        [ativos],
        [cargos]
    ]);
    const rotas = criarRotas({ db });
    const resPendentes = criarResposta();
    const resAtivos = criarResposta();

    await obterHandler(rotas, 'GET', '/gestao-usuarios')({}, resPendentes);
    await obterHandler(rotas, 'GET', '/gestao-usuarios/ativos')({}, resAtivos);

    assert.deepEqual(db.chamadas, [
        { sql: 'SELECT id, nome, email FROM usuarios WHERE cargo_id = 5', parametros: undefined },
        { sql: 'SELECT id, nome FROM cargos', parametros: undefined },
        { sql: 'SELECT id, nome, email, cargo_id FROM usuarios WHERE cargo_id != 5', parametros: undefined },
        { sql: 'SELECT id, nome FROM cargos', parametros: undefined }
    ]);
    assert.equal(resPendentes.view, 'gestao-usuarios');
    assert.deepEqual(resPendentes.dadosView, {
        paginaAtiva: 'gestao',
        pendentes,
        cargos,
        tituloPagina: 'Gestão de Acesso',
        subtituloPagina: 'PENDENTES'
    });
    assert.equal(resAtivos.view, 'gestao-ativos');
    assert.deepEqual(resAtivos.dadosView, {
        paginaAtiva: 'gestao',
        ativos,
        cargos,
        tituloPagina: 'Gestão de Acesso',
        subtituloPagina: 'USUÁRIOS ATIVOS'
    });
});

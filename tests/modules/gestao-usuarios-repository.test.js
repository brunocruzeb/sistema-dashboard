const assert = require('node:assert/strict');
const test = require('node:test');

const {
    criarGestaoUsuariosRepository
} = require('../../src/modules/gestao-usuarios/repository');

function criarDbTransacionalFake(respostas, eventos) {
    const connection = {
        async beginTransaction() {
            eventos.push({ operacao: 'beginTransaction' });
        },
        async execute(sql, parametros) {
            eventos.push({ operacao: 'execute', sql, parametros });
            return respostas.shift();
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
        async getConnection() {
            eventos.push({ operacao: 'getConnection' });
            return connection;
        }
    };
}

function criarDbExecuteFake(respostas) {
    const chamadas = [];

    return {
        chamadas,
        async execute(sql, parametros) {
            chamadas.push({ sql, parametros });
            return respostas.shift();
        }
    };
}

test('concentra a atualização de cargo na transação atual', async () => {
    const eventos = [];
    const usuario = { email: 'pessoa@example.test', cargo_id: 5 };
    const db = criarDbTransacionalFake([
        [[{ id: 1 }, { id: 2 }]],
        [[usuario]],
        [[{ id: 4 }]],
        [{ affectedRows: 1 }]
    ], eventos);
    const repositorio = criarGestaoUsuariosRepository({ db });

    const resultado = await repositorio.executarEmTransacao(async transacao => {
        const administradores = await transacao.listarAdministradoresComBloqueio();
        const usuarioBloqueado = await transacao.buscarUsuarioComBloqueio(25);
        const cargoExiste = await transacao.cargoExiste(4);
        await transacao.atualizarCargo(25, 4);
        return { administradores, usuarioBloqueado, cargoExiste };
    });

    assert.deepEqual(resultado, {
        administradores: [{ id: 1 }, { id: 2 }],
        usuarioBloqueado: usuario,
        cargoExiste: true
    });
    assert.deepEqual(eventos, [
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
});

test('concentra exclusão e listagens com o SQL parametrizado atual', async () => {
    const pendentes = [{ id: 5 }];
    const ativos = [{ id: 6 }];
    const cargos = [{ id: 1 }];
    const db = criarDbExecuteFake([
        [{ affectedRows: 1 }],
        [pendentes],
        [cargos],
        [ativos],
        [cargos]
    ]);
    const repositorio = criarGestaoUsuariosRepository({ db });

    assert.equal(await repositorio.recusarUsuarioPendente(31), 1);
    assert.equal(await repositorio.listarPendentes(), pendentes);
    assert.equal(await repositorio.listarCargos(), cargos);
    assert.equal(await repositorio.listarAtivos(), ativos);
    assert.equal(await repositorio.listarCargos(), cargos);

    assert.deepEqual(db.chamadas, [
        {
            sql: 'DELETE FROM usuarios WHERE id = ? AND cargo_id = 5',
            parametros: [31]
        },
        { sql: 'SELECT id, nome, email FROM usuarios WHERE cargo_id = 5', parametros: undefined },
        { sql: 'SELECT id, nome FROM cargos', parametros: undefined },
        { sql: 'SELECT id, nome, email, cargo_id FROM usuarios WHERE cargo_id != 5', parametros: undefined },
        { sql: 'SELECT id, nome FROM cargos', parametros: undefined }
    ]);
});

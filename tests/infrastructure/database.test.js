const assert = require('node:assert/strict');
const test = require('node:test');

const { criarClienteBanco } = require('../../src/infrastructure/database');

function criarMysqlFake({ erroConexao = null } = {}) {
    const chamadas = [];
    const conexao = {
        release() {
            chamadas.push(['release']);
        }
    };
    const db = {
        async getConnection() {
            chamadas.push(['getConnection']);
            if (erroConexao) throw erroConexao;
            return conexao;
        },
        async end() {
            chamadas.push(['end']);
        }
    };
    const mysqlApi = {
        createPool(configuracao) {
            chamadas.push(['createPool', configuracao]);
            return {
                promise() {
                    chamadas.push(['promise']);
                    return db;
                }
            };
        }
    };

    return { chamadas, db, mysqlApi };
}

const envValido = {
    DB_HOST: 'db.example.test',
    DB_PORT: '3307',
    DB_USER: 'usuario-de-teste',
    DB_PASSWORD: 'senha-de-teste',
    DB_NAME: 'banco_de_teste'
};

test('cria o pool sem abrir conexão como efeito colateral', () => {
    const { chamadas, db, mysqlApi } = criarMysqlFake();

    const cliente = criarClienteBanco({ mysqlApi, env: envValido });

    assert.equal(cliente.db, db);
    assert.deepEqual(chamadas, [
        ['createPool', {
            host: 'db.example.test',
            port: 3307,
            user: 'usuario-de-teste',
            password: 'senha-de-teste',
            database: 'banco_de_teste',
            waitForConnections: true,
            connectionLimit: 10,
            queueLimit: 0
        }],
        ['promise']
    ]);
});

test('verifica a conexão e libera o recurso somente quando solicitado', async () => {
    const { chamadas, mysqlApi } = criarMysqlFake();
    const cliente = criarClienteBanco({ mysqlApi, env: envValido });

    await cliente.verificarConexao();

    assert.deepEqual(chamadas.slice(2), [
        ['getConnection'],
        ['release']
    ]);
});

test('propaga falha da verificação sem tentar liberar conexão inexistente', async () => {
    const erroConexao = new Error('falha simulada');
    const { chamadas, mysqlApi } = criarMysqlFake({ erroConexao });
    const cliente = criarClienteBanco({ mysqlApi, env: envValido });

    await assert.rejects(cliente.verificarConexao(), erroConexao);

    assert.deepEqual(chamadas.slice(2), [['getConnection']]);
});

test('encerra o pool somente quando solicitado', async () => {
    const { chamadas, mysqlApi } = criarMysqlFake();
    const cliente = criarClienteBanco({ mysqlApi, env: envValido });

    await cliente.encerrarConexoes();

    assert.deepEqual(chamadas.slice(2), [['end']]);
});

test('mantém a validação das variáveis obrigatórias antes de criar o pool', () => {
    const { chamadas, mysqlApi } = criarMysqlFake();

    assert.throws(
        () => criarClienteBanco({ mysqlApi, env: {} }),
        /DB_USER, DB_PASSWORD e DB_NAME devem ser definidos no ambiente\./
    );
    assert.deepEqual(chamadas, []);
});

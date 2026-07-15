const assert = require('node:assert/strict');
const test = require('node:test');

const {
    criarConfiguracao,
    executar,
    inspecionarSchema
} = require('../../scripts/inspect-schema');

const envValido = {
    DB_HOST: 'db.example.test',
    DB_PORT: '3307',
    DB_USER: 'usuario',
    DB_PASSWORD: 'senha',
    DB_NAME: 'banco'
};

test('configura conexão de inspeção sem múltiplas instruções', () => {
    assert.deepEqual(criarConfiguracao(envValido), {
        host: 'db.example.test',
        port: 3307,
        user: 'usuario',
        password: 'senha',
        database: 'banco',
        multipleStatements: false
    });
});

test('inspeciona somente metadados e versão do banco', async () => {
    const consultas = [];
    const respostas = [
        [[{ versao: '10.11.14', banco: 'banco' }]],
        [[{ table_name: 'usuarios' }]],
        [[{ table_name: 'usuarios', column_name: 'id' }]],
        [[{ table_name: 'usuarios', index_name: 'PRIMARY' }]],
        [[{ table_name: 'usuarios', constraint_name: 'PRIMARY' }]],
        [[{ table_name: 'usuarios', constraint_name: 'usuarios_ibfk_1' }]]
    ];
    const conexao = {
        async query(sql) {
            consultas.push(sql);
            return respostas.shift();
        }
    };

    const resultado = await inspecionarSchema(conexao);

    assert.equal(consultas.length, 6);
    assert.equal(consultas.every(sql => /^\s*SELECT\b/i.test(sql)), true);
    assert.equal(resultado.ambiente.versao, '10.11.14');
    assert.equal(resultado.tabelas[0].table_name, 'usuarios');
});

test('fecha a conexão de inspeção depois de produzir o relatório', async () => {
    let encerrou = false;
    const logs = [];
    const conexao = {
        async query() {
            return [[]];
        },
        async end() {
            encerrou = true;
        }
    };

    await executar({
        env: envValido,
        mysqlApi: { createConnection: async () => conexao },
        logger: { log: valor => logs.push(valor) }
    });

    assert.equal(encerrou, true);
    assert.equal(logs.length, 1);
});

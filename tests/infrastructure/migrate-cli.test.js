const assert = require('node:assert/strict');
const test = require('node:test');

const {
    criarConfiguracao,
    executar,
    lerQuantidade
} = require('../../scripts/migrate');

const envValido = {
    DB_HOST: 'db.example.test',
    DB_PORT: '3307',
    DB_USER: 'usuario',
    DB_PASSWORD: 'senha',
    DB_NAME: 'banco'
};

test('cria configuração explícita sem habilitar múltiplas instruções SQL', () => {
    assert.deepEqual(criarConfiguracao(envValido), {
        host: 'db.example.test',
        port: 3307,
        user: 'usuario',
        password: 'senha',
        database: 'banco',
        multipleStatements: false
    });
    assert.throws(() => criarConfiguracao({}), /DB_USER, DB_PASSWORD e DB_NAME/);
});

test('interpreta quantidade e exige confirmação para rollback antes de conectar', async () => {
    assert.equal(lerQuantidade([]), 1);
    assert.equal(lerQuantidade(['--quantidade=3']), 3);

    let conectou = false;
    await assert.rejects(
        executar({
            argumentos: ['down'],
            env: envValido,
            mysqlApi: { createConnection: async () => { conectou = true; } }
        }),
        /--confirmar/
    );
    assert.equal(conectou, false);
});

test('exige liberação adicional para rollback em produção', async () => {
    await assert.rejects(
        executar({
            argumentos: ['down', '--confirmar'],
            env: { ...envValido, NODE_ENV: 'production' },
            mysqlApi: { createConnection: async () => assert.fail('não deve conectar') }
        }),
        /MIGRATIONS_ALLOW_DOWN=sim/
    );
});

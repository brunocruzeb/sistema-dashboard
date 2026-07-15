const assert = require('node:assert/strict');
const test = require('node:test');

const {
    CHECKSUM_ESPERADO,
    MIGRATION_ID,
    obterMigrationAlvo,
    validarConfirmacao,
    validarEstruturaRecuperacaoSenha
} = require('../../src/infrastructure/adocao-migration-recuperacao-senha');
const {
    OPCAO_CONFIRMACAO,
    executar,
    lerConfirmacao
} = require('../../scripts/adopt-password-reset-migration');
const { carregarMigrations } = require('../../src/infrastructure/migrations');

function criarEstruturaValida() {
    return {
        colunas: [
            { nome: 'reset_expires_at', tipo: 'datetime', aceitaNull: 'YES' },
            { nome: 'reset_token_hash', tipo: 'char(64)', aceitaNull: 'YES' }
        ],
        indices: [{
            nome: 'uq_usuarios_reset_token_hash',
            naoUnico: 0,
            posicao: 1,
            coluna: 'reset_token_hash',
            prefixo: null
        }]
    };
}

test('aceita somente a confirmação explícita com o ID fixo da migration', async () => {
    assert.doesNotThrow(() => validarConfirmacao(MIGRATION_ID));
    assert.throws(() => validarConfirmacao(null), /confirmação explícita/);
    assert.throws(() => validarConfirmacao('outra_migration'), /confirmação explícita/);
    assert.equal(lerConfirmacao([`${OPCAO_CONFIRMACAO}${MIGRATION_ID}`]), MIGRATION_ID);
    assert.equal(lerConfirmacao(['--confirmar']), null);

    let conectou = false;
    await assert.rejects(
        executar({
            argumentos: [],
            mysqlApi: { createConnection: async () => { conectou = true; } }
        }),
        /confirmação explícita/
    );
    assert.equal(conectou, false);
});

test('valida exatamente colunas, tipos, nulabilidade e índice único esperados', () => {
    assert.doesNotThrow(() => validarEstruturaRecuperacaoSenha(criarEstruturaValida()));

    const incompleta = criarEstruturaValida();
    incompleta.colunas.pop();
    assert.throws(
        () => validarEstruturaRecuperacaoSenha(incompleta),
        /duas colunas/
    );

    const tipoDivergente = criarEstruturaValida();
    tipoDivergente.colunas[1].tipo = 'varchar(64)';
    assert.throws(
        () => validarEstruturaRecuperacaoSenha(tipoDivergente),
        /CHAR\(64\)/
    );

    const nulabilidadeDivergente = criarEstruturaValida();
    nulabilidadeDivergente.colunas[0].aceitaNull = 'NO';
    assert.throws(
        () => validarEstruturaRecuperacaoSenha(nulabilidadeDivergente),
        /deve aceitar NULL/
    );

    const indiceDivergente = criarEstruturaValida();
    indiceDivergente.indices[0].naoUnico = 1;
    assert.throws(
        () => validarEstruturaRecuperacaoSenha(indiceDivergente),
        /índice único integral/
    );
});

test('aceita o checksum versionado conhecido e recusa conteúdo alterado', async () => {
    const migrations = await carregarMigrations();
    const migration = obterMigrationAlvo(migrations);
    assert.equal(migration.id, MIGRATION_ID);
    assert.equal(migration.checksum, CHECKSUM_ESPERADO);

    assert.throws(() => obterMigrationAlvo([{
        ...migration,
        sqlUp: `${migration.sqlUp}\n-- alterada`
    }]), /Checksum divergente/);
});

const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');

const {
    calcularChecksum,
    carregarMigrations,
    criarExecutorMigrations
} = require('../../src/infrastructure/migrations');

async function criarDiretorioTemporario() {
    return fs.mkdtemp(path.join(os.tmpdir(), 'sistema-dashboard-migrations-unit-'));
}

test('carrega par versionado, ordena migrations e calcula checksum do SQL de aplicação', async t => {
    const diretorio = await criarDiretorioTemporario();
    t.after(() => fs.rm(diretorio, { recursive: true, force: true }));

    await Promise.all([
        fs.writeFile(path.join(diretorio, '20260715_002_segunda.sql'), 'SELECT 2;\n'),
        fs.writeFile(path.join(diretorio, '20260715_002_segunda.rollback.sql'), 'SELECT -2;\n'),
        fs.writeFile(path.join(diretorio, '20260714_001_primeira.sql'), 'SELECT 1;\n'),
        fs.writeFile(path.join(diretorio, '20260714_001_primeira.rollback.sql'), 'SELECT -1;\n')
    ]);

    const migrations = await carregarMigrations({ diretorio });

    assert.deepEqual(migrations.map(migration => migration.id), [
        '20260714_001_primeira',
        '20260715_002_segunda'
    ]);
    assert.equal(migrations[0].checksum, calcularChecksum('SELECT 1;\n'));
    assert.equal(migrations[0].sqlDown, 'SELECT -1;\n');
});

test('recusa migration sem rollback correspondente', async t => {
    const diretorio = await criarDiretorioTemporario();
    t.after(() => fs.rm(diretorio, { recursive: true, force: true }));
    await fs.writeFile(path.join(diretorio, '20260714_001_sem_rollback.sql'), 'SELECT 1;\n');

    await assert.rejects(
        carregarMigrations({ diretorio }),
        /Rollback ausente para a migration 20260714_001_sem_rollback\./
    );
});

test('recusa arquivos fora da convenção no diretório de migrations', async t => {
    const diretorio = await criarDiretorioTemporario();
    t.after(() => fs.rm(diretorio, { recursive: true, force: true }));
    await fs.writeFile(path.join(diretorio, 'migration-sem-versao.sql'), 'SELECT 1;\n');

    await assert.rejects(
        carregarMigrations({ diretorio }),
        /Arquivo inválido no diretório de migrations/
    );
});

test('exige conexão compatível e quantidade positiva de rollbacks', async () => {
    assert.throws(() => criarExecutorMigrations({ conexao: null }), /conexão compatível/);

    const executor = criarExecutorMigrations({
        conexao: { query: async () => { throw new Error('não deveria consultar'); } },
        carregar: async () => []
    });

    await assert.rejects(executor.reverter({ quantidade: 0 }), /inteiro positivo/);
});

test('recusa checksum alterado e histórico aplicado fora da ordem', async () => {
    const migrations = [
        { id: '20260714_001_primeira', checksum: 'a'.repeat(64) },
        { id: '20260715_001_segunda', checksum: 'b'.repeat(64) }
    ];

    function criarConexao(aplicadas) {
        return {
            async query(sql) {
                if (sql.includes('GET_LOCK')) return [[{ adquirido: 1 }]];
                if (sql.includes('RELEASE_LOCK')) return [[]];
                if (sql.includes('information_schema.tables')) return [[{ total: 1 }]];
                if (sql.includes('SELECT id, checksum, applied_at')) return [aplicadas];
                throw new Error(`Consulta inesperada: ${sql}`);
            }
        };
    }

    const checksumAlterado = criarExecutorMigrations({
        conexao: criarConexao([{ id: migrations[0].id, checksum: 'c'.repeat(64), applied_at: null }]),
        carregar: async () => migrations
    });
    await assert.rejects(checksumAlterado.obterEstado(), /Checksum divergente/);

    const foraDeOrdem = criarExecutorMigrations({
        conexao: criarConexao([{ id: migrations[1].id, checksum: migrations[1].checksum, applied_at: null }]),
        carregar: async () => migrations
    });
    await assert.rejects(foraDeOrdem.obterEstado(), /Histórico fora de ordem/);
});

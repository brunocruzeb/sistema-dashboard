const path = require('node:path');

const {
    buscarMigrationsAplicadas,
    calcularChecksum,
    carregarMigrations,
    executarComLockMigrations,
    garantirTabelaHistorico,
    validarHistorico
} = require('./migrations');

const MIGRATION_ID = '20260714_001_adiciona_recuperacao_senha';
const CHECKSUM_ESPERADO = '572c95a45cbb5f1bc8f45bac9d73f279ab52cf1296635d0a41899336d7591692';
const NOME_INDICE = 'uq_usuarios_reset_token_hash';

function validarConfirmacao(confirmacao) {
    if (confirmacao !== MIGRATION_ID) {
        throw new Error(`A adoção exige confirmação explícita com o ID ${MIGRATION_ID}.`);
    }
}

function validarEstruturaRecuperacaoSenha({ colunas, indices }) {
    const colunasPorNome = new Map(colunas.map(coluna => [coluna.nome, coluna]));
    const tokenHash = colunasPorNome.get('reset_token_hash');
    const expiracao = colunasPorNome.get('reset_expires_at');

    if (colunas.length !== 2 || !tokenHash || !expiracao) {
        throw new Error('Schema incompatível: as duas colunas de recuperação de senha devem existir.');
    }
    if (String(tokenHash.tipo).toLowerCase() !== 'char(64)') {
        throw new Error('Schema incompatível: reset_token_hash deve possuir tipo CHAR(64).');
    }
    if (tokenHash.aceitaNull !== 'YES') {
        throw new Error('Schema incompatível: reset_token_hash deve aceitar NULL.');
    }
    if (String(expiracao.tipo).toLowerCase() !== 'datetime') {
        throw new Error('Schema incompatível: reset_expires_at deve possuir tipo DATETIME.');
    }
    if (expiracao.aceitaNull !== 'YES') {
        throw new Error('Schema incompatível: reset_expires_at deve aceitar NULL.');
    }

    const [indice] = indices;
    if (
        indices.length !== 1
        || indice.nome !== NOME_INDICE
        || Number(indice.naoUnico) !== 0
        || Number(indice.posicao) !== 1
        || indice.coluna !== 'reset_token_hash'
        || indice.prefixo !== null
    ) {
        throw new Error(`Schema incompatível: ${NOME_INDICE} deve ser um índice único integral de reset_token_hash.`);
    }
}

function obterMigrationAlvo(migrations) {
    const indice = migrations.findIndex(migration => migration.id === MIGRATION_ID);
    if (indice === -1) {
        throw new Error(`Migration versionada não encontrada: ${MIGRATION_ID}.`);
    }
    if (indice !== 0) {
        throw new Error(`A adoção foi recusada porque ${MIGRATION_ID} não é a primeira migration versionada.`);
    }

    const migration = migrations[indice];
    const checksumCalculado = calcularChecksum(migration.sqlUp);
    if (migration.checksum !== checksumCalculado || checksumCalculado !== CHECKSUM_ESPERADO) {
        throw new Error(`Checksum divergente para a migration ${MIGRATION_ID}.`);
    }

    return migration;
}

async function buscarEstruturaRecuperacaoSenha(conexao) {
    const [colunas] = await conexao.query(`
        SELECT column_name AS nome,
               column_type AS tipo,
               is_nullable AS aceitaNull
          FROM information_schema.columns
         WHERE table_schema = DATABASE()
           AND table_name = 'usuarios'
           AND column_name IN ('reset_token_hash', 'reset_expires_at')
         ORDER BY column_name
    `);
    const [indices] = await conexao.query(`
        SELECT index_name AS nome,
               non_unique AS naoUnico,
               seq_in_index AS posicao,
               column_name AS coluna,
               sub_part AS prefixo
          FROM information_schema.statistics
         WHERE table_schema = DATABASE()
           AND table_name = 'usuarios'
           AND index_name = ?
         ORDER BY seq_in_index
    `, [NOME_INDICE]);

    return { colunas, indices };
}

async function adotarMigrationRecuperacaoSenha({
    conexao,
    confirmacao,
    carregar = carregarMigrations,
    diretorio = path.resolve(__dirname, '../../migrations')
}) {
    if (!conexao || typeof conexao.query !== 'function') {
        throw new TypeError('Uma conexão compatível com mysql2 deve ser informada.');
    }
    validarConfirmacao(confirmacao);

    return executarComLockMigrations(conexao, async () => {
        const migrations = await carregar({ diretorio });
        const migration = obterMigrationAlvo(migrations);
        const estrutura = await buscarEstruturaRecuperacaoSenha(conexao);
        validarEstruturaRecuperacaoSenha(estrutura);

        const aplicadas = await buscarMigrationsAplicadas(conexao);
        validarHistorico(migrations, aplicadas);
        if (aplicadas.some(aplicada => aplicada.id === MIGRATION_ID)) {
            return { id: MIGRATION_ID, adotada: false, jaRegistrada: true };
        }

        await garantirTabelaHistorico(conexao);
        await conexao.query(
            'INSERT INTO schema_migrations (id, checksum) VALUES (?, ?)',
            [MIGRATION_ID, migration.checksum]
        );

        return { id: MIGRATION_ID, adotada: true, jaRegistrada: false };
    });
}

module.exports = {
    CHECKSUM_ESPERADO,
    MIGRATION_ID,
    NOME_INDICE,
    adotarMigrationRecuperacaoSenha,
    obterMigrationAlvo,
    validarConfirmacao,
    validarEstruturaRecuperacaoSenha
};

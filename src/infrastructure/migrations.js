const crypto = require('node:crypto');
const fs = require('node:fs/promises');
const path = require('node:path');

const NOME_TABELA_HISTORICO = 'schema_migrations';
const NOME_LOCK = 'sistema_dashboard_schema_migrations';
const PADRAO_MIGRATION = /^(\d{8}_\d{3}_[a-z0-9_-]+)\.sql$/;

function calcularChecksum(conteudo) {
    return crypto.createHash('sha256').update(conteudo).digest('hex');
}

async function carregarMigrations({
    diretorio = path.resolve(__dirname, '../../migrations'),
    fsApi = fs
} = {}) {
    const nomes = await fsApi.readdir(diretorio);
    const migrations = [];

    for (const nomeArquivo of nomes.sort()) {
        if (nomeArquivo.endsWith('.rollback.sql')) continue;

        const correspondencia = PADRAO_MIGRATION.exec(nomeArquivo);
        if (!correspondencia) {
            throw new Error(`Arquivo inválido no diretório de migrations: ${nomeArquivo}`);
        }

        const id = correspondencia[1];
        const caminhoUp = path.join(diretorio, nomeArquivo);
        const caminhoDown = path.join(diretorio, `${id}.rollback.sql`);
        const [sqlUp, sqlDown] = await Promise.all([
            fsApi.readFile(caminhoUp, 'utf8'),
            fsApi.readFile(caminhoDown, 'utf8').catch(erro => {
                if (erro.code === 'ENOENT') {
                    throw new Error(`Rollback ausente para a migration ${id}.`);
                }
                throw erro;
            })
        ]);

        if (!sqlUp.trim() || !sqlDown.trim()) {
            throw new Error(`Migration e rollback devem possuir SQL: ${id}.`);
        }

        migrations.push({
            id,
            checksum: calcularChecksum(sqlUp),
            sqlUp,
            sqlDown
        });
    }

    if (migrations.length === 0) {
        throw new Error('Nenhuma migration versionada foi encontrada.');
    }

    return migrations;
}

function criarExecutorMigrations({
    conexao,
    carregar = carregarMigrations,
    diretorio
}) {
    if (!conexao || typeof conexao.query !== 'function') {
        throw new TypeError('Uma conexão compatível com mysql2 deve ser informada.');
    }

    async function tabelaHistoricoExiste() {
        const [linhas] = await conexao.query(
            `SELECT COUNT(*) AS total
               FROM information_schema.tables
              WHERE table_schema = DATABASE()
                AND table_name = ?`,
            [NOME_TABELA_HISTORICO]
        );

        return Number(linhas[0].total) === 1;
    }

    async function garantirTabelaHistorico() {
        await conexao.query(`
            CREATE TABLE IF NOT EXISTS schema_migrations (
                id VARCHAR(191) NOT NULL,
                checksum CHAR(64) NOT NULL,
                applied_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
                PRIMARY KEY (id)
            ) ENGINE=InnoDB
        `);
    }

    async function buscarAplicadas() {
        if (!await tabelaHistoricoExiste()) return [];

        const [linhas] = await conexao.query(`
            SELECT id, checksum, applied_at
              FROM schema_migrations
             ORDER BY id
        `);

        return linhas.map(linha => ({
            id: linha.id,
            checksum: linha.checksum,
            appliedAt: linha.applied_at
        }));
    }

    function validarHistorico(migrations, aplicadas) {
        const migrationsPorId = new Map(migrations.map(migration => [migration.id, migration]));
        const idsAplicados = new Set(aplicadas.map(aplicada => aplicada.id));
        let encontrouPendente = false;

        for (const aplicada of aplicadas) {
            const migration = migrationsPorId.get(aplicada.id);
            if (!migration) {
                throw new Error(`Migration aplicada não existe no repositório: ${aplicada.id}.`);
            }
            if (migration.checksum !== aplicada.checksum) {
                throw new Error(`Checksum divergente para a migration já aplicada: ${aplicada.id}.`);
            }
        }

        for (const migration of migrations) {
            if (!idsAplicados.has(migration.id)) {
                encontrouPendente = true;
                continue;
            }
            if (encontrouPendente) {
                throw new Error(`Histórico fora de ordem antes da migration aplicada: ${migration.id}.`);
            }
        }
    }

    async function obterEstado() {
        return executarComLock(async () => {
            const [migrations, aplicadas] = await Promise.all([
                carregar({ diretorio }),
                buscarAplicadas()
            ]);
            validarHistorico(migrations, aplicadas);
            const aplicadasPorId = new Map(aplicadas.map(aplicada => [aplicada.id, aplicada]));

            return migrations.map(migration => ({
                id: migration.id,
                checksum: migration.checksum,
                aplicada: aplicadasPorId.has(migration.id),
                aplicadaEm: aplicadasPorId.get(migration.id)?.appliedAt || null
            }));
        });
    }

    async function adquirirLock() {
        const [linhas] = await conexao.query('SELECT GET_LOCK(?, 10) AS adquirido', [NOME_LOCK]);
        if (Number(linhas[0].adquirido) !== 1) {
            throw new Error('Não foi possível adquirir o lock exclusivo de migrations.');
        }
    }

    async function liberarLock() {
        await conexao.query('SELECT RELEASE_LOCK(?)', [NOME_LOCK]);
    }

    async function executarComLock(operacao) {
        await adquirirLock();
        try {
            return await operacao();
        } finally {
            await liberarLock();
        }
    }

    async function aplicarPendentes() {
        return executarComLock(async () => {
            const migrations = await carregar({ diretorio });
            await garantirTabelaHistorico();
            const aplicadas = await buscarAplicadas();
            validarHistorico(migrations, aplicadas);
            const idsAplicados = new Set(aplicadas.map(aplicada => aplicada.id));
            const executadas = [];

            for (const migration of migrations) {
                if (idsAplicados.has(migration.id)) continue;

                await conexao.query(migration.sqlUp);
                await conexao.query(
                    'INSERT INTO schema_migrations (id, checksum) VALUES (?, ?)',
                    [migration.id, migration.checksum]
                );
                executadas.push(migration.id);
            }

            return executadas;
        });
    }

    async function reverter({ quantidade = 1 } = {}) {
        if (!Number.isSafeInteger(quantidade) || quantidade < 1) {
            throw new TypeError('A quantidade de rollbacks deve ser um inteiro positivo.');
        }

        return executarComLock(async () => {
            const migrations = await carregar({ diretorio });
            const aplicadas = await buscarAplicadas();
            validarHistorico(migrations, aplicadas);
            const migrationsPorId = new Map(migrations.map(migration => [migration.id, migration]));
            const alvos = aplicadas.slice(-quantidade).reverse();
            const revertidas = [];

            for (const aplicada of alvos) {
                const migration = migrationsPorId.get(aplicada.id);
                await conexao.query(migration.sqlDown);
                await conexao.query('DELETE FROM schema_migrations WHERE id = ?', [migration.id]);
                revertidas.push(migration.id);
            }

            return revertidas;
        });
    }

    return {
        aplicarPendentes,
        obterEstado,
        reverter
    };
}

module.exports = {
    NOME_TABELA_HISTORICO,
    calcularChecksum,
    carregarMigrations,
    criarExecutorMigrations
};

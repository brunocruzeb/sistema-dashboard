const assert = require('node:assert/strict');
const { spawn, spawnSync } = require('node:child_process');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');
const mysql = require('mysql2/promise');

const { criarExecutorMigrations } = require('../src/infrastructure/migrations');
const {
    CHECKSUM_ESPERADO,
    MIGRATION_ID,
    adotarMigrationRecuperacaoSenha
} = require('../src/infrastructure/adocao-migration-recuperacao-senha');

const RAIZ = path.resolve(__dirname, '..');
const MIGRATION_SESSOES_ID = '20260715_002_cria_sessoes';

async function aguardarBanco(socketPath, processo, logPath) {
    let ultimoErro;
    for (let tentativa = 0; tentativa < 100; tentativa += 1) {
        if (processo.exitCode !== null) {
            const log = await fs.readFile(logPath, 'utf8').catch(() => 'log indisponível');
            throw new Error(`MariaDB isolado encerrou antes de iniciar:\n${log}`);
        }

        try {
            const conexao = await mysql.createConnection({ socketPath, user: 'root' });
            await conexao.end();
            return;
        } catch (erro) {
            ultimoErro = erro;
            await new Promise(resolve => setTimeout(resolve, 50));
        }
    }

    throw ultimoErro;
}

async function iniciarBancoIsolado() {
    const diretorio = await fs.mkdtemp(path.join(os.tmpdir(), 'sdb-mariadb-'));
    const dataDir = path.join(diretorio, 'data');
    const socketPath = path.join(diretorio, 'mariadb.sock');
    const pidPath = path.join(diretorio, 'mariadb.pid');
    const logPath = path.join(diretorio, 'mariadb.log');

    const inicializacao = spawnSync('mariadb-install-db', [
        '--no-defaults',
        `--datadir=${dataDir}`,
        '--auth-root-authentication-method=normal',
        '--skip-test-db',
        '--user=root'
    ], { encoding: 'utf8' });

    if (inicializacao.status !== 0) {
        throw new Error(`Falha ao inicializar MariaDB isolado: ${inicializacao.stderr}`);
    }

    const processo = spawn('mariadbd', [
        '--no-defaults',
        `--datadir=${dataDir}`,
        `--socket=${socketPath}`,
        `--pid-file=${pidPath}`,
        `--log-error=${logPath}`,
        '--skip-networking',
        '--user=root'
    ], { stdio: 'ignore' });

    await aguardarBanco(socketPath, processo, logPath);
    return { diretorio, processo, socketPath };
}

async function encerrarBancoIsolado({ diretorio, processo }) {
    async function aguardarEncerramento(limiteMs) {
        if (processo.exitCode !== null) return true;

        return new Promise(resolve => {
            const concluir = encerrou => {
                clearTimeout(temporizador);
                processo.off('exit', aoEncerrar);
                resolve(encerrou);
            };
            const aoEncerrar = () => concluir(true);
            const temporizador = setTimeout(() => concluir(false), limiteMs);
            processo.once('exit', aoEncerrar);
            if (processo.exitCode !== null) concluir(true);
        });
    }

    if (processo.exitCode === null) {
        processo.kill('SIGTERM');
        if (!await aguardarEncerramento(5000)) {
            processo.kill('SIGKILL');
            await aguardarEncerramento(5000);
        }
    }
    await fs.rm(diretorio, { recursive: true, force: true });
}

async function listarColunas(conexao) {
    const [linhas] = await conexao.query(`
        SELECT column_name
          FROM information_schema.columns
         WHERE table_schema = DATABASE()
           AND table_name = 'usuarios'
         ORDER BY ordinal_position
    `);
    return linhas.map(linha => linha.column_name);
}

async function tabelaSessoesExiste(conexao) {
    const [[{ total }]] = await conexao.query(`
        SELECT COUNT(*) AS total
          FROM information_schema.tables
         WHERE table_schema = DATABASE()
           AND table_name = 'sessoes'
    `);
    return Number(total) === 1;
}

test('valida migrations e adoção do histórico em MariaDB efêmero', { timeout: 60000 }, async t => {
    const banco = await iniciarBancoIsolado();
    t.after(() => encerrarBancoIsolado(banco));

    const admin = await mysql.createConnection({ socketPath: banco.socketPath, user: 'root' });
    await admin.query('CREATE DATABASE sistema_dashboard_migrations_test');
    await admin.query('CREATE DATABASE sistema_dashboard_schema_test');
    await admin.end();

    const configuracao = {
        socketPath: banco.socketPath,
        user: 'root',
        database: 'sistema_dashboard_migrations_test',
        multipleStatements: false
    };
    const conexaoA = await mysql.createConnection(configuracao);
    const conexaoB = await mysql.createConnection(configuracao);
    const conexaoSchema = await mysql.createConnection({
        socketPath: banco.socketPath,
        user: 'root',
        database: 'sistema_dashboard_schema_test',
        multipleStatements: true
    });
    t.after(async () => {
        await Promise.all([conexaoA.end(), conexaoB.end(), conexaoSchema.end()]);
    });

    const schemaVigente = await fs.readFile(
        path.join(RAIZ, 'schema/20260715_schema_vigente.sql'),
        'utf8'
    );
    await conexaoSchema.query(schemaVigente);
    const [[{ totalTabelas }]] = await conexaoSchema.query(`
        SELECT COUNT(*) AS totalTabelas
          FROM information_schema.tables
         WHERE table_schema = DATABASE()
    `);
    const [[{ totalReferencias }]] = await conexaoSchema.query(`
        SELECT COUNT(*) AS totalReferencias
          FROM information_schema.referential_constraints
         WHERE constraint_schema = DATABASE()
    `);
    assert.equal(totalTabelas, 9);
    assert.equal(totalReferencias, 6);

    const schemaInicial = await fs.readFile(
        path.join(__dirname, 'fixtures/schema-antes-20260714_001.sql'),
        'utf8'
    );
    const sqlMigration = await fs.readFile(
        path.join(RAIZ, `migrations/${MIGRATION_ID}.sql`),
        'utf8'
    );
    await conexaoA.query(schemaInicial);

    const executorA = criarExecutorMigrations({ conexao: conexaoA });
    const executorB = criarExecutorMigrations({ conexao: conexaoB });
    const resultados = await Promise.all([
        executorA.aplicarPendentes(),
        executorB.aplicarPendentes()
    ]);

    assert.deepEqual(resultados.flat(), [MIGRATION_ID, MIGRATION_SESSOES_ID]);
    assert.deepEqual(await listarColunas(conexaoA), [
        'id',
        'senha',
        'reset_token_hash',
        'reset_expires_at'
    ]);
    assert.equal(await tabelaSessoesExiste(conexaoA), true);

    const estado = await executorA.obterEstado();
    assert.equal(estado.length, 2);
    assert.equal(estado[0].id, MIGRATION_ID);
    assert.equal(estado[0].aplicada, true);
    assert.equal(estado[1].id, MIGRATION_SESSOES_ID);
    assert.equal(estado[1].aplicada, true);
    assert.deepEqual(await executorA.aplicarPendentes(), []);

    assert.deepEqual(await executorA.reverter(), [MIGRATION_SESSOES_ID]);
    assert.equal(await tabelaSessoesExiste(conexaoA), false);
    assert.deepEqual(await listarColunas(conexaoA), [
        'id',
        'senha',
        'reset_token_hash',
        'reset_expires_at'
    ]);
    assert.deepEqual(await executorA.reverter(), [MIGRATION_ID]);
    assert.deepEqual(await listarColunas(conexaoA), ['id', 'senha']);
    assert.equal((await executorA.obterEstado())[0].aplicada, false);

    async function criarConexaoDeCenario(nome) {
        const administracao = await mysql.createConnection({ socketPath: banco.socketPath, user: 'root' });
        await administracao.query(`CREATE DATABASE ${nome}`);
        await administracao.end();
        return mysql.createConnection({
            socketPath: banco.socketPath,
            user: 'root',
            database: nome,
            multipleStatements: false
        });
    }

    async function historicoExiste(conexao) {
        const [[{ total }]] = await conexao.query(`
            SELECT COUNT(*) AS total
              FROM information_schema.tables
             WHERE table_schema = DATABASE()
               AND table_name = 'schema_migrations'
        `);
        return Number(total) === 1;
    }

    await t.test('adota schema legado válido e é idempotente quando o histórico já existe', async () => {
        const conexao = await criarConexaoDeCenario('adocao_valida_test');
        try {
            await conexao.query(schemaInicial);
            await conexao.query(sqlMigration);

            const primeira = await adotarMigrationRecuperacaoSenha({
                conexao,
                confirmacao: MIGRATION_ID
            });
            const segunda = await adotarMigrationRecuperacaoSenha({
                conexao,
                confirmacao: MIGRATION_ID
            });

            assert.deepEqual(primeira, { id: MIGRATION_ID, adotada: true, jaRegistrada: false });
            assert.deepEqual(segunda, { id: MIGRATION_ID, adotada: false, jaRegistrada: true });
            const [historico] = await conexao.query(
                'SELECT id, checksum FROM schema_migrations ORDER BY id'
            );
            assert.deepEqual(historico, [{ id: MIGRATION_ID, checksum: CHECKSUM_ESPERADO }]);
        } finally {
            await conexao.end();
        }
    });

    await t.test('recusa schema incompleto sem criar o histórico', async () => {
        const conexao = await criarConexaoDeCenario('adocao_incompleta_test');
        try {
            await conexao.query(schemaInicial);
            await conexao.query('ALTER TABLE usuarios ADD COLUMN reset_token_hash CHAR(64) NULL');

            await assert.rejects(
                adotarMigrationRecuperacaoSenha({ conexao, confirmacao: MIGRATION_ID }),
                /duas colunas/
            );
            assert.equal(await historicoExiste(conexao), false);
        } finally {
            await conexao.end();
        }
    });

    await t.test('recusa schema divergente sem índice único', async () => {
        const conexao = await criarConexaoDeCenario('adocao_divergente_test');
        try {
            await conexao.query(schemaInicial);
            await conexao.query(`
                ALTER TABLE usuarios
                    ADD COLUMN reset_token_hash CHAR(64) NULL,
                    ADD COLUMN reset_expires_at DATETIME NULL,
                    ADD INDEX uq_usuarios_reset_token_hash (reset_token_hash)
            `);

            await assert.rejects(
                adotarMigrationRecuperacaoSenha({ conexao, confirmacao: MIGRATION_ID }),
                /índice único integral/
            );
            assert.equal(await historicoExiste(conexao), false);
        } finally {
            await conexao.end();
        }
    });

    await t.test('serializa adoções concorrentes e registra uma única linha', async () => {
        const conexaoC = await criarConexaoDeCenario('adocao_concorrente_test');
        const conexaoD = await mysql.createConnection({
            socketPath: banco.socketPath,
            user: 'root',
            database: 'adocao_concorrente_test',
            multipleStatements: false
        });
        try {
            await conexaoC.query(schemaInicial);
            await conexaoC.query(sqlMigration);
            const resultados = await Promise.all([
                adotarMigrationRecuperacaoSenha({ conexao: conexaoC, confirmacao: MIGRATION_ID }),
                adotarMigrationRecuperacaoSenha({ conexao: conexaoD, confirmacao: MIGRATION_ID })
            ]);

            assert.equal(resultados.filter(resultado => resultado.adotada).length, 1);
            assert.equal(resultados.filter(resultado => resultado.jaRegistrada).length, 1);
            const [[{ total }]] = await conexaoC.query(
                'SELECT COUNT(*) AS total FROM schema_migrations WHERE id = ?',
                [MIGRATION_ID]
            );
            assert.equal(Number(total), 1);
        } finally {
            await Promise.all([conexaoC.end(), conexaoD.end()]);
        }
    });

    await t.test('recusa arquivo versionado com checksum alterado', async tChecksum => {
        const conexao = await criarConexaoDeCenario('adocao_checksum_test');
        const diretorio = await fs.mkdtemp(path.join(os.tmpdir(), 'sdb-adocao-checksum-'));
        tChecksum.after(() => fs.rm(diretorio, { recursive: true, force: true }));
        try {
            await conexao.query(schemaInicial);
            await conexao.query(sqlMigration);
            await Promise.all([
                fs.writeFile(path.join(diretorio, `${MIGRATION_ID}.sql`), `${sqlMigration}\n-- alterada\n`),
                fs.copyFile(
                    path.join(RAIZ, `migrations/${MIGRATION_ID}.rollback.sql`),
                    path.join(diretorio, `${MIGRATION_ID}.rollback.sql`)
                )
            ]);

            await assert.rejects(
                adotarMigrationRecuperacaoSenha({
                    conexao,
                    confirmacao: MIGRATION_ID,
                    diretorio
                }),
                /Checksum divergente/
            );
            assert.equal(await historicoExiste(conexao), false);
        } finally {
            await conexao.end();
        }
    });
});

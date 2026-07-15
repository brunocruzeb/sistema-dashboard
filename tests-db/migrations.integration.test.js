const assert = require('node:assert/strict');
const { spawn, spawnSync } = require('node:child_process');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');
const mysql = require('mysql2/promise');

const { criarExecutorMigrations } = require('../src/infrastructure/migrations');

const MIGRATION_ID = '20260714_001_adiciona_recuperacao_senha';
const RAIZ = path.resolve(__dirname, '..');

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

test('aplica, registra, serializa e reverte migrations em MariaDB efêmero', { timeout: 30000 }, async t => {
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
    assert.equal(totalTabelas, 8);
    assert.equal(totalReferencias, 6);

    const schemaInicial = await fs.readFile(
        path.join(__dirname, 'fixtures/schema-antes-20260714_001.sql'),
        'utf8'
    );
    await conexaoA.query(schemaInicial);

    const executorA = criarExecutorMigrations({ conexao: conexaoA });
    const executorB = criarExecutorMigrations({ conexao: conexaoB });
    const resultados = await Promise.all([
        executorA.aplicarPendentes(),
        executorB.aplicarPendentes()
    ]);

    assert.deepEqual(resultados.flat(), [MIGRATION_ID]);
    assert.deepEqual(await listarColunas(conexaoA), [
        'id',
        'senha',
        'reset_token_hash',
        'reset_expires_at'
    ]);

    const estado = await executorA.obterEstado();
    assert.equal(estado.length, 1);
    assert.equal(estado[0].id, MIGRATION_ID);
    assert.equal(estado[0].aplicada, true);
    assert.deepEqual(await executorA.aplicarPendentes(), []);

    assert.deepEqual(await executorA.reverter(), [MIGRATION_ID]);
    assert.deepEqual(await listarColunas(conexaoA), ['id', 'senha']);
    assert.equal((await executorA.obterEstado())[0].aplicada, false);
});

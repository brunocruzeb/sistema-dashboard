const path = require('node:path');
const mysql = require('mysql2/promise');

const { criarExecutorMigrations } = require('../src/infrastructure/migrations');

function criarConfiguracao(env = process.env) {
    if (!env.DB_USER || !env.DB_PASSWORD || !env.DB_NAME) {
        throw new Error('DB_USER, DB_PASSWORD e DB_NAME devem ser definidos no ambiente.');
    }

    return {
        host: env.DB_HOST || 'localhost',
        port: Number(env.DB_PORT) || 3306,
        user: env.DB_USER,
        password: env.DB_PASSWORD,
        database: env.DB_NAME,
        multipleStatements: false
    };
}

function lerQuantidade(argumentos) {
    const argumento = argumentos.find(item => item.startsWith('--quantidade='));
    if (!argumento) return 1;
    return Number(argumento.split('=')[1]);
}

function exibirUso() {
    console.log('Uso: node scripts/migrate.js <status|up|down> [--quantidade=N] [--confirmar]');
}

async function executar({
    argumentos = process.argv.slice(2),
    env = process.env,
    mysqlApi = mysql,
    logger = console
} = {}) {
    const [comando] = argumentos;
    if (!['status', 'up', 'down'].includes(comando)) {
        exibirUso();
        return 1;
    }

    if (comando === 'down' && !argumentos.includes('--confirmar')) {
        throw new Error('Rollback exige a opção explícita --confirmar.');
    }
    if (comando === 'down' && env.NODE_ENV === 'production' && env.MIGRATIONS_ALLOW_DOWN !== 'sim') {
        throw new Error('Rollback em produção exige MIGRATIONS_ALLOW_DOWN=sim.');
    }

    const conexao = await mysqlApi.createConnection(criarConfiguracao(env));
    try {
        const executor = criarExecutorMigrations({
            conexao,
            diretorio: path.resolve(__dirname, '../migrations')
        });

        if (comando === 'status') {
            const estado = await executor.obterEstado();
            for (const migration of estado) {
                logger.log(`${migration.aplicada ? 'aplicada' : 'pendente'}  ${migration.id}`);
            }
            return 0;
        }

        const migrations = comando === 'up'
            ? await executor.aplicarPendentes()
            : await executor.reverter({ quantidade: lerQuantidade(argumentos) });

        if (migrations.length === 0) {
            logger.log(comando === 'up' ? 'Nenhuma migration pendente.' : 'Nenhuma migration aplicada.');
        } else {
            for (const id of migrations) logger.log(`${comando === 'up' ? 'aplicada' : 'revertida'}  ${id}`);
        }
        return 0;
    } finally {
        await conexao.end();
    }
}

if (require.main === module) {
    executar().then(codigo => {
        process.exitCode = codigo;
    }).catch(erro => {
        console.error(`Não foi possível executar as migrations: ${erro.message}`);
        process.exitCode = 1;
    });
}

module.exports = {
    criarConfiguracao,
    executar,
    lerQuantidade
};

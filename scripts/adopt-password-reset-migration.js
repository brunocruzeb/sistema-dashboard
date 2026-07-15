const mysql = require('mysql2/promise');

const {
    MIGRATION_ID,
    adotarMigrationRecuperacaoSenha,
    validarConfirmacao
} = require('../src/infrastructure/adocao-migration-recuperacao-senha');
const { criarConfiguracao } = require('./migrate');

const OPCAO_CONFIRMACAO = '--confirmar-adocao=';

function lerConfirmacao(argumentos) {
    if (argumentos.length !== 1 || !argumentos[0].startsWith(OPCAO_CONFIRMACAO)) {
        return null;
    }
    return argumentos[0].slice(OPCAO_CONFIRMACAO.length);
}

async function executar({
    argumentos = process.argv.slice(2),
    env = process.env,
    mysqlApi = mysql,
    logger = console
} = {}) {
    const confirmacao = lerConfirmacao(argumentos);
    validarConfirmacao(confirmacao);

    const conexao = await mysqlApi.createConnection(criarConfiguracao(env));
    try {
        const resultado = await adotarMigrationRecuperacaoSenha({ conexao, confirmacao });
        logger.log(resultado.jaRegistrada
            ? `já registrada  ${resultado.id}`
            : `adotada  ${resultado.id}`);
        return 0;
    } finally {
        await conexao.end();
    }
}

if (require.main === module) {
    executar().then(codigo => {
        process.exitCode = codigo;
    }).catch(erro => {
        console.error(`Não foi possível adotar a migration ${MIGRATION_ID}: ${erro.message}`);
        process.exitCode = 1;
    });
}

module.exports = {
    OPCAO_CONFIRMACAO,
    executar,
    lerConfirmacao
};

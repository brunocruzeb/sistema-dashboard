const database = require('./infrastructure/database');
const { criarApp } = require('./app');
const { criarArmazenamentoSessoes } = require('./infrastructure/session-store');
const { criarServicoEmail } = require('./services/email');

function criarBootstrap({
    database,
    criarApp,
    criarArmazenamentoSessoes,
    criarServicoEmail,
    env = process.env,
    processApi = process,
    logger = console,
    porta = 3000
} = {}) {
    let servidor = null;
    let encerrando = false;
    let bancoInicializado = false;

    async function encerrarAplicacao() {
        if (encerrando) return;
        encerrando = true;
        let erroEncerramento = null;

        if (servidor) {
            try {
                await new Promise((resolve, reject) => {
                    servidor.close(erro => erro ? reject(erro) : resolve());
                });
            } catch (erro) {
                erroEncerramento = erro;
            }
        }

        if (bancoInicializado) {
            try {
                await database.encerrarConexoes();
                bancoInicializado = false;
            } catch (erro) {
                erroEncerramento ||= erro;
            }
        }

        if (erroEncerramento) throw erroEncerramento;
    }

    function registrarEncerramento() {
        for (const sinal of ['SIGINT', 'SIGTERM']) {
            processApi.once(sinal, () => encerrarAplicacao().catch(() => {
                logger.error('❌ Não foi possível encerrar a aplicação corretamente.');
                processApi.exitCode = 1;
            }));
        }
    }

    async function iniciarAplicacao() {
        if (!env.SESSION_SECRET) {
            throw new Error('SESSION_SECRET deve ser definido no ambiente.');
        }

        bancoInicializado = true;
        await database.verificarConexao();
        logger.log('✅ Node.js conectado com sucesso ao MariaDB da Host!');

        let sessionStore;
        if (env.NODE_ENV === 'production' || env.SESSION_STORE === 'mariadb') {
            sessionStore = criarArmazenamentoSessoes({ db: database.db });
            await sessionStore.verificarEstrutura();
        }

        const { smtpConfigurado, enviarEmail } = criarServicoEmail();
        const app = criarApp({
            db: database.db,
            smtpConfigurado,
            enviarEmail,
            sessionSecret: env.SESSION_SECRET,
            sessionStore,
            emProducao: env.NODE_ENV === 'production',
            env
        });

        servidor = app.listen(porta, () => logger.log(`🚀 Servidor Fd Técnicos rodando na porta ${porta}`));
        registrarEncerramento();
        return servidor;
    }

    async function executarAplicacao() {
        try {
            return await iniciarAplicacao();
        } catch {
            logger.error('❌ Não foi possível iniciar a aplicação.');
            if (bancoInicializado) {
                try {
                    await database.encerrarConexoes();
                    bancoInicializado = false;
                } catch {
                    logger.error('❌ Não foi possível encerrar o pool do banco de dados.');
                }
            }
            processApi.exitCode = 1;
            return null;
        }
    }

    return {
        iniciarAplicacao,
        encerrarAplicacao,
        executarAplicacao
    };
}

function iniciarAplicacao() {
    const bootstrap = criarBootstrap({
        database,
        criarApp,
        criarArmazenamentoSessoes,
        criarServicoEmail,
        env: process.env,
        processApi: process,
        logger: console,
        porta: 3000
    });

    return bootstrap.executarAplicacao();
}

module.exports = {
    criarBootstrap,
    iniciarAplicacao
};

const db = require('./db');
const { criarApp } = require('./src/app');
const { criarServicoEmail } = require('./src/services/email');

const emProducao = process.env.NODE_ENV === 'production';

if (!process.env.SESSION_SECRET) {
    throw new Error('SESSION_SECRET deve ser definido no ambiente.');
}

const { smtpConfigurado, enviarEmail } = criarServicoEmail();
let servidor;
let encerrando = false;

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

    try {
        await db.encerrarConexoes();
    } catch (erro) {
        erroEncerramento ||= erro;
    }

    if (erroEncerramento) throw erroEncerramento;
}

function registrarEncerramento() {
    for (const sinal of ['SIGINT', 'SIGTERM']) {
        process.once(sinal, () => {
            encerrarAplicacao().catch(() => {
                console.error('❌ Não foi possível encerrar a aplicação corretamente.');
                process.exitCode = 1;
            });
        });
    }
}

async function iniciarAplicacao() {
    await db.verificarConexao();
    console.log('✅ Node.js conectado com sucesso ao MariaDB da Host!');

    const app = criarApp({
        db,
        smtpConfigurado,
        enviarEmail,
        sessionSecret: process.env.SESSION_SECRET,
        emProducao,
        env: process.env
    });

    servidor = app.listen(3000, () => console.log('🚀 Servidor Fd Técnicos rodando na porta 3000'));
    registrarEncerramento();
}

iniciarAplicacao().catch(async () => {
    console.error('❌ Não foi possível iniciar a aplicação.');
    try {
        await db.encerrarConexoes();
    } catch {
        console.error('❌ Não foi possível encerrar o pool do banco de dados.');
    }
    process.exitCode = 1;
});

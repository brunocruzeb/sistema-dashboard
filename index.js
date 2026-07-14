const db = require('./db');
const { criarApp } = require('./src/app');
const { criarServicoEmail } = require('./src/services/email');

const emProducao = process.env.NODE_ENV === 'production';

if (!process.env.SESSION_SECRET) {
    throw new Error('SESSION_SECRET deve ser definido no ambiente.');
}

const { smtpConfigurado, enviarEmail } = criarServicoEmail();
const app = criarApp({
    db,
    smtpConfigurado,
    enviarEmail,
    sessionSecret: process.env.SESSION_SECRET,
    emProducao,
    env: process.env
});

app.listen(3000, () => console.log('🚀 Servidor Fd Técnicos rodando na porta 3000'));

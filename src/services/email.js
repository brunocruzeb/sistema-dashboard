const nodemailer = require('nodemailer');

function criarServicoEmail({
    env = process.env,
    nodemailerApi = nodemailer,
    logger = console
} = {}) {
    const smtpConfigurado = Boolean(env.SMTP_USER && env.SMTP_PASS);
    const transporter = smtpConfigurado
        ? nodemailerApi.createTransport({
            service: 'gmail',
            auth: {
                user: env.SMTP_USER,
                pass: env.SMTP_PASS
            }
        })
        : null;

    if (!smtpConfigurado) {
        logger.warn('SMTP não configurado. O envio de e-mails está desativado.');
    }

    async function enviarEmail(opcoes) {
        if (!transporter) return false;

        try {
            await transporter.sendMail(opcoes);
            return true;
        } catch (err) {
            logger.error('Erro ao enviar e-mail:', err);
            return false;
        }
    }

    return {
        smtpConfigurado,
        enviarEmail
    };
}

module.exports = {
    criarServicoEmail
};

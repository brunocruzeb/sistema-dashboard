const assert = require('node:assert/strict');
const test = require('node:test');

const { criarServicoEmail } = require('../../src/services/email');

function criarNodemailerFake({ erroEnvio = null } = {}) {
    const configuracoes = [];
    const mensagens = [];

    return {
        configuracoes,
        mensagens,
        createTransport(configuracao) {
            configuracoes.push(configuracao);
            return {
                async sendMail(opcoes) {
                    mensagens.push(opcoes);
                    if (erroEnvio) throw erroEnvio;
                }
            };
        }
    };
}

function criarLoggerFake() {
    const avisos = [];
    const erros = [];

    return {
        avisos,
        erros,
        warn(...argumentos) {
            avisos.push(argumentos);
        },
        error(...argumentos) {
            erros.push(argumentos);
        }
    };
}

test('mantém o transporte Gmail quando SMTP está configurado', async () => {
    const nodemailerApi = criarNodemailerFake();
    const logger = criarLoggerFake();
    const servico = criarServicoEmail({
        env: {
            SMTP_USER: 'usuario@example.test',
            SMTP_PASS: 'senha-de-aplicativo'
        },
        nodemailerApi,
        logger
    });
    const mensagem = {
        from: 'Sistema <usuario@example.test>',
        to: 'destino@example.test',
        subject: 'Teste',
        text: 'Mensagem'
    };

    const enviado = await servico.enviarEmail(mensagem);

    assert.equal(servico.smtpConfigurado, true);
    assert.deepEqual(nodemailerApi.configuracoes, [{
        service: 'gmail',
        auth: {
            user: 'usuario@example.test',
            pass: 'senha-de-aplicativo'
        }
    }]);
    assert.deepEqual(nodemailerApi.mensagens, [mensagem]);
    assert.equal(enviado, true);
    assert.deepEqual(logger.avisos, []);
    assert.deepEqual(logger.erros, []);
});

test('desativa envio e avisa quando as credenciais estão incompletas', async () => {
    const nodemailerApi = criarNodemailerFake();
    const logger = criarLoggerFake();
    const servico = criarServicoEmail({
        env: { SMTP_USER: 'usuario@example.test' },
        nodemailerApi,
        logger
    });

    const enviado = await servico.enviarEmail({ to: 'destino@example.test' });

    assert.equal(servico.smtpConfigurado, false);
    assert.equal(enviado, false);
    assert.deepEqual(nodemailerApi.configuracoes, []);
    assert.deepEqual(nodemailerApi.mensagens, []);
    assert.deepEqual(logger.avisos, [[
        'SMTP não configurado. O envio de e-mails está desativado.'
    ]]);
});

test('registra falha do transporte e retorna false sem propagá-la', async () => {
    const erroEnvio = new Error('falha simulada de SMTP');
    const nodemailerApi = criarNodemailerFake({ erroEnvio });
    const logger = criarLoggerFake();
    const servico = criarServicoEmail({
        env: {
            SMTP_USER: 'usuario@example.test',
            SMTP_PASS: 'senha-de-aplicativo'
        },
        nodemailerApi,
        logger
    });

    const enviado = await servico.enviarEmail({ to: 'destino@example.test' });

    assert.equal(enviado, false);
    assert.deepEqual(logger.erros, [['Erro ao enviar e-mail:', erroEnvio]]);
});

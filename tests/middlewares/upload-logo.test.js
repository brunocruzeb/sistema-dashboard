const assert = require('node:assert/strict');
const test = require('node:test');
const multer = require('multer');

const {
    criarMiddlewareReceberLogo,
    limitesUploadLogo
} = require('../../src/middlewares/upload-logo');

function criarResposta() {
    return {
        statusCode: null,
        corpo: null,
        status(codigo) {
            this.statusCode = codigo;
            return this;
        },
        send(corpo) {
            this.corpo = corpo;
            return this;
        }
    };
}

function criarUploadFake(erro, camposRecebidos) {
    return {
        single(campo) {
            camposRecebidos.push(campo);
            return (req, res, callback) => callback(erro);
        }
    };
}

test('preserva os limites atuais do upload de logo', () => {
    assert.deepEqual(limitesUploadLogo, {
        fileSize: 2 * 1024 * 1024,
        files: 1,
        fields: 3,
        parts: 5,
        fieldSize: 1024
    });
});

test('recebe o campo logo e continua quando o multipart é válido', () => {
    const camposRecebidos = [];
    const middleware = criarMiddlewareReceberLogo(criarUploadFake(null, camposRecebidos));
    const res = criarResposta();
    let chamouProximo = false;

    middleware({}, res, () => {
        chamouProximo = true;
    });

    assert.deepEqual(camposRecebidos, ['logo']);
    assert.equal(chamouProximo, true);
    assert.equal(res.statusCode, null);
});

test('mantém a mensagem específica para arquivo acima de 2 MB', () => {
    const erro = new multer.MulterError('LIMIT_FILE_SIZE', 'logo');
    const middleware = criarMiddlewareReceberLogo(criarUploadFake(erro, []));
    const res = criarResposta();
    let chamouProximo = false;

    middleware({}, res, () => {
        chamouProximo = true;
    });

    assert.equal(chamouProximo, false);
    assert.equal(res.statusCode, 400);
    assert.equal(res.corpo, 'A logo deve ter no máximo 2 MB.');
});

test('registra e normaliza outros erros do multipart', () => {
    const erro = Object.assign(new Error('arquivo inválido'), { code: 'UPLOAD_INVALIDO' });
    const avisos = [];
    const logger = {
        warn(...argumentos) {
            avisos.push(argumentos);
        }
    };
    const middleware = criarMiddlewareReceberLogo(criarUploadFake(erro, []), logger);
    const res = criarResposta();

    middleware({}, res, () => {});

    assert.deepEqual(avisos, [['Upload rejeitado:', 'UPLOAD_INVALIDO']]);
    assert.equal(res.statusCode, 400);
    assert.equal(res.corpo, 'Não foi possível processar a logo enviada.');
});

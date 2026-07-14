const crypto = require('crypto');

const formatoToken = /^[a-f0-9]{64}$/;

function garantirCsrfToken(req, res, next) {
    if (req.session.usuarioId && !req.session.csrfToken) {
        req.session.csrfToken = crypto.randomBytes(32).toString('hex');
    }

    res.locals.csrfToken = req.session.csrfToken || null;
    next();
}

function verificarCsrf(req, res, next) {
    const tokenSessao = req.session.csrfToken;
    const tokenRecebido = req.body.csrfToken;

    if (typeof tokenSessao !== 'string' || typeof tokenRecebido !== 'string' ||
        !formatoToken.test(tokenSessao) || !formatoToken.test(tokenRecebido)) {
        return res.status(403).send('Requisição inválida.');
    }

    const tokenSessaoBuffer = Buffer.from(tokenSessao);
    const tokenRecebidoBuffer = Buffer.from(tokenRecebido);

    if (tokenSessaoBuffer.length !== tokenRecebidoBuffer.length ||
        !crypto.timingSafeEqual(tokenSessaoBuffer, tokenRecebidoBuffer)) {
        return res.status(403).send('Requisição inválida.');
    }

    return next();
}

module.exports = {
    garantirCsrfToken,
    verificarCsrf
};

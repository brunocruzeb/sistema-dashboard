const crypto = require('node:crypto');

function gerarTokenRecuperacao() {
    return crypto.randomBytes(32).toString('hex');
}

function criarHashTokenRecuperacao(token) {
    return crypto.createHash('sha256').update(token).digest('hex');
}

function tokenRecuperacaoValido(token) {
    return typeof token === 'string' && /^[a-f0-9]{64}$/.test(token);
}

module.exports = {
    criarHashTokenRecuperacao,
    gerarTokenRecuperacao,
    tokenRecuperacaoValido
};

const assert = require('node:assert/strict');
const test = require('node:test');

const { garantirCsrfToken, verificarCsrf } = require('../../src/middlewares/csrf');

function criarResposta() {
    return {
        locals: {},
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

test('gera e expõe um token CSRF para usuário autenticado', () => {
    const req = { session: { usuarioId: 15 } };
    const res = criarResposta();
    let chamouProximo = false;

    garantirCsrfToken(req, res, () => {
        chamouProximo = true;
    });

    assert.match(req.session.csrfToken, /^[a-f0-9]{64}$/);
    assert.equal(res.locals.csrfToken, req.session.csrfToken);
    assert.equal(chamouProximo, true);
});

test('preserva o token CSRF já existente na sessão', () => {
    const tokenExistente = 'b'.repeat(64);
    const req = { session: { usuarioId: 15, csrfToken: tokenExistente } };
    const res = criarResposta();

    garantirCsrfToken(req, res, () => {});

    assert.equal(req.session.csrfToken, tokenExistente);
    assert.equal(res.locals.csrfToken, tokenExistente);
});

test('não cria token para visitante', () => {
    const req = { session: {} };
    const res = criarResposta();

    garantirCsrfToken(req, res, () => {});

    assert.equal(req.session.csrfToken, undefined);
    assert.equal(res.locals.csrfToken, null);
});

test('aceita token CSRF válido e idêntico ao da sessão', () => {
    const token = 'c'.repeat(64);
    const req = { session: { csrfToken: token }, body: { csrfToken: token } };
    const res = criarResposta();
    let chamouProximo = false;

    verificarCsrf(req, res, () => {
        chamouProximo = true;
    });

    assert.equal(chamouProximo, true);
    assert.equal(res.statusCode, null);
});

test('rejeita token ausente, malformado ou diferente', () => {
    const tokenSessao = 'd'.repeat(64);
    const casos = [
        { session: {}, body: {} },
        { session: { csrfToken: tokenSessao }, body: { csrfToken: 'invalido' } },
        { session: { csrfToken: tokenSessao }, body: { csrfToken: 'e'.repeat(64) } }
    ];

    for (const req of casos) {
        const res = criarResposta();
        let chamouProximo = false;

        verificarCsrf(req, res, () => {
            chamouProximo = true;
        });

        assert.equal(chamouProximo, false);
        assert.equal(res.statusCode, 403);
        assert.equal(res.corpo, 'Requisição inválida.');
    }
});

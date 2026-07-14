const assert = require('node:assert/strict');
const test = require('node:test');

const {
    verificarAutenticacao,
    verificarAdmin
} = require('../../src/middlewares/autorizacao');

const respostaAcessoNegado = '<script>alert("Acesso Negado!"); window.location.href = "/dashboard";</script>';

function criarResposta(locals = {}) {
    return {
        locals,
        statusCode: null,
        corpo: null,
        redirecionamento: null,
        status(codigo) {
            this.statusCode = codigo;
            return this;
        },
        send(corpo) {
            this.corpo = corpo;
            return this;
        },
        redirect(destino) {
            this.redirecionamento = destino;
            return this;
        }
    };
}

test('permite acesso autenticado somente para sessão de usuário ativo', () => {
    const req = { session: { usuarioId: 20 } };
    const res = criarResposta({ usuarioAtivo: true });
    let chamouProximo = false;

    verificarAutenticacao(req, res, () => {
        chamouProximo = true;
    });

    assert.equal(chamouProximo, true);
    assert.equal(res.redirecionamento, null);
});

test('redireciona visitante ou usuário inativo para o login', () => {
    const casos = [
        { req: { session: {} }, locals: { usuarioAtivo: false } },
        { req: { session: { usuarioId: 20 } }, locals: { usuarioAtivo: false } }
    ];

    for (const caso of casos) {
        const res = criarResposta(caso.locals);
        let chamouProximo = false;

        verificarAutenticacao(caso.req, res, () => {
            chamouProximo = true;
        });

        assert.equal(chamouProximo, false);
        assert.equal(res.redirecionamento, '/login');
    }
});

test('permite acesso administrativo somente ao cargo 1 ativo e autenticado', () => {
    const req = { session: { usuarioId: 20 } };
    const res = criarResposta({ usuarioAtivo: true, cargoId: 1 });
    let chamouProximo = false;

    verificarAdmin(req, res, () => {
        chamouProximo = true;
    });

    assert.equal(chamouProximo, true);
    assert.equal(res.statusCode, null);
});

test('mantém a resposta 403 para acesso administrativo negado', () => {
    const casos = [
        { session: {}, locals: { usuarioAtivo: false, cargoId: null } },
        { session: { usuarioId: 20 }, locals: { usuarioAtivo: false, cargoId: 1 } },
        { session: { usuarioId: 20 }, locals: { usuarioAtivo: true, cargoId: 4 } }
    ];

    for (const caso of casos) {
        const req = { session: caso.session };
        const res = criarResposta(caso.locals);
        let chamouProximo = false;

        verificarAdmin(req, res, () => {
            chamouProximo = true;
        });

        assert.equal(chamouProximo, false);
        assert.equal(res.statusCode, 403);
        assert.equal(res.corpo, respostaAcessoNegado);
    }
});

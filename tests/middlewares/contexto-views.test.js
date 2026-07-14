const assert = require('node:assert/strict');
const test = require('node:test');

const { criarMiddlewareContextoViews } = require('../../src/middlewares/contexto-views');

const sqlConfiguracoes = 'SELECT nome_empresa, logo_url, descricao FROM configuracoes WHERE id = 1';
const sqlUsuario = 'SELECT cargo_id, status FROM usuarios WHERE id = ?';

function criarDbFake(respostas) {
    const chamadas = [];

    return {
        chamadas,
        async execute(sql, parametros) {
            chamadas.push({ sql, parametros });
            const resposta = respostas.shift();
            if (resposta instanceof Error) throw resposta;
            return resposta;
        }
    };
}

async function executarMiddleware({ db, session = {}, logger = { error() {} } }) {
    const req = { session };
    const res = { locals: {} };
    let chamouProximo = false;
    const middleware = criarMiddlewareContextoViews(db, logger);

    await middleware(req, res, () => {
        chamouProximo = true;
    });

    return { res, chamouProximo };
}

test('carrega configurações da empresa para visitante', async () => {
    const empresa = {
        nome_empresa: 'Empresa Configurada',
        logo_url: '/logo.png',
        descricao: 'Descrição configurada'
    };
    const db = criarDbFake([[[empresa]]]);

    const { res, chamouProximo } = await executarMiddleware({ db });

    assert.deepEqual(db.chamadas, [{ sql: sqlConfiguracoes, parametros: undefined }]);
    assert.equal(res.locals.empresa, empresa);
    assert.equal(res.locals.logoUrl, empresa.logo_url);
    assert.equal(res.locals.nomeEmpresa, empresa.nome_empresa);
    assert.equal(res.locals.descricao, empresa.descricao);
    assert.equal(res.locals.nomeUsuario, 'Visitante');
    assert.equal(res.locals.cargoId, null);
    assert.equal(res.locals.usuarioAtivo, false);
    assert.equal(chamouProximo, true);
});

test('carrega cargo e status para usuário autenticado', async () => {
    const empresa = {
        nome_empresa: 'Empresa Configurada',
        logo_url: '/logo.png',
        descricao: 'Descrição configurada'
    };
    const db = criarDbFake([[[empresa]], [[{ cargo_id: 3, status: 'ativo' }]]]);

    const { res } = await executarMiddleware({
        db,
        session: { usuarioId: 42, usuarioNome: 'Maria' }
    });

    assert.deepEqual(db.chamadas, [
        { sql: sqlConfiguracoes, parametros: undefined },
        { sql: sqlUsuario, parametros: [42] }
    ]);
    assert.equal(res.locals.nomeUsuario, 'Maria');
    assert.equal(res.locals.cargoId, 3);
    assert.equal(res.locals.usuarioAtivo, true);
});

test('mantém usuário como inativo quando o banco informa status inativo', async () => {
    const db = criarDbFake([[[]], [[{ cargo_id: 4, status: 'inativo' }]]]);

    const { res } = await executarMiddleware({
        db,
        session: { usuarioId: 50, usuarioNome: 'João' }
    });

    assert.equal(res.locals.cargoId, 4);
    assert.equal(res.locals.usuarioAtivo, false);
});

test('usa os valores padrão quando não existe configuração cadastrada', async () => {
    const db = criarDbFake([[[]]]);

    const { res } = await executarMiddleware({ db });

    assert.deepEqual(res.locals.empresa, {
        nome_empresa: 'FD Técnicos',
        logo_url: 'https://via.placeholder.com/150',
        descricao: 'Sistemas'
    });
    assert.equal(res.locals.logoUrl, 'https://via.placeholder.com/150');
    assert.equal(res.locals.nomeEmpresa, 'FD Técnicos');
    assert.equal(res.locals.descricao, 'Sistemas');
});

test('registra falha do banco, preserva defaults e continua a requisição', async () => {
    const erroBanco = new Error('falha simulada');
    const db = criarDbFake([erroBanco]);
    const errosRegistrados = [];
    const logger = {
        error(...argumentos) {
            errosRegistrados.push(argumentos);
        }
    };

    const { res, chamouProximo } = await executarMiddleware({
        db,
        session: { usuarioId: 60, usuarioNome: 'Ana' },
        logger
    });

    assert.deepEqual(errosRegistrados, [['Erro Middleware:', erroBanco]]);
    assert.equal(res.locals.nomeUsuario, 'Ana');
    assert.equal(res.locals.cargoId, null);
    assert.equal(res.locals.usuarioAtivo, false);
    assert.equal(chamouProximo, true);
});

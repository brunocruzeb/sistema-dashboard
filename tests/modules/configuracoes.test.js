const assert = require('node:assert/strict');
const test = require('node:test');

const { verificarAdmin } = require('../../src/middlewares/autorizacao');
const { verificarCsrf } = require('../../src/middlewares/csrf');
const { registrarRotasConfiguracoes } = require('../../src/modules/configuracoes/routes');

function criarAppFake() {
    const rotas = [];

    return {
        rotas,
        get(caminho, ...handlers) {
            rotas.push({ metodo: 'GET', caminho, handlers });
        },
        post(caminho, ...handlers) {
            rotas.push({ metodo: 'POST', caminho, handlers });
        }
    };
}

function criarDbFake(respostas = [], eventos = []) {
    return {
        eventos,
        async execute(sql, parametros) {
            eventos.push({ operacao: 'execute', sql, parametros });
            const resposta = respostas.shift();
            if (resposta instanceof Error) throw resposta;
            return resposta;
        }
    };
}

function criarLoggerFake() {
    const erros = [];

    return {
        erros,
        error(...argumentos) {
            erros.push(argumentos);
        }
    };
}

function criarResposta() {
    return {
        statusCode: null,
        corpo: null,
        redirecionamento: null,
        view: null,
        dadosView: null,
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
        },
        render(view, dados) {
            this.view = view;
            this.dadosView = dados;
            return this;
        }
    };
}

function criarModulo(opcoes = {}) {
    const app = criarAppFake();
    const receberLogo = opcoes.receberLogo || (() => {});
    const logger = opcoes.logger || criarLoggerFake();

    registrarRotasConfiguracoes(app, {
        db: criarDbFake(),
        receberLogo,
        processarLogo: async () => ({ buffer: Buffer.from('processada'), extensao: 'png' }),
        salvarLogoLocal: async nomeArquivo => `/uploads/logos/${nomeArquivo}`,
        removerLogoLocal: async () => {},
        cryptoApi: {
            randomBytes: () => Buffer.from('a'.repeat(64), 'hex')
        },
        logger,
        ...opcoes,
        receberLogo
    });

    return { rotas: app.rotas, receberLogo, logger };
}

function obterRota(rotas, metodo, caminho) {
    const rota = rotas.find(item => item.metodo === metodo && item.caminho === caminho);
    assert.ok(rota, `Rota ${metodo} ${caminho} não registrada`);
    return rota;
}

function obterHandler(rotas, metodo, caminho) {
    return obterRota(rotas, metodo, caminho).handlers.at(-1);
}

test('registra as rotas de configurações com autorização, upload e CSRF na ordem atual', () => {
    const { rotas, receberLogo } = criarModulo();

    assert.deepEqual(rotas.map(({ metodo, caminho }) => [metodo, caminho]), [
        ['GET', '/configuracoes'],
        ['POST', '/configuracoes/atualizar']
    ]);

    const rotaGet = obterRota(rotas, 'GET', '/configuracoes');
    assert.equal(rotaGet.handlers[0], verificarAdmin);
    assert.equal(rotaGet.handlers.length, 2);

    const rotaPost = obterRota(rotas, 'POST', '/configuracoes/atualizar');
    assert.equal(rotaPost.handlers[0], verificarAdmin);
    assert.equal(rotaPost.handlers[1], receberLogo);
    assert.equal(rotaPost.handlers[2], verificarCsrf);
    assert.equal(rotaPost.handlers.length, 4);
});

test('GET mantém o contrato da view e interpreta sucesso somente como 1', () => {
    const { rotas } = criarModulo();
    const handler = obterHandler(rotas, 'GET', '/configuracoes');
    const resSucesso = criarResposta();
    const resSemSucesso = criarResposta();

    handler({ query: { sucesso: '1' } }, resSucesso);
    handler({ query: { sucesso: 'true' } }, resSemSucesso);

    assert.deepEqual(resSucesso.dadosView, {
        paginaAtiva: 'configuracoes',
        tituloPagina: 'Configurações',
        subtituloPagina: 'SISTEMA',
        querySucesso: true
    });
    assert.equal(resSucesso.view, 'configuracoes');
    assert.equal(resSemSucesso.dadosView.querySucesso, false);
});

test('POST rejeita nome ou descrição inválidos antes de consultar o banco', async t => {
    const cenarios = [
        { nomeEmpresa: '   ', descricao: '' },
        { nomeEmpresa: 'a'.repeat(151), descricao: '' },
        { nomeEmpresa: 'Empresa', descricao: 'd'.repeat(256) },
        { nomeEmpresa: null, descricao: '' }
    ];

    for (const body of cenarios) {
        await t.test(JSON.stringify(body).slice(0, 60), async () => {
            const eventos = [];
            const { rotas } = criarModulo({ db: criarDbFake([], eventos) });
            const res = criarResposta();

            await obterHandler(rotas, 'POST', '/configuracoes/atualizar')({ body }, res);

            assert.equal(res.statusCode, 400);
            assert.equal(res.corpo, 'Nome ou descrição inválidos.');
            assert.deepEqual(eventos, []);
        });
    }
});

test('POST responde 404 quando o registro fixo de configurações não existe', async () => {
    const eventos = [];
    const { rotas } = criarModulo({ db: criarDbFake([[[]]], eventos) });
    const res = criarResposta();

    await obterHandler(rotas, 'POST', '/configuracoes/atualizar')({
        body: { nomeEmpresa: 'Empresa', descricao: 'Descrição' }
    }, res);

    assert.deepEqual(eventos, [{
        operacao: 'execute',
        sql: 'SELECT nome_empresa, descricao, logo_url FROM configuracoes WHERE id = 1',
        parametros: undefined
    }]);
    assert.equal(res.statusCode, 404);
    assert.equal(res.corpo, 'Configurações da empresa não encontradas.');
});

test('atualização sem arquivo normaliza campos e mantém a logo atual', async () => {
    const eventos = [];
    const configuracaoAtual = {
        nome_empresa: 'Nome anterior',
        descricao: 'Descrição anterior',
        logo_url: '/uploads/logos/anterior.png'
    };
    const db = criarDbFake([
        [[configuracaoAtual]],
        [{ affectedRows: 1 }]
    ], eventos);
    let processouLogo = false;
    let removeuLogo = false;
    const { rotas } = criarModulo({
        db,
        async processarLogo() {
            processouLogo = true;
        },
        async removerLogoLocal() {
            removeuLogo = true;
        }
    });
    const res = criarResposta();

    await obterHandler(rotas, 'POST', '/configuracoes/atualizar')({
        body: { nomeEmpresa: '  Novo nome  ', descricao: '  Nova descrição  ' }
    }, res);

    assert.deepEqual(eventos, [
        {
            operacao: 'execute',
            sql: 'SELECT nome_empresa, descricao, logo_url FROM configuracoes WHERE id = 1',
            parametros: undefined
        },
        {
            operacao: 'execute',
            sql: 'UPDATE configuracoes SET nome_empresa = ?, descricao = ? WHERE id = 1',
            parametros: ['Novo nome', 'Nova descrição']
        }
    ]);
    assert.equal(processouLogo, false);
    assert.equal(removeuLogo, false);
    assert.equal(res.redirecionamento, '/configuracoes?sucesso=1');
});

test('troca de logo usa nome aleatório, update otimista e remove a antiga após sucesso', async () => {
    const eventos = [];
    const bufferRecebido = Buffer.from('arquivo recebido');
    const bufferProcessado = Buffer.from('arquivo processado');
    const nomeHexadecimal = 'b'.repeat(64);
    const novaLogoUrl = `/uploads/logos/${nomeHexadecimal}.webp`;
    const configuracaoAtual = {
        nome_empresa: 'Nome anterior',
        descricao: 'Descrição anterior',
        logo_url: `/uploads/logos/${'c'.repeat(64)}.png`
    };
    const db = criarDbFake([
        [[configuracaoAtual]],
        [{ affectedRows: 1 }]
    ], eventos);
    const { rotas } = criarModulo({
        db,
        async processarLogo(buffer) {
            eventos.push({ operacao: 'processarLogo', buffer });
            return { buffer: bufferProcessado, extensao: 'webp' };
        },
        cryptoApi: {
            randomBytes(tamanho) {
                eventos.push({ operacao: 'randomBytes', tamanho });
                return Buffer.from(nomeHexadecimal, 'hex');
            }
        },
        async salvarLogoLocal(nomeArquivo, buffer) {
            eventos.push({ operacao: 'salvarLogoLocal', nomeArquivo, buffer });
            return novaLogoUrl;
        },
        async removerLogoLocal(logoUrl) {
            eventos.push({ operacao: 'removerLogoLocal', logoUrl });
        }
    });
    const res = criarResposta();

    await obterHandler(rotas, 'POST', '/configuracoes/atualizar')({
        body: { nomeEmpresa: 'Novo nome', descricao: 'Nova descrição' },
        file: { buffer: bufferRecebido }
    }, res);

    assert.equal(eventos[0].sql, 'SELECT nome_empresa, descricao, logo_url FROM configuracoes WHERE id = 1');
    assert.deepEqual(eventos.slice(1, 4), [
        { operacao: 'processarLogo', buffer: bufferRecebido },
        { operacao: 'randomBytes', tamanho: 32 },
        {
            operacao: 'salvarLogoLocal',
            nomeArquivo: `${nomeHexadecimal}.webp`,
            buffer: bufferProcessado
        }
    ]);
    assert.match(eventos[4].sql, /^UPDATE configuracoes\n\s+SET nome_empresa/);
    assert.deepEqual(eventos[4].parametros, [
        'Novo nome',
        'Nova descrição',
        novaLogoUrl,
        'Nome anterior',
        'Descrição anterior',
        configuracaoAtual.logo_url
    ]);
    assert.deepEqual(eventos[5], {
        operacao: 'removerLogoLocal',
        logoUrl: configuracaoAtual.logo_url
    });
    assert.equal(res.redirecionamento, '/configuracoes?sucesso=1');
});

test('conflito otimista remove somente a nova logo e responde 409', async () => {
    const removidas = [];
    const novaLogoUrl = `/uploads/logos/${'d'.repeat(64)}.png`;
    const configuracaoAtual = {
        nome_empresa: 'Anterior',
        descricao: 'Anterior',
        logo_url: `/uploads/logos/${'e'.repeat(64)}.png`
    };
    const { rotas } = criarModulo({
        db: criarDbFake([
            [[configuracaoAtual]],
            [{ affectedRows: 0 }]
        ]),
        salvarLogoLocal: async () => novaLogoUrl,
        async removerLogoLocal(logoUrl) {
            removidas.push(logoUrl);
        }
    });
    const res = criarResposta();

    await obterHandler(rotas, 'POST', '/configuracoes/atualizar')({
        body: { nomeEmpresa: 'Novo', descricao: 'Nova' },
        file: { buffer: Buffer.from('logo') }
    }, res);

    assert.deepEqual(removidas, [novaLogoUrl]);
    assert.equal(res.statusCode, 409);
    assert.equal(res.corpo, 'As configurações foram alteradas por outra operação. Recarregue a página e tente novamente.');
});

test('erro de imagem retorna 400 sem expor detalhes nem registrar erro interno', async () => {
    const erro = Object.assign(new Error('Envie uma imagem válida.'), { statusCode: 400 });
    const logger = criarLoggerFake();
    const { rotas } = criarModulo({
        db: criarDbFake([[[{
            nome_empresa: 'Empresa',
            descricao: 'Descrição',
            logo_url: null
        }]]]),
        processarLogo: async () => { throw erro; },
        logger
    });
    const res = criarResposta();

    await obterHandler(rotas, 'POST', '/configuracoes/atualizar')({
        body: { nomeEmpresa: 'Empresa', descricao: 'Descrição' },
        file: { buffer: Buffer.from('inválida') }
    }, res);

    assert.equal(res.statusCode, 400);
    assert.equal(res.corpo, 'Envie uma imagem válida.');
    assert.deepEqual(logger.erros, []);
});

test('falha do banco após salvar remove a nova logo e retorna erro genérico', async () => {
    const erro = new Error('falha simulada do banco');
    const logger = criarLoggerFake();
    const removidas = [];
    const novaLogoUrl = `/uploads/logos/${'f'.repeat(64)}.jpg`;
    const { rotas } = criarModulo({
        db: criarDbFake([
            [[{ nome_empresa: 'Anterior', descricao: 'Anterior', logo_url: null }]],
            erro
        ]),
        processarLogo: async () => ({ buffer: Buffer.from('processada'), extensao: 'jpg' }),
        salvarLogoLocal: async () => novaLogoUrl,
        async removerLogoLocal(logoUrl) {
            removidas.push(logoUrl);
        },
        logger
    });
    const res = criarResposta();

    await obterHandler(rotas, 'POST', '/configuracoes/atualizar')({
        body: { nomeEmpresa: 'Novo', descricao: 'Nova' },
        file: { buffer: Buffer.from('logo') }
    }, res);

    assert.deepEqual(removidas, [novaLogoUrl]);
    assert.deepEqual(logger.erros, [['Erro ao atualizar configurações:', erro]]);
    assert.equal(res.statusCode, 500);
    assert.equal(res.corpo, 'Não foi possível atualizar as configurações.');
});

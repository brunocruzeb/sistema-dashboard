const assert = require('node:assert/strict');
const test = require('node:test');

const {
    criarConfiguracoesRepository
} = require('../../src/modules/configuracoes/repository');

function criarDbFake(respostas) {
    const chamadas = [];

    return {
        chamadas,
        async execute(sql, parametros) {
            chamadas.push({ sql, parametros });
            return respostas.shift();
        }
    };
}

test('concentra a busca fixa e a atualização sem logo', async () => {
    const configuracaoAtual = {
        nome_empresa: 'Empresa anterior',
        descricao: 'Descrição anterior',
        logo_url: '/uploads/logos/anterior.png'
    };
    const resultadoAtualizacao = { affectedRows: 1 };
    const db = criarDbFake([
        [[configuracaoAtual]],
        [resultadoAtualizacao]
    ]);
    const repositorio = criarConfiguracoesRepository({ db });

    assert.equal(await repositorio.buscarConfiguracao(), configuracaoAtual);
    assert.equal(await repositorio.atualizarSemLogo({
        nomeEmpresa: 'Nova empresa',
        descricao: 'Nova descrição'
    }), resultadoAtualizacao);

    assert.deepEqual(db.chamadas, [
        {
            sql: 'SELECT nome_empresa, descricao, logo_url FROM configuracoes WHERE id = 1',
            parametros: undefined
        },
        {
            sql: 'UPDATE configuracoes SET nome_empresa = ?, descricao = ? WHERE id = 1',
            parametros: ['Nova empresa', 'Nova descrição']
        }
    ]);
});

test('preserva a atualização otimista e devolve affectedRows', async () => {
    const configuracaoAtual = {
        nome_empresa: 'Empresa anterior',
        descricao: 'Descrição anterior',
        logo_url: '/uploads/logos/anterior.png'
    };
    const db = criarDbFake([[{ affectedRows: 0 }]]);
    const repositorio = criarConfiguracoesRepository({ db });

    assert.equal(await repositorio.atualizarComLogo({
        nomeEmpresa: 'Nova empresa',
        descricao: 'Nova descrição',
        novaLogoUrl: '/uploads/logos/nova.png',
        configuracaoAtual
    }), 0);

    assert.equal(db.chamadas.length, 1);
    assert.equal(
        db.chamadas[0].sql,
        `UPDATE configuracoes
                     SET nome_empresa = ?, descricao = ?, logo_url = ?
                     WHERE id = 1 AND nome_empresa <=> ? AND descricao <=> ? AND logo_url <=> ?`
    );
    assert.deepEqual(db.chamadas[0].parametros, [
        'Nova empresa',
        'Nova descrição',
        '/uploads/logos/nova.png',
        'Empresa anterior',
        'Descrição anterior',
        '/uploads/logos/anterior.png'
    ]);
});

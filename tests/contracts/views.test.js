const assert = require('node:assert/strict');
const path = require('node:path');
const test = require('node:test');
const ejs = require('ejs');

const viewsDir = path.resolve(__dirname, '..', '..', 'views');
const csrfToken = 'a'.repeat(64);

const dadosBase = {
    empresa: {
        nome_empresa: 'Empresa de Teste',
        logo_url: '/logo-teste.png',
        descricao: 'Assistência técnica'
    },
    logoUrl: '/logo-teste.png',
    nomeEmpresa: 'Empresa de Teste',
    descricao: 'Assistência técnica',
    nomeUsuario: 'Usuário de Teste',
    cargoId: 1,
    usuarioAtivo: true,
    csrfToken,
    paginaAtiva: 'dashboard',
    tituloPagina: 'Dashboard',
    subtituloPagina: 'GERAL'
};

async function renderizar(view, dados = {}) {
    return ejs.renderFile(path.join(viewsDir, `${view}.ejs`), {
        ...dadosBase,
        ...dados
    });
}

test('todas as views principais renderizam com o contrato atual de dados', async () => {
    const cenarios = [
        ['login', { erro: null }],
        ['cadastro', { erro: null }],
        ['esqueci-senha', { mensagem: null }],
        ['resetar-senha', { token: 'a'.repeat(64), erro: null }],
        ['aviso', { titulo: 'Aviso', mensagem: 'Mensagem de teste' }],
        ['dashboard'],
        ['configuracoes', { querySucesso: false }],
        ['gestao-usuarios', {
            pendentes: [{ id: 10, nome: 'Pessoa Pendente', email: 'pendente@example.test' }],
            cargos: [{ id: 2, nome: 'gerente' }, { id: 5, nome: 'sem permissão' }]
        }],
        ['gestao-ativos', {
            ativos: [{ id: 11, nome: 'Pessoa Ativa', email: 'ativa@example.test', cargo_id: 2 }],
            cargos: [{ id: 1, nome: 'adm' }, { id: 2, nome: 'gerente' }]
        }]
    ];

    for (const [view, dados] of cenarios) {
        const html = await renderizar(view, dados);
        assert.match(html, /<!DOCTYPE html>/i, `A view ${view} deve produzir um documento HTML`);
    }
});

test('views usam head compartilhado e somente assets locais', async () => {
    const html = await renderizar('login', { erro: null });

    assert.match(html, /href="\/css\/tailwind\.css"/);
    assert.match(html, /href="\/vendor\/fontawesome\/css\/all\.min\.css"/);
    assert.match(html, /href="\/css\/style\.css"/);
    assert.doesNotMatch(html, /cdn\.tailwindcss\.com|cdnjs\.cloudflare\.com|via\.placeholder\.com/);
});

test('formulários administrativos renderizam o token CSRF da sessão', async () => {
    const paginas = [
        await renderizar('configuracoes', { querySucesso: false }),
        await renderizar('gestao-usuarios', {
            pendentes: [{ id: 10, nome: 'Pessoa Pendente', email: 'pendente@example.test' }],
            cargos: [{ id: 2, nome: 'gerente' }]
        }),
        await renderizar('gestao-ativos', {
            ativos: [{ id: 11, nome: 'Pessoa Ativa', email: 'ativa@example.test', cargo_id: 2 }],
            cargos: [{ id: 1, nome: 'adm' }, { id: 2, nome: 'gerente' }]
        })
    ];

    for (const html of paginas) {
        const formularios = Array.from(html.matchAll(/<form\b[\s\S]*?<\/form>/gi), resultado => resultado[0]);
        assert.ok(formularios.length > 0);

        for (const formulario of formularios) {
            assert.match(formulario, /name="csrfToken"/);
            assert.match(formulario, new RegExp(`value="${csrfToken}"`));
        }
    }
});

test('sidebar exibe controles administrativos somente para o cargo administrador', async () => {
    const sidebar = path.join(viewsDir, 'partials', 'sidebar.ejs');
    const htmlAdministrador = await ejs.renderFile(sidebar, dadosBase);
    const htmlTecnico = await ejs.renderFile(sidebar, { ...dadosBase, cargoId: 4 });

    assert.match(htmlAdministrador, /href="\/gestao-usuarios"/);
    assert.match(htmlAdministrador, /href="\/configuracoes"/);
    assert.doesNotMatch(htmlTecnico, /href="\/gestao-usuarios"/);
    assert.doesNotMatch(htmlTecnico, /href="\/configuracoes"/);
});

test('sidebar envia logout por POST com o token CSRF da sessão', async () => {
    const sidebar = path.join(viewsDir, 'partials', 'sidebar.ejs');
    const html = await ejs.renderFile(sidebar, dadosBase);
    const formularioLogout = html.match(/<form action="\/logout" method="POST"[\s\S]*?<\/form>/i)?.[0];

    assert.ok(formularioLogout);
    assert.match(formularioLogout, /name="csrfToken"/);
    assert.match(formularioLogout, new RegExp(`value="${csrfToken}"`));
    assert.doesNotMatch(html, /href="\/logout"/);
});

test('mantém nomes e destinos dos formulários públicos existentes', async () => {
    const login = await renderizar('login', { erro: null });
    const cadastro = await renderizar('cadastro', { erro: null });
    const recuperacao = await renderizar('esqueci-senha');
    const redefinicao = await renderizar('resetar-senha', { token: 'a'.repeat(64), erro: null });

    assert.match(login, /<form action="\/login" method="POST"/);
    assert.match(login, /name="email"/);
    assert.match(login, /name="senha"/);

    assert.match(cadastro, /<form action="\/cadastro" method="POST"/);
    assert.match(cadastro, /name="nome"/);
    assert.match(cadastro, /name="confirmarSenha"/);

    assert.match(recuperacao, /<form action="\/esqueci-senha" method="POST"/);
    assert.match(recuperacao, /name="email"/);

    assert.match(redefinicao, /<form action="\/redefinir-senha" method="POST"/);
    assert.match(redefinicao, /name="token"/);
    assert.match(redefinicao, /name="novaSenha"/);
    assert.match(redefinicao, /name="confirmarSenha"/);
});

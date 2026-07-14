const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');

const raizProjeto = path.resolve(__dirname, '..', '..');

function lerArquivosJavaScript(diretorio) {
    return fs.readdirSync(diretorio, { withFileTypes: true }).flatMap(entrada => {
        const caminho = path.join(diretorio, entrada.name);
        if (entrada.isDirectory()) return lerArquivosJavaScript(caminho);
        return entrada.isFile() && entrada.name.endsWith('.js')
            ? [{ caminho, codigo: fs.readFileSync(caminho, 'utf8') }]
            : [];
    });
}

test('mantém rotas responsáveis somente por URL, middleware e controller', () => {
    const arquivosRotas = lerArquivosJavaScript(path.join(raizProjeto, 'src', 'modules'))
        .filter(({ caminho }) => path.basename(caminho) === 'routes.js');

    assert.equal(arquivosRotas.length, 4);
    for (const { caminho, codigo } of arquivosRotas) {
        assert.doesNotMatch(codigo, /\bdb\.(?:execute|getConnection)\s*\(/, caminho);
        assert.doesNotMatch(codigo, /\bres\.(?:render|redirect|send|status)\s*\(/, caminho);
        assert.match(codigo, /require\('\.\/controller'\)/, caminho);
    }
});

test('mantém o acesso SQL dos módulos extraídos restrito aos repositories', () => {
    for (const modulo of ['autenticacao', 'gestao-usuarios', 'configuracoes']) {
        const diretorioModulo = path.join(raizProjeto, 'src', 'modules', modulo);
        const controller = fs.readFileSync(path.join(diretorioModulo, 'controller.js'), 'utf8');
        const repository = fs.readFileSync(path.join(diretorioModulo, 'repository.js'), 'utf8');

        assert.doesNotMatch(controller, /\bdb\.(?:execute|getConnection)\s*\(/, modulo);
        assert.doesNotMatch(controller, /\b(?:SELECT|INSERT|UPDATE|DELETE)\b/i, modulo);
        assert.match(repository, /\bdb\.(?:execute|getConnection)\s*\(/, modulo);
    }
});

test('mantém o serviço de gestão de usuários independente de HTTP', () => {
    const caminhoService = path.join(
        raizProjeto,
        'src',
        'modules',
        'gestao-usuarios',
        'service.js'
    );
    const service = fs.readFileSync(caminhoService, 'utf8');

    assert.doesNotMatch(service, /\b(?:req|res)\b/);
});

test('mantém declarações de endpoints fora da composição da aplicação', () => {
    const codigoApp = fs.readFileSync(path.join(raizProjeto, 'src', 'app.js'), 'utf8');

    assert.doesNotMatch(codigoApp, /\bapp\.(?:get|post|put|patch|delete)\s*\(/);
});

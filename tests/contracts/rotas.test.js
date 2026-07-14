const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');

const raizProjeto = path.resolve(__dirname, '..', '..');

function listarArquivosJavaScript(diretorio) {
    return fs.readdirSync(diretorio, { withFileTypes: true }).flatMap(entrada => {
        const caminho = path.join(diretorio, entrada.name);
        if (entrada.isDirectory()) return listarArquivosJavaScript(caminho);
        return entrada.isFile() && entrada.name.endsWith('.js') ? [caminho] : [];
    });
}

function listarRotasDeclaradas() {
    const arquivos = listarArquivosJavaScript(path.join(raizProjeto, 'src'));
    const codigo = arquivos.map(arquivo => fs.readFileSync(arquivo, 'utf8')).join('\n');
    const padraoRota = /app\.(get|post|put|patch|delete)\(\s*(['"`])([^'"`]+)\2/g;

    return Array.from(codigo.matchAll(padraoRota), correspondencia => ({
        metodo: correspondencia[1].toUpperCase(),
        caminho: correspondencia[3]
    })).sort((rotaA, rotaB) =>
        `${rotaA.caminho}:${rotaA.metodo}`.localeCompare(`${rotaB.caminho}:${rotaB.metodo}`)
    );
}

test('preserva o mapa atual de rotas durante as primeiras extrações', () => {
    const rotasEsperadas = [
        ['GET', '/'],
        ['GET', '/cadastro'],
        ['POST', '/cadastro'],
        ['GET', '/configuracoes'],
        ['POST', '/configuracoes/atualizar'],
        ['GET', '/dashboard'],
        ['GET', '/esqueci-senha'],
        ['POST', '/esqueci-senha'],
        ['GET', '/gestao-usuarios'],
        ['GET', '/gestao-usuarios/ativos'],
        ['GET', '/login'],
        ['POST', '/login'],
        ['GET', '/redefinir-senha/:token'],
        ['POST', '/redefinir-senha'],
        ['POST', '/logout'],
        ['POST', '/admin/alterar-cargo'],
        ['POST', '/admin/aprovar-usuario'],
        ['POST', '/admin/recusar-usuario']
    ].map(([metodo, caminho]) => ({ metodo, caminho }))
        .sort((rotaA, rotaB) =>
            `${rotaA.caminho}:${rotaA.metodo}`.localeCompare(`${rotaB.caminho}:${rotaB.metodo}`)
        );

    assert.deepEqual(listarRotasDeclaradas(), rotasEsperadas);
});

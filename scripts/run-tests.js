const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');

const alvo = process.argv[2] || 'tests';
if (!['tests', 'tests-db'].includes(alvo)) {
    throw new Error('O diretório de testes informado não é permitido.');
}
const diretorioTestes = path.resolve(__dirname, '..', alvo);

function listarTestes(diretorio) {
    return fs.readdirSync(diretorio, { withFileTypes: true })
        .sort((entradaA, entradaB) => entradaA.name.localeCompare(entradaB.name))
        .flatMap(entrada => {
            const caminho = path.join(diretorio, entrada.name);
            if (entrada.isDirectory()) return listarTestes(caminho);
            return entrada.isFile() && entrada.name.endsWith('.test.js') ? [caminho] : [];
        });
}

const resultado = spawnSync(process.execPath, ['--test', ...listarTestes(diretorioTestes)], {
    stdio: 'inherit'
});

if (resultado.error) throw resultado.error;
process.exitCode = resultado.status ?? 1;

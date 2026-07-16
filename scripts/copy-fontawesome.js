const fs = require('node:fs/promises');
const path = require('node:path');

const raizProjeto = path.resolve(__dirname, '..');
const origem = path.join(raizProjeto, 'node_modules', '@fortawesome', 'fontawesome-free');
const destino = path.join(raizProjeto, 'public', 'vendor', 'fontawesome');

async function copiarFontAwesome() {
    await fs.rm(destino, { recursive: true, force: true });
    await Promise.all([
        fs.mkdir(path.join(destino, 'css'), { recursive: true }),
        fs.cp(path.join(origem, 'webfonts'), path.join(destino, 'webfonts'), { recursive: true })
    ]);
    await fs.copyFile(
        path.join(origem, 'css', 'all.min.css'),
        path.join(destino, 'css', 'all.min.css')
    );
    await fs.copyFile(
        path.join(origem, 'LICENSE.txt'),
        path.join(destino, 'LICENSE.txt')
    );
}

copiarFontAwesome().catch(() => {
    console.error('Não foi possível copiar os assets locais do Font Awesome.');
    process.exitCode = 1;
});

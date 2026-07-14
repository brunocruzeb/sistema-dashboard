const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');

const { criarArmazenamentoLogo } = require('../../src/services/armazenamento-logo');

async function criarDiretorioTemporario(t) {
    const diretorio = await fs.mkdtemp(path.join(os.tmpdir(), 'sistema-dashboard-logo-'));
    t.after(() => fs.rm(diretorio, { recursive: true, force: true }));
    return diretorio;
}

test('salva logo sem sobrescrever arquivo e devolve a URL pública', async t => {
    const logosDir = await criarDiretorioTemporario(t);
    const armazenamento = criarArmazenamentoLogo({ logosDir });
    const nomeArquivo = `${'a'.repeat(64)}.png`;
    const conteudo = Buffer.from('conteúdo de teste');

    const url = await armazenamento.salvarLogoLocal(nomeArquivo, conteudo);

    assert.equal(url, `/uploads/logos/${nomeArquivo}`);
    assert.deepEqual(await fs.readFile(path.join(logosDir, nomeArquivo)), conteudo);
    await assert.rejects(
        armazenamento.salvarLogoLocal(nomeArquivo, conteudo),
        err => err.code === 'EEXIST'
    );
});

test('remove somente URLs locais com o formato gerado pela aplicação', async t => {
    const logosDir = await criarDiretorioTemporario(t);
    const armazenamento = criarArmazenamentoLogo({ logosDir });
    const nomeArquivo = `${'b'.repeat(64)}.jpg`;
    const url = await armazenamento.salvarLogoLocal(nomeArquivo, Buffer.from('logo'));

    await armazenamento.removerLogoLocal('https://example.test/logo.jpg');
    assert.equal((await fs.stat(path.join(logosDir, nomeArquivo))).isFile(), true);

    await armazenamento.removerLogoLocal(url);
    await assert.rejects(
        fs.stat(path.join(logosDir, nomeArquivo)),
        err => err.code === 'ENOENT'
    );
});

test('ignora arquivo local já ausente', async t => {
    const logosDir = await criarDiretorioTemporario(t);
    const armazenamento = criarArmazenamentoLogo({ logosDir });
    const urlInexistente = `/uploads/logos/${'c'.repeat(64)}.webp`;

    await assert.doesNotReject(armazenamento.removerLogoLocal(urlInexistente));
});

test('registra falha inesperada ao remover sem propagá-la', async () => {
    const erro = Object.assign(new Error('sem permissão'), { code: 'EACCES' });
    const errosRegistrados = [];
    const armazenamento = criarArmazenamentoLogo({
        fsApi: {
            async unlink() {
                throw erro;
            }
        },
        logger: {
            error(...argumentos) {
                errosRegistrados.push(argumentos);
            }
        }
    });

    await armazenamento.removerLogoLocal(`/uploads/logos/${'d'.repeat(64)}.png`);

    assert.deepEqual(errosRegistrados, [['Erro ao remover logo antiga:', erro]]);
});

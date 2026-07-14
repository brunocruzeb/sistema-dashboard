const assert = require('node:assert/strict');
const test = require('node:test');
const sharp = require('sharp');

const { processarLogo } = require('../../src/services/processamento-logo');

async function criarImagem(formato, largura = 40, altura = 30) {
    let imagem = sharp({
        create: {
            width: largura,
            height: altura,
            channels: 4,
            background: { r: 20, g: 100, b: 180, alpha: 1 }
        }
    });

    if (formato === 'jpeg') imagem = imagem.jpeg();
    if (formato === 'png') imagem = imagem.png();
    if (formato === 'webp') imagem = imagem.webp();

    return imagem.toBuffer();
}

test('preserva os formatos PNG, JPEG e WebP permitidos', async t => {
    const casos = [
        { formato: 'png', extensao: 'png' },
        { formato: 'jpeg', extensao: 'jpg' },
        { formato: 'webp', extensao: 'webp' }
    ];

    for (const caso of casos) {
        await t.test(caso.formato, async () => {
            const entrada = await criarImagem(caso.formato);
            const resultado = await processarLogo(entrada);
            const metadados = await sharp(resultado.buffer).metadata();

            assert.equal(resultado.extensao, caso.extensao);
            assert.equal(metadados.format, caso.formato);
            assert.ok(resultado.buffer.length <= 2 * 1024 * 1024);
        });
    }
});

test('redimensiona a imagem para caber em 1024 por 1024 sem ampliar', async () => {
    const entrada = await criarImagem('png', 1600, 800);
    const resultado = await processarLogo(entrada);
    const metadados = await sharp(resultado.buffer).metadata();

    assert.equal(metadados.width, 1024);
    assert.equal(metadados.height, 512);
});

test('normaliza arquivo inválido como erro 400', async () => {
    await assert.rejects(
        processarLogo(Buffer.from('não é uma imagem')),
        err => {
            assert.equal(err.statusCode, 400);
            assert.equal(err.message, 'Envie uma imagem PNG, JPEG ou WebP válida.');
            return true;
        }
    );
});

test('rejeita formato de imagem não permitido', async () => {
    const svg = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20"></svg>');

    await assert.rejects(
        processarLogo(svg),
        err => {
            assert.equal(err.statusCode, 400);
            assert.equal(err.message, 'Envie uma imagem PNG, JPEG ou WebP válida.');
            return true;
        }
    );
});

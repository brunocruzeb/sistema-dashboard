const sharp = require('sharp');

const LIMITE_LOGO_BYTES = 2 * 1024 * 1024;

function erroUploadInvalido(mensagem) {
    const err = new Error(mensagem);
    err.statusCode = 400;
    return err;
}

async function processarLogo(buffer) {
    try {
        let imagem = sharp(buffer, { failOn: 'error', limitInputPixels: 16_000_000 });
        const metadados = await imagem.metadata();
        const extensoes = { jpeg: 'jpg', png: 'png', webp: 'webp' };
        const extensao = extensoes[metadados.format];

        if (!extensao || !metadados.width || !metadados.height) {
            throw erroUploadInvalido('Envie uma imagem PNG, JPEG ou WebP válida.');
        }

        imagem = imagem.rotate().resize({
            width: 1024,
            height: 1024,
            fit: 'inside',
            withoutEnlargement: true
        });

        if (extensao === 'jpg') imagem = imagem.jpeg({ quality: 85, mozjpeg: true });
        if (extensao === 'png') imagem = imagem.png({ compressionLevel: 9 });
        if (extensao === 'webp') imagem = imagem.webp({ quality: 85 });

        const imagemProcessada = await imagem.toBuffer();
        if (imagemProcessada.length > LIMITE_LOGO_BYTES) {
            throw erroUploadInvalido('A logo processada deve ter no máximo 2 MB.');
        }

        return { buffer: imagemProcessada, extensao };
    } catch (err) {
        if (err.statusCode === 400) throw err;
        throw erroUploadInvalido('Envie uma imagem PNG, JPEG ou WebP válida.');
    }
}

module.exports = {
    processarLogo
};

const fs = require('fs/promises');
const path = require('path');

const logosDirPadrao = path.resolve(__dirname, '..', '..', 'public', 'uploads', 'logos');
const formatoLogoLocal = /^\/uploads\/logos\/[a-f0-9]{64}\.(png|jpg|webp)$/;

function criarArmazenamentoLogo({
    logosDir = logosDirPadrao,
    fsApi = fs,
    logger = console
} = {}) {
    async function salvarLogoLocal(nomeArquivo, buffer) {
        await fsApi.mkdir(logosDir, { recursive: true });
        await fsApi.writeFile(path.join(logosDir, nomeArquivo), buffer, { flag: 'wx' });
        return `/uploads/logos/${nomeArquivo}`;
    }

    async function removerLogoLocal(logoUrl) {
        if (!formatoLogoLocal.test(logoUrl || '')) return;

        try {
            await fsApi.unlink(path.join(logosDir, path.basename(logoUrl)));
        } catch (err) {
            if (err.code !== 'ENOENT') logger.error('Erro ao remover logo antiga:', err);
        }
    }

    return {
        salvarLogoLocal,
        removerLogoLocal
    };
}

const armazenamentoLogoPadrao = criarArmazenamentoLogo();

module.exports = {
    criarArmazenamentoLogo,
    salvarLogoLocal: armazenamentoLogoPadrao.salvarLogoLocal,
    removerLogoLocal: armazenamentoLogoPadrao.removerLogoLocal
};

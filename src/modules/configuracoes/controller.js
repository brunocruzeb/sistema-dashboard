const crypto = require('crypto');

function criarConfiguracoesController({
    repositorio,
    processarLogo,
    salvarLogoLocal,
    removerLogoLocal,
    cryptoApi = crypto,
    logger = console
} = {}) {
    function exibirConfiguracoes(req, res) {
        return res.render('configuracoes', {
            paginaAtiva: 'configuracoes',
            tituloPagina: 'Configurações',
            subtituloPagina: 'SISTEMA',
            querySucesso: req.query.sucesso === '1'
        });
    }

    async function atualizarConfiguracoes(req, res) {
        const nomeEmpresa = typeof req.body.nomeEmpresa === 'string' ? req.body.nomeEmpresa.trim() : '';
        const descricao = typeof req.body.descricao === 'string' ? req.body.descricao.trim() : '';

        if (!nomeEmpresa || nomeEmpresa.length > 150 || descricao.length > 255) {
            return res.status(400).send('Nome ou descrição inválidos.');
        }

        let novoArquivoUrl = null;

        try {
            const configuracaoAtual = await repositorio.buscarConfiguracao();
            if (!configuracaoAtual) return res.status(404).send('Configurações da empresa não encontradas.');

            const logoAtualUrl = configuracaoAtual.logo_url;

            if (req.file) {
                const logoProcessada = await processarLogo(req.file.buffer);
                const nomeArquivo = `${cryptoApi.randomBytes(32).toString('hex')}.${logoProcessada.extensao}`;
                novoArquivoUrl = await salvarLogoLocal(nomeArquivo, logoProcessada.buffer);
            }

            if (novoArquivoUrl) {
                const linhasAfetadas = await repositorio.atualizarComLogo({
                    nomeEmpresa,
                    descricao,
                    novaLogoUrl: novoArquivoUrl,
                    configuracaoAtual
                });

                if (linhasAfetadas === 0) {
                    await removerLogoLocal(novoArquivoUrl);
                    novoArquivoUrl = null;
                    return res.status(409).send('As configurações foram alteradas por outra operação. Recarregue a página e tente novamente.');
                }

                novoArquivoUrl = null;
                await removerLogoLocal(logoAtualUrl);
            } else {
                await repositorio.atualizarSemLogo({ nomeEmpresa, descricao });
            }

            return res.redirect('/configuracoes?sucesso=1');
        } catch (err) {
            if (novoArquivoUrl) await removerLogoLocal(novoArquivoUrl);
            if (err.statusCode === 400) return res.status(400).send(err.message);
            logger.error('Erro ao atualizar configurações:', err);
            return res.status(500).send('Não foi possível atualizar as configurações.');
        }
    }

    return {
        exibirConfiguracoes,
        atualizarConfiguracoes
    };
}

module.exports = {
    criarConfiguracoesController
};

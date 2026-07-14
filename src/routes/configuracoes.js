const crypto = require('crypto');

const { verificarAdmin } = require('../middlewares/autorizacao');
const { verificarCsrf } = require('../middlewares/csrf');

function registrarRotasConfiguracoes(app, {
    db,
    receberLogo,
    processarLogo,
    salvarLogoLocal,
    removerLogoLocal,
    cryptoApi = crypto,
    logger = console
} = {}) {
    app.get('/configuracoes', verificarAdmin, (req, res) => {
        res.render('configuracoes', {
            paginaAtiva: 'configuracoes',
            tituloPagina: 'Configurações',
            subtituloPagina: 'SISTEMA',
            querySucesso: req.query.sucesso === '1'
        });
    });

    app.post('/configuracoes/atualizar', verificarAdmin, receberLogo, verificarCsrf, async (req, res) => {
        const nomeEmpresa = typeof req.body.nomeEmpresa === 'string' ? req.body.nomeEmpresa.trim() : '';
        const descricao = typeof req.body.descricao === 'string' ? req.body.descricao.trim() : '';

        if (!nomeEmpresa || nomeEmpresa.length > 150 || descricao.length > 255) {
            return res.status(400).send('Nome ou descrição inválidos.');
        }

        let novoArquivoUrl = null;

        try {
            const [configuracoes] = await db.execute('SELECT nome_empresa, descricao, logo_url FROM configuracoes WHERE id = 1');
            if (configuracoes.length === 0) return res.status(404).send('Configurações da empresa não encontradas.');

            const configuracaoAtual = configuracoes[0];
            const logoAtualUrl = configuracaoAtual.logo_url;

            if (req.file) {
                const logoProcessada = await processarLogo(req.file.buffer);
                const nomeArquivo = `${cryptoApi.randomBytes(32).toString('hex')}.${logoProcessada.extensao}`;
                novoArquivoUrl = await salvarLogoLocal(nomeArquivo, logoProcessada.buffer);
            }

            if (novoArquivoUrl) {
                const [resultado] = await db.execute(
                    `UPDATE configuracoes
                     SET nome_empresa = ?, descricao = ?, logo_url = ?
                     WHERE id = 1 AND nome_empresa <=> ? AND descricao <=> ? AND logo_url <=> ?`,
                    [
                        nomeEmpresa,
                        descricao,
                        novoArquivoUrl,
                        configuracaoAtual.nome_empresa,
                        configuracaoAtual.descricao,
                        logoAtualUrl
                    ]
                );

                if (resultado.affectedRows === 0) {
                    await removerLogoLocal(novoArquivoUrl);
                    novoArquivoUrl = null;
                    return res.status(409).send('As configurações foram alteradas por outra operação. Recarregue a página e tente novamente.');
                }

                novoArquivoUrl = null;
                await removerLogoLocal(logoAtualUrl);
            } else {
                await db.execute(
                    'UPDATE configuracoes SET nome_empresa = ?, descricao = ? WHERE id = 1',
                    [nomeEmpresa, descricao]
                );
            }

            return res.redirect('/configuracoes?sucesso=1');
        } catch (err) {
            if (novoArquivoUrl) await removerLogoLocal(novoArquivoUrl);
            if (err.statusCode === 400) return res.status(400).send(err.message);
            logger.error('Erro ao atualizar configurações:', err);
            return res.status(500).send('Não foi possível atualizar as configurações.');
        }
    });
}

module.exports = {
    registrarRotasConfiguracoes
};

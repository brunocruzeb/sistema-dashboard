function criarConfiguracoesRepository({ db } = {}) {
    async function buscarConfiguracao() {
        const [configuracoes] = await db.execute(
            'SELECT nome_empresa, descricao, logo_url FROM configuracoes WHERE id = 1'
        );
        return configuracoes[0] || null;
    }

    async function atualizarSemLogo({ nomeEmpresa, descricao }) {
        const [resultado] = await db.execute(
            'UPDATE configuracoes SET nome_empresa = ?, descricao = ? WHERE id = 1',
            [nomeEmpresa, descricao]
        );
        return resultado;
    }

    async function atualizarComLogo({
        nomeEmpresa,
        descricao,
        novaLogoUrl,
        configuracaoAtual
    }) {
        const [resultado] = await db.execute(
            `UPDATE configuracoes
                     SET nome_empresa = ?, descricao = ?, logo_url = ?
                     WHERE id = 1 AND nome_empresa <=> ? AND descricao <=> ? AND logo_url <=> ?`,
            [
                nomeEmpresa,
                descricao,
                novaLogoUrl,
                configuracaoAtual.nome_empresa,
                configuracaoAtual.descricao,
                configuracaoAtual.logo_url
            ]
        );
        return resultado.affectedRows;
    }

    return {
        buscarConfiguracao,
        atualizarSemLogo,
        atualizarComLogo
    };
}

module.exports = {
    criarConfiguracoesRepository
};

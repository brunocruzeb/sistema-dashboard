function criarEmpresaPadrao() {
    return {
        nome_empresa: 'FD Técnicos',
        logo_url: 'https://via.placeholder.com/150',
        descricao: 'Sistemas'
    };
}

function criarMiddlewareContextoViews(db, logger = console) {
    return async function carregarContextoViews(req, res, next) {
        const empresaPadrao = criarEmpresaPadrao();
        res.locals.empresa = empresaPadrao;
        res.locals.logoUrl = empresaPadrao.logo_url;
        res.locals.nomeEmpresa = empresaPadrao.nome_empresa;
        res.locals.descricao = empresaPadrao.descricao;
        res.locals.nomeUsuario = req.session.usuarioNome || 'Visitante';
        res.locals.cargoId = null;
        res.locals.usuarioAtivo = false;

        try {
            const [config] = await db.execute(
                'SELECT nome_empresa, logo_url, descricao FROM configuracoes WHERE id = 1'
            );
            const empresaData = config.length > 0 ? config[0] : empresaPadrao;

            res.locals.empresa = empresaData;
            res.locals.logoUrl = empresaData.logo_url;
            res.locals.nomeEmpresa = empresaData.nome_empresa;
            res.locals.descricao = empresaData.descricao;

            if (req.session.usuarioId) {
                const [user] = await db.execute(
                    'SELECT cargo_id, status FROM usuarios WHERE id = ?',
                    [req.session.usuarioId]
                );
                res.locals.cargoId = user.length > 0 ? user[0].cargo_id : null;
                res.locals.usuarioAtivo = user.length > 0 && user[0].status !== 'inativo';
            }
        } catch (err) {
            logger.error('Erro Middleware:', err);
        }

        next();
    };
}

module.exports = {
    criarMiddlewareContextoViews
};

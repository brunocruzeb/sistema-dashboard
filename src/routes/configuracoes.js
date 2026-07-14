const { verificarAdmin } = require('../middlewares/autorizacao');
const { verificarCsrf } = require('../middlewares/csrf');
const { criarConfiguracoesController } = require('../controllers/configuracoes');

function registrarRotasConfiguracoes(app, {
    db,
    receberLogo,
    processarLogo,
    salvarLogoLocal,
    removerLogoLocal,
    cryptoApi,
    logger = console
} = {}) {
    const controller = criarConfiguracoesController({
        db,
        processarLogo,
        salvarLogoLocal,
        removerLogoLocal,
        cryptoApi,
        logger
    });

    app.get('/configuracoes', verificarAdmin, controller.exibirConfiguracoes);
    app.post('/configuracoes/atualizar', verificarAdmin, receberLogo, verificarCsrf, controller.atualizarConfiguracoes);
}

module.exports = {
    registrarRotasConfiguracoes
};

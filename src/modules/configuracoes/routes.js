const { verificarAdmin } = require('../../middlewares/autorizacao');
const { verificarCsrf } = require('../../middlewares/csrf');
const { criarConfiguracoesController } = require('./controller');
const { criarConfiguracoesRepository } = require('./repository');

function registrarRotasConfiguracoes(app, {
    db,
    receberLogo,
    processarLogo,
    salvarLogoLocal,
    removerLogoLocal,
    cryptoApi,
    logger = console,
    repositorio = criarConfiguracoesRepository({ db })
} = {}) {
    const controller = criarConfiguracoesController({
        repositorio,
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

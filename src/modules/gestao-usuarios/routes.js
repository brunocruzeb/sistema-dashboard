const { verificarAdmin } = require('../../middlewares/autorizacao');
const { verificarCsrf } = require('../../middlewares/csrf');
const { criarGestaoUsuariosController } = require('./controller');
const { criarGestaoUsuariosRepository } = require('./repository');
const { criarGestaoUsuariosService } = require('./service');

function registrarRotasGestaoUsuarios(app, {
    db,
    enviarEmail = async () => false,
    env = process.env,
    logger = console,
    repositorio = criarGestaoUsuariosRepository({ db }),
    servico = criarGestaoUsuariosService({ repositorio })
} = {}) {
    const controller = criarGestaoUsuariosController({
        repositorio,
        servico,
        enviarEmail,
        env,
        logger
    });

    app.post('/admin/alterar-cargo', verificarAdmin, verificarCsrf, controller.alterarCargo);
    app.post('/admin/aprovar-usuario', verificarAdmin, verificarCsrf, controller.aprovarUsuario);
    app.post('/admin/recusar-usuario', verificarAdmin, verificarCsrf, controller.recusarUsuario);
    app.get('/gestao-usuarios', verificarAdmin, controller.listarPendentes);
    app.get('/gestao-usuarios/ativos', verificarAdmin, controller.listarAtivos);
}

module.exports = {
    registrarRotasGestaoUsuarios
};

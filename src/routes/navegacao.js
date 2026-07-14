const { verificarAutenticacao } = require('../middlewares/autorizacao');
const { verificarCsrf } = require('../middlewares/csrf');
const {
    redirecionarParaLogin,
    exibirDashboard,
    encerrarSessao
} = require('../controllers/navegacao');

function registrarRotaInicial(app) {
    app.get('/', redirecionarParaLogin);
}

function registrarRotaDashboard(app) {
    app.get('/dashboard', verificarAutenticacao, exibirDashboard);
}

function registrarRotaLogout(app) {
    app.post('/logout', verificarCsrf, encerrarSessao);
}

module.exports = {
    registrarRotaInicial,
    registrarRotaDashboard,
    registrarRotaLogout
};

const { criarAutenticacaoController } = require('../controllers/autenticacao');

function registrarRotasAutenticacao(app, {
    db,
    smtpConfigurado = false,
    enviarEmail = async () => false,
    env = process.env,
    bcryptApi
} = {}) {
    const controller = criarAutenticacaoController({
        db,
        smtpConfigurado,
        enviarEmail,
        env,
        bcryptApi
    });

    app.get('/login', controller.exibirLogin);
    app.post('/login', controller.autenticar);
    app.get('/esqueci-senha', controller.exibirRecuperacaoSenha);
    app.post('/esqueci-senha', controller.solicitarRecuperacaoSenha);
    app.get('/cadastro', controller.exibirCadastro);
    app.post('/cadastro', controller.cadastrar);
}

module.exports = {
    registrarRotasAutenticacao
};

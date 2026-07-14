const { criarAutenticacaoController } = require('./controller');
const { criarAutenticacaoRepository } = require('./repository');

function registrarRotasAutenticacao(app, {
    db,
    smtpConfigurado = false,
    enviarEmail = async () => false,
    env = process.env,
    bcryptApi,
    repositorio = criarAutenticacaoRepository({ db })
} = {}) {
    const controller = criarAutenticacaoController({
        repositorio,
        smtpConfigurado,
        enviarEmail,
        env,
        bcryptApi
    });

    app.get('/login', controller.exibirLogin);
    app.post('/login', controller.autenticar);
    app.get('/esqueci-senha', controller.exibirRecuperacaoSenha);
    app.post('/esqueci-senha', controller.solicitarRecuperacaoSenha);
    app.get('/redefinir-senha/:token', controller.exibirRedefinicaoSenha);
    app.post('/redefinir-senha', controller.redefinirSenha);
    app.get('/cadastro', controller.exibirCadastro);
    app.post('/cadastro', controller.cadastrar);
}

module.exports = {
    registrarRotasAutenticacao
};

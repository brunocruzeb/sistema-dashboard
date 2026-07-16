const express = require('express');
const session = require('express-session');
const bcrypt = require('bcrypt');
const path = require('path');

const { garantirCsrfToken } = require('./middlewares/csrf');
const { criarMiddlewareContextoViews } = require('./middlewares/contexto-views');
const { receberLogo: receberLogoPadrao } = require('./middlewares/upload-logo');
const { processarLogo: processarLogoPadrao } = require('./services/processamento-logo');
const {
    salvarLogoLocal: salvarLogoLocalPadrao,
    removerLogoLocal: removerLogoLocalPadrao
} = require('./services/armazenamento-logo');
const { registrarRotasAutenticacao } = require('./modules/autenticacao/routes');
const { registrarRotasGestaoUsuarios } = require('./modules/gestao-usuarios/routes');
const { registrarRotasConfiguracoes } = require('./modules/configuracoes/routes');
const {
    registrarRotaInicial,
    registrarRotaDashboard,
    registrarRotaLogout
} = require('./modules/navegacao/routes');

const raizProjeto = path.resolve(__dirname, '..');

function criarApp({
    db,
    smtpConfigurado = false,
    enviarEmail = async () => false,
    sessionSecret,
    sessionStore,
    emProducao = false,
    env = process.env,
    bcryptApi = bcrypt,
    receberLogo = receberLogoPadrao,
    processarLogo = processarLogoPadrao,
    salvarLogoLocal = salvarLogoLocalPadrao,
    removerLogoLocal = removerLogoLocalPadrao
} = {}) {
    if (!sessionSecret) {
        throw new Error('SESSION_SECRET deve ser definido no ambiente.');
    }

    const app = express();

    app.set('view engine', 'ejs');
    app.set('views', path.join(raizProjeto, 'views'));
    if (emProducao) app.set('trust proxy', 1);
    app.use(express.urlencoded({ extended: true }));
    app.use((req, res, next) => {
        res.setHeader('X-Content-Type-Options', 'nosniff');
        next();
    });
    app.use(express.static(path.join(raizProjeto, 'public')));

    const configuracaoSessao = {
        secret: sessionSecret,
        resave: false,
        saveUninitialized: false,
        cookie: {
            secure: emProducao,
            httpOnly: true,
            sameSite: 'lax',
            maxAge: 1000 * 60 * 60 * 24 * 7
        }
    };
    if (sessionStore) configuracaoSessao.store = sessionStore;
    app.use(session(configuracaoSessao));

    app.use(garantirCsrfToken);
    app.use(criarMiddlewareContextoViews(db));

    registrarRotaInicial(app);
    registrarRotasAutenticacao(app, {
        db,
        smtpConfigurado,
        enviarEmail,
        env,
        bcryptApi
    });
    registrarRotasGestaoUsuarios(app, {
        db,
        enviarEmail,
        env
    });

    registrarRotaDashboard(app);
    registrarRotasConfiguracoes(app, {
        db,
        receberLogo,
        processarLogo,
        salvarLogoLocal,
        removerLogoLocal
    });

    registrarRotaLogout(app);

    app.use((err, req, res, next) => {
        console.error('Erro não tratado:', err);
        if (res.headersSent) return next(err);
        return res.status(500).send('Ocorreu um erro interno. Tente novamente mais tarde.');
    });

    return app;
}

module.exports = {
    criarApp
};

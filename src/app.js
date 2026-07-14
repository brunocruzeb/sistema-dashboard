const express = require('express');
const session = require('express-session');
const bcrypt = require('bcrypt');
const path = require('path');

const { garantirCsrfToken, verificarCsrf } = require('./middlewares/csrf');
const { verificarAutenticacao } = require('./middlewares/autorizacao');
const { criarMiddlewareContextoViews } = require('./middlewares/contexto-views');
const { receberLogo: receberLogoPadrao } = require('./middlewares/upload-logo');
const { processarLogo: processarLogoPadrao } = require('./services/processamento-logo');
const {
    salvarLogoLocal: salvarLogoLocalPadrao,
    removerLogoLocal: removerLogoLocalPadrao
} = require('./services/armazenamento-logo');
const { registrarRotasAutenticacao } = require('./routes/autenticacao');
const { registrarRotasGestaoUsuarios } = require('./routes/gestao-usuarios');
const { registrarRotasConfiguracoes } = require('./routes/configuracoes');

const raizProjeto = path.resolve(__dirname, '..');

function criarApp({
    db,
    smtpConfigurado = false,
    enviarEmail = async () => false,
    sessionSecret,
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

    app.use(session({
        secret: sessionSecret,
        resave: false,
        saveUninitialized: false,
        cookie: {
            secure: emProducao,
            httpOnly: true,
            sameSite: 'lax',
            maxAge: 1000 * 60 * 60 * 24 * 7
        }
    }));

    app.use(garantirCsrfToken);
    app.use(criarMiddlewareContextoViews(db));

    app.get('/', (req, res) => res.redirect('/login'));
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

    app.get('/dashboard', verificarAutenticacao, (req, res) => {
        res.render('dashboard', { paginaAtiva: 'dashboard', tituloPagina: 'Dashboard', subtituloPagina: 'GERAL' });
    });
    registrarRotasConfiguracoes(app, {
        db,
        receberLogo,
        processarLogo,
        salvarLogoLocal,
        removerLogoLocal
    });

    app.post('/logout', verificarCsrf, (req, res) => req.session.destroy(() => res.redirect('/login')));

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

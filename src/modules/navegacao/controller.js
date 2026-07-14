function redirecionarParaLogin(req, res) {
    return res.redirect('/login');
}

function exibirDashboard(req, res) {
    return res.render('dashboard', {
        paginaAtiva: 'dashboard',
        tituloPagina: 'Dashboard',
        subtituloPagina: 'GERAL'
    });
}

function encerrarSessao(req, res) {
    return req.session.destroy(() => res.redirect('/login'));
}

module.exports = {
    redirecionarParaLogin,
    exibirDashboard,
    encerrarSessao
};

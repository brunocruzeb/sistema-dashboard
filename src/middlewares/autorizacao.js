const CARGO_ADMINISTRADOR_ID = 1;

function verificarAutenticacao(req, res, next) {
    if (req.session.usuarioId && res.locals.usuarioAtivo) return next();
    res.redirect('/login');
}

function verificarAdmin(req, res, next) {
    if (req.session.usuarioId && res.locals.usuarioAtivo &&
        res.locals.cargoId === CARGO_ADMINISTRADOR_ID) {
        return next();
    }

    return res.status(403).send('<script>alert("Acesso Negado!"); window.location.href = "/dashboard";</script>');
}

module.exports = {
    verificarAutenticacao,
    verificarAdmin
};

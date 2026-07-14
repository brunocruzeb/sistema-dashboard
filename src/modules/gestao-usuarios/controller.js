function criarGestaoUsuariosController({
    repositorio,
    enviarEmail = async () => false,
    env = process.env,
    logger = console
} = {}) {
    async function executarAtualizacao(usuarioId, novoCargoId, res, req) {
        usuarioId = Number(usuarioId);
        novoCargoId = Number(novoCargoId);

        if (!Number.isInteger(usuarioId) || usuarioId <= 0 ||
            !Number.isInteger(novoCargoId) || novoCargoId <= 0) {
            return res.status(400).send('Usuário ou cargo inválido.');
        }

        try {
            const resultado = await repositorio.executarEmTransacao(async transacao => {
                const administradores = await transacao.listarAdministradoresComBloqueio();
                const usuario = await transacao.buscarUsuarioComBloqueio(usuarioId);

                if (!usuario) {
                    await transacao.cancelar();
                    return { status: 404, mensagem: 'Usuário não encontrado.' };
                }

                if (!(await transacao.cargoExiste(novoCargoId))) {
                    await transacao.cancelar();
                    return { status: 400, mensagem: 'Cargo inválido.' };
                }

                if (usuario.cargo_id === 1 && novoCargoId !== 1) {
                    if (usuarioId === Number(req.session.usuarioId)) {
                        await transacao.cancelar();
                        return {
                            status: 400,
                            mensagem: 'Não é permitido alterar o próprio cargo administrativo.'
                        };
                    }

                    if (administradores.length <= 1) {
                        await transacao.cancelar();
                        return {
                            status: 400,
                            mensagem: 'Não é permitido remover o último administrador.'
                        };
                    }
                }

                await transacao.atualizarCargo(usuarioId, novoCargoId);
                return { usuario };
            });

            if (resultado.mensagem) {
                return res.status(resultado.status).send(resultado.mensagem);
            }

            if (resultado.usuario.cargo_id === 5 && novoCargoId != 5) {
                await enviarEmail({
                    from: `"FD Técnicos" <${env.SMTP_FROM || env.SMTP_USER}>`,
                    to: resultado.usuario.email,
                    subject: 'Conta Aprovada!',
                    text: 'Parabéns! Seu cadastro foi aprovado e seu acesso ao sistema está liberado.'
                });
            }
            return res.redirect(req.get('Referer') || '/dashboard');
        } catch (err) {
            logger.error(err);
            return res.status(500).send('Erro ao processar.');
        }
    }

    function alterarCargo(req, res) {
        return executarAtualizacao(req.body.usuarioId, req.body.novoCargoId, res, req);
    }

    function aprovarUsuario(req, res) {
        return executarAtualizacao(req.body.usuarioId, req.body.cargoId, res, req);
    }

    async function recusarUsuario(req, res) {
        const usuarioId = Number(req.body.usuarioId);

        if (!Number.isInteger(usuarioId) || usuarioId <= 0) {
            return res.status(400).send('Usuário inválido.');
        }

        try {
            const linhasAfetadas = await repositorio.recusarUsuarioPendente(usuarioId);

            if (linhasAfetadas === 0) {
                return res.status(404).send('Usuário pendente não encontrado.');
            }

            return res.redirect('/gestao-usuarios');
        } catch (err) {
            logger.error('Erro ao recusar usuário:', err);
            return res.status(500).send('Erro ao processar.');
        }
    }

    async function listarPendentes(req, res) {
        const pendentes = await repositorio.listarPendentes();
        const cargos = await repositorio.listarCargos();
        return res.render('gestao-usuarios', {
            paginaAtiva: 'gestao',
            pendentes,
            cargos,
            tituloPagina: 'Gestão de Acesso',
            subtituloPagina: 'PENDENTES'
        });
    }

    async function listarAtivos(req, res) {
        const ativos = await repositorio.listarAtivos();
        const cargos = await repositorio.listarCargos();
        return res.render('gestao-ativos', {
            paginaAtiva: 'gestao',
            ativos,
            cargos,
            tituloPagina: 'Gestão de Acesso',
            subtituloPagina: 'USUÁRIOS ATIVOS'
        });
    }

    return {
        alterarCargo,
        aprovarUsuario,
        recusarUsuario,
        listarPendentes,
        listarAtivos
    };
}

module.exports = {
    criarGestaoUsuariosController
};

function criarGestaoUsuariosController({
    db,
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

        let connection;

        try {
            connection = await db.getConnection();
            await connection.beginTransaction();

            const [admins] = await connection.execute('SELECT id FROM usuarios WHERE cargo_id = 1 FOR UPDATE');
            const [users] = await connection.execute('SELECT email, cargo_id FROM usuarios WHERE id = ? FOR UPDATE', [usuarioId]);
            const user = users[0];

            if (!user) {
                await connection.rollback();
                return res.status(404).send('Usuário não encontrado.');
            }

            const [cargos] = await connection.execute('SELECT id FROM cargos WHERE id = ?', [novoCargoId]);
            if (cargos.length === 0) {
                await connection.rollback();
                return res.status(400).send('Cargo inválido.');
            }

            if (user.cargo_id === 1 && novoCargoId !== 1) {
                if (usuarioId === Number(req.session.usuarioId)) {
                    await connection.rollback();
                    return res.status(400).send('Não é permitido alterar o próprio cargo administrativo.');
                }

                if (admins.length <= 1) {
                    await connection.rollback();
                    return res.status(400).send('Não é permitido remover o último administrador.');
                }
            }

            await connection.execute('UPDATE usuarios SET cargo_id = ? WHERE id = ?', [novoCargoId, usuarioId]);
            await connection.commit();
            connection.release();
            connection = null;

            if (user && user.cargo_id === 5 && novoCargoId != 5) {
                await enviarEmail({
                    from: `"FD Técnicos" <${env.SMTP_FROM || env.SMTP_USER}>`,
                    to: user.email,
                    subject: 'Conta Aprovada!',
                    text: 'Parabéns! Seu cadastro foi aprovado e seu acesso ao sistema está liberado.'
                });
            }
            return res.redirect(req.get('Referer') || '/dashboard');
        } catch (err) {
            if (connection) await connection.rollback();
            logger.error(err);
            return res.status(500).send('Erro ao processar.');
        } finally {
            if (connection) connection.release();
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
            const [result] = await db.execute('DELETE FROM usuarios WHERE id = ? AND cargo_id = 5', [usuarioId]);

            if (result.affectedRows === 0) {
                return res.status(404).send('Usuário pendente não encontrado.');
            }

            return res.redirect('/gestao-usuarios');
        } catch (err) {
            logger.error('Erro ao recusar usuário:', err);
            return res.status(500).send('Erro ao processar.');
        }
    }

    async function listarPendentes(req, res) {
        const [pendentes] = await db.execute('SELECT id, nome, email FROM usuarios WHERE cargo_id = 5');
        const [cargos] = await db.execute('SELECT id, nome FROM cargos');
        return res.render('gestao-usuarios', {
            paginaAtiva: 'gestao',
            pendentes,
            cargos,
            tituloPagina: 'Gestão de Acesso',
            subtituloPagina: 'PENDENTES'
        });
    }

    async function listarAtivos(req, res) {
        const [ativos] = await db.execute('SELECT id, nome, email, cargo_id FROM usuarios WHERE cargo_id != 5');
        const [cargos] = await db.execute('SELECT id, nome FROM cargos');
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

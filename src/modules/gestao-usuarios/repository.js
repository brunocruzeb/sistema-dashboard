function criarGestaoUsuariosRepository({ db } = {}) {
    async function executarEmTransacao(operacao) {
        const connection = await db.getConnection();
        let finalizada = false;

        try {
            await connection.beginTransaction();

            const transacao = {
                async listarAdministradoresComBloqueio() {
                    const [administradores] = await connection.execute(
                        'SELECT id FROM usuarios WHERE cargo_id = 1 FOR UPDATE'
                    );
                    return administradores;
                },
                async buscarUsuarioComBloqueio(usuarioId) {
                    const [usuarios] = await connection.execute(
                        'SELECT email, cargo_id FROM usuarios WHERE id = ? FOR UPDATE',
                        [usuarioId]
                    );
                    return usuarios[0] || null;
                },
                async cargoExiste(cargoId) {
                    const [cargos] = await connection.execute(
                        'SELECT id FROM cargos WHERE id = ?',
                        [cargoId]
                    );
                    return cargos.length > 0;
                },
                async atualizarCargo(usuarioId, cargoId) {
                    await connection.execute(
                        'UPDATE usuarios SET cargo_id = ? WHERE id = ?',
                        [cargoId, usuarioId]
                    );
                },
                async cancelar() {
                    if (finalizada) return;
                    await connection.rollback();
                    finalizada = true;
                }
            };

            const resultado = await operacao(transacao);

            if (!finalizada) {
                await connection.commit();
                finalizada = true;
            }

            return resultado;
        } catch (err) {
            if (!finalizada) {
                await connection.rollback();
                finalizada = true;
            }
            throw err;
        } finally {
            connection.release();
        }
    }

    async function recusarUsuarioPendente(usuarioId) {
        const [resultado] = await db.execute(
            'DELETE FROM usuarios WHERE id = ? AND cargo_id = 5',
            [usuarioId]
        );
        return resultado.affectedRows;
    }

    async function listarPendentes() {
        const [pendentes] = await db.execute(
            'SELECT id, nome, email FROM usuarios WHERE cargo_id = 5'
        );
        return pendentes;
    }

    async function listarAtivos() {
        const [ativos] = await db.execute(
            'SELECT id, nome, email, cargo_id FROM usuarios WHERE cargo_id != 5'
        );
        return ativos;
    }

    async function listarCargos() {
        const [cargos] = await db.execute('SELECT id, nome FROM cargos');
        return cargos;
    }

    return {
        executarEmTransacao,
        recusarUsuarioPendente,
        listarPendentes,
        listarAtivos,
        listarCargos
    };
}

module.exports = {
    criarGestaoUsuariosRepository
};

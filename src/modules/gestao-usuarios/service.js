const ERROS_ATUALIZACAO_CARGO = Object.freeze({
    USUARIO_NAO_ENCONTRADO: 'usuarioNaoEncontrado',
    CARGO_INVALIDO: 'cargoInvalido',
    ALTERACAO_PROPRIO_ADMIN: 'alteracaoProprioAdmin',
    ULTIMO_ADMINISTRADOR: 'ultimoAdministrador'
});

function criarGestaoUsuariosService({ repositorio } = {}) {
    async function atualizarCargo({ usuarioId, novoCargoId, usuarioAdministradorId }) {
        return repositorio.executarEmTransacao(async transacao => {
            const administradores = await transacao.listarAdministradoresComBloqueio();
            const usuario = await transacao.buscarUsuarioComBloqueio(usuarioId);

            if (!usuario) {
                await transacao.cancelar();
                return { erro: ERROS_ATUALIZACAO_CARGO.USUARIO_NAO_ENCONTRADO };
            }

            if (!(await transacao.cargoExiste(novoCargoId))) {
                await transacao.cancelar();
                return { erro: ERROS_ATUALIZACAO_CARGO.CARGO_INVALIDO };
            }

            if (usuario.cargo_id === 1 && novoCargoId !== 1) {
                if (usuarioId === usuarioAdministradorId) {
                    await transacao.cancelar();
                    return { erro: ERROS_ATUALIZACAO_CARGO.ALTERACAO_PROPRIO_ADMIN };
                }

                if (administradores.length <= 1) {
                    await transacao.cancelar();
                    return { erro: ERROS_ATUALIZACAO_CARGO.ULTIMO_ADMINISTRADOR };
                }
            }

            await transacao.atualizarCargo(usuarioId, novoCargoId);
            return { usuario };
        });
    }

    return {
        atualizarCargo
    };
}

module.exports = {
    ERROS_ATUALIZACAO_CARGO,
    criarGestaoUsuariosService
};

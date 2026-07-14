const assert = require('node:assert/strict');
const test = require('node:test');

const {
    ERROS_ATUALIZACAO_CARGO,
    criarGestaoUsuariosService
} = require('../../src/modules/gestao-usuarios/service');

function criarRepositorioFake({ administradores, usuario, cargoExiste }) {
    const eventos = [];

    return {
        eventos,
        async executarEmTransacao(operacao) {
            return operacao({
                async listarAdministradoresComBloqueio() {
                    eventos.push('listarAdministradoresComBloqueio');
                    return administradores;
                },
                async buscarUsuarioComBloqueio(usuarioId) {
                    eventos.push(['buscarUsuarioComBloqueio', usuarioId]);
                    return usuario;
                },
                async cargoExiste(cargoId) {
                    eventos.push(['cargoExiste', cargoId]);
                    return cargoExiste;
                },
                async atualizarCargo(usuarioId, cargoId) {
                    eventos.push(['atualizarCargo', usuarioId, cargoId]);
                },
                async cancelar() {
                    eventos.push('cancelar');
                }
            });
        }
    };
}

test('aplica a alteração válida e devolve o estado anterior do usuário', async () => {
    const usuario = { email: 'pendente@example.test', cargo_id: 5 };
    const repositorio = criarRepositorioFake({
        administradores: [{ id: 1 }, { id: 2 }],
        usuario,
        cargoExiste: true
    });
    const servico = criarGestaoUsuariosService({ repositorio });

    assert.deepEqual(await servico.atualizarCargo({
        usuarioId: 25,
        novoCargoId: 4,
        usuarioAdministradorId: 1
    }), { usuario });
    assert.deepEqual(repositorio.eventos, [
        'listarAdministradoresComBloqueio',
        ['buscarUsuarioComBloqueio', 25],
        ['cargoExiste', 4],
        ['atualizarCargo', 25, 4]
    ]);
});

test('preserva as recusas administrativas sem atualizar o cargo', async () => {
    const cenarios = [
        {
            administradores: [{ id: 1 }],
            usuario: null,
            cargoExiste: true,
            usuarioAdministradorId: 1,
            erro: ERROS_ATUALIZACAO_CARGO.USUARIO_NAO_ENCONTRADO
        },
        {
            administradores: [{ id: 1 }],
            usuario: { email: 'usuario@example.test', cargo_id: 2 },
            cargoExiste: false,
            usuarioAdministradorId: 1,
            erro: ERROS_ATUALIZACAO_CARGO.CARGO_INVALIDO
        },
        {
            administradores: [{ id: 10 }, { id: 11 }],
            usuario: { email: 'admin@example.test', cargo_id: 1 },
            cargoExiste: true,
            usuarioAdministradorId: 10,
            erro: ERROS_ATUALIZACAO_CARGO.ALTERACAO_PROPRIO_ADMIN
        },
        {
            administradores: [{ id: 10 }],
            usuario: { email: 'admin@example.test', cargo_id: 1 },
            cargoExiste: true,
            usuarioAdministradorId: 99,
            erro: ERROS_ATUALIZACAO_CARGO.ULTIMO_ADMINISTRADOR
        }
    ];

    for (const cenario of cenarios) {
        const repositorio = criarRepositorioFake(cenario);
        const servico = criarGestaoUsuariosService({ repositorio });

        assert.deepEqual(await servico.atualizarCargo({
            usuarioId: 10,
            novoCargoId: 2,
            usuarioAdministradorId: cenario.usuarioAdministradorId
        }), { erro: cenario.erro });
        assert.equal(repositorio.eventos.includes('cancelar'), true);
        assert.equal(
            repositorio.eventos.some(evento => Array.isArray(evento) && evento[0] === 'atualizarCargo'),
            false
        );
    }
});

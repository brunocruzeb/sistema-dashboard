const assert = require('node:assert/strict');
const test = require('node:test');

const {
    calcularExpiracao,
    criarArmazenamentoSessoes
} = require('../../src/infrastructure/session-store');

function chamar(metodo, ...argumentos) {
    return new Promise((resolve, reject) => {
        metodo(...argumentos, (erro, resultado) => erro ? reject(erro) : resolve(resultado));
    });
}

test('calcula expiração pelo cookie e usa sete dias como fallback', () => {
    const agora = Date.UTC(2026, 6, 15);
    const expiraEm = new Date(agora + 60_000);

    assert.equal(calcularExpiracao({ cookie: { expires: expiraEm } }, agora).getTime(), expiraEm.getTime());
    assert.equal(
        calcularExpiracao({ cookie: {} }, agora).getTime(),
        agora + (1000 * 60 * 60 * 24 * 7)
    );
});

test('persiste, lê, renova e destrói sessões com SQL parametrizado', async () => {
    const chamadas = [];
    const sessao = { usuarioId: 7, cookie: { expires: '2026-07-22T12:00:00.000Z' } };
    const db = {
        async execute(sql, parametros) {
            chamadas.push({ sql, parametros });
            if (sql.includes('SELECT dados')) return [[{ dados: JSON.stringify(sessao) }]];
            return [[]];
        }
    };
    const store = criarArmazenamentoSessoes({ db });

    await store.verificarEstrutura();
    await chamar(store.set.bind(store), 'id-seguro', sessao);
    assert.deepEqual(await chamar(store.get.bind(store), 'id-seguro'), sessao);
    await chamar(store.touch.bind(store), 'id-seguro', sessao);
    await chamar(store.destroy.bind(store), 'id-seguro');

    assert.equal(chamadas.length, 5);
    assert.deepEqual(chamadas[1].parametros.slice(0, 2), ['id-seguro', JSON.stringify(sessao)]);
    assert.deepEqual(chamadas[2].parametros, ['id-seguro']);
    assert.deepEqual(chamadas[4].parametros, ['id-seguro']);
    for (const chamada of chamadas.slice(1)) {
        assert.doesNotMatch(chamada.sql, /id-seguro/);
    }
});

test('retorna sessão ausente e propaga erros do banco', async () => {
    const storeVazio = criarArmazenamentoSessoes({
        db: { execute: async () => [[]] }
    });
    assert.equal(await chamar(storeVazio.get.bind(storeVazio), 'inexistente'), null);

    const erro = new Error('falha simulada');
    const storeComFalha = criarArmazenamentoSessoes({
        db: { execute: async () => { throw erro; } }
    });
    await assert.rejects(chamar(storeComFalha.destroy.bind(storeComFalha), 'id'), erro);
});

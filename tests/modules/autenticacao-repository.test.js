const assert = require('node:assert/strict');
const test = require('node:test');

const {
    criarAutenticacaoRepository
} = require('../../src/modules/autenticacao/repository');

function criarDbFake(respostas) {
    const chamadas = [];

    return {
        chamadas,
        async execute(sql, parametros) {
            chamadas.push({ sql, parametros });
            return respostas.shift();
        }
    };
}

test('concentra as consultas atuais de autenticação com os mesmos parâmetros', async () => {
    const usuario = { id: 7, email: 'pessoa@example.test' };
    const resultadoCriacao = { affectedRows: 1, insertId: 8 };
    const db = criarDbFake([
        [[usuario]],
        [{ affectedRows: 1 }],
        [[{ id: 7 }]],
        [resultadoCriacao]
    ]);
    const repositorio = criarAutenticacaoRepository({ db });

    assert.equal(await repositorio.buscarUsuarioPorEmail('pessoa@example.test'), usuario);
    assert.equal(await repositorio.gravarTokenRecuperacao('pessoa@example.test', 'token'), 1);
    assert.equal(await repositorio.emailJaCadastrado('pessoa@example.test'), true);
    assert.equal(await repositorio.criarUsuarioPendente({
        nome: 'Pessoa',
        email: 'nova@example.test',
        hashSenha: 'hash'
    }), resultadoCriacao);

    assert.deepEqual(db.chamadas, [
        {
            sql: 'SELECT * FROM usuarios WHERE email = ?',
            parametros: ['pessoa@example.test']
        },
        {
            sql: 'UPDATE usuarios SET reset_token = ?, reset_expires = DATE_ADD(NOW(), INTERVAL 1 HOUR) WHERE email = ?',
            parametros: ['token', 'pessoa@example.test']
        },
        {
            sql: 'SELECT id FROM usuarios WHERE email = ?',
            parametros: ['pessoa@example.test']
        },
        {
            sql: 'INSERT INTO usuarios (nome, email, senha, cargo_id) VALUES (?, ?, ?, 5)',
            parametros: ['Pessoa', 'nova@example.test', 'hash']
        }
    ]);
});

test('normaliza usuário ausente e e-mail disponível', async () => {
    const db = criarDbFake([[[]], [[]]]);
    const repositorio = criarAutenticacaoRepository({ db });

    assert.equal(await repositorio.buscarUsuarioPorEmail('ausente@example.test'), null);
    assert.equal(await repositorio.emailJaCadastrado('livre@example.test'), false);
});

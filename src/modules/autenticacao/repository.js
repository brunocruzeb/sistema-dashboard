function criarAutenticacaoRepository({ db } = {}) {
    async function buscarUsuarioPorEmail(email) {
        const [usuarios] = await db.execute('SELECT * FROM usuarios WHERE email = ?', [email]);
        return usuarios[0] || null;
    }

    async function gravarTokenRecuperacao(email, token) {
        const [resultado] = await db.execute(
            'UPDATE usuarios SET reset_token = ?, reset_expires = DATE_ADD(NOW(), INTERVAL 1 HOUR) WHERE email = ?',
            [token, email]
        );
        return resultado.affectedRows;
    }

    async function emailJaCadastrado(email) {
        const [usuarios] = await db.execute('SELECT id FROM usuarios WHERE email = ?', [email]);
        return usuarios.length > 0;
    }

    async function criarUsuarioPendente({ nome, email, hashSenha }) {
        const [resultado] = await db.execute(
            'INSERT INTO usuarios (nome, email, senha, cargo_id) VALUES (?, ?, ?, 5)',
            [nome, email, hashSenha]
        );
        return resultado;
    }

    return {
        buscarUsuarioPorEmail,
        gravarTokenRecuperacao,
        emailJaCadastrado,
        criarUsuarioPendente
    };
}

module.exports = {
    criarAutenticacaoRepository
};

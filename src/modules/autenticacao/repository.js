function criarAutenticacaoRepository({ db } = {}) {
    async function buscarUsuarioPorEmail(email) {
        const [usuarios] = await db.execute('SELECT * FROM usuarios WHERE email = ?', [email]);
        return usuarios[0] || null;
    }

    async function gravarTokenRecuperacao(email, tokenHash) {
        const [resultado] = await db.execute(
            'UPDATE usuarios SET reset_token_hash = ?, reset_expires_at = DATE_ADD(NOW(), INTERVAL 1 HOUR) WHERE email = ?',
            [tokenHash, email]
        );
        return resultado.affectedRows;
    }

    async function buscarUsuarioPorTokenValido(tokenHash) {
        const [usuarios] = await db.execute(
            'SELECT id FROM usuarios WHERE reset_token_hash = ? AND reset_expires_at > NOW() LIMIT 1',
            [tokenHash]
        );
        return usuarios[0] || null;
    }

    async function invalidarTokenRecuperacao(tokenHash) {
        const [resultado] = await db.execute(
            'UPDATE usuarios SET reset_token_hash = NULL, reset_expires_at = NULL WHERE reset_token_hash = ?',
            [tokenHash]
        );
        return resultado.affectedRows;
    }

    async function redefinirSenhaPorToken({ tokenHash, hashSenha }) {
        const [resultado] = await db.execute(
            'UPDATE usuarios SET senha = ?, reset_token_hash = NULL, reset_expires_at = NULL WHERE reset_token_hash = ? AND reset_expires_at > NOW()',
            [hashSenha, tokenHash]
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
        buscarUsuarioPorTokenValido,
        invalidarTokenRecuperacao,
        redefinirSenhaPorToken,
        emailJaCadastrado,
        criarUsuarioPendente
    };
}

module.exports = {
    criarAutenticacaoRepository
};

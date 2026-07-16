const session = require('express-session');

const DURACAO_PADRAO_MS = 1000 * 60 * 60 * 24 * 7;

function calcularExpiracao(sessao, agora = Date.now(), duracaoPadraoMs = DURACAO_PADRAO_MS) {
    const expiraEm = sessao?.cookie?.expires ? new Date(sessao.cookie.expires) : null;
    if (expiraEm && Number.isFinite(expiraEm.getTime())) return expiraEm;
    return new Date(agora + duracaoPadraoMs);
}

function criarArmazenamentoSessoes({
    db,
    duracaoPadraoMs = DURACAO_PADRAO_MS,
    agora = Date.now
} = {}) {
    if (!db || typeof db.execute !== 'function') {
        throw new TypeError('Um banco compatível com mysql2 deve ser informado para as sessões.');
    }

    return new class ArmazenamentoSessoesMariaDB extends session.Store {
        async verificarEstrutura() {
            await db.execute('SELECT id FROM sessoes LIMIT 0');
        }

        get(id, callback) {
            db.execute(
                `SELECT dados
                   FROM sessoes
                  WHERE id = ?
                    AND expira_em > CURRENT_TIMESTAMP(3)`,
                [id]
            ).then(([linhas]) => {
                if (linhas.length === 0) return callback(null, null);
                return callback(null, JSON.parse(linhas[0].dados));
            }).catch(callback);
        }

        set(id, sessao, callback = () => {}) {
            const expiraEm = calcularExpiracao(sessao, agora(), duracaoPadraoMs);
            let dados;

            try {
                dados = JSON.stringify(sessao);
            } catch (erro) {
                callback(erro);
                return;
            }

            db.execute(
                `INSERT INTO sessoes (id, dados, expira_em)
                 VALUES (?, ?, ?)
                 ON DUPLICATE KEY UPDATE
                     dados = VALUES(dados),
                     expira_em = VALUES(expira_em)`,
                [id, dados, expiraEm]
            ).then(() => callback()).catch(callback);
        }

        destroy(id, callback = () => {}) {
            db.execute('DELETE FROM sessoes WHERE id = ?', [id])
                .then(() => callback())
                .catch(callback);
        }

        touch(id, sessao, callback = () => {}) {
            const expiraEm = calcularExpiracao(sessao, agora(), duracaoPadraoMs);
            db.execute(
                'UPDATE sessoes SET expira_em = ? WHERE id = ?',
                [expiraEm, id]
            ).then(() => callback()).catch(callback);
        }

        clear(callback = () => {}) {
            db.execute('DELETE FROM sessoes')
                .then(() => callback())
                .catch(callback);
        }

        length(callback) {
            db.execute(
                'SELECT COUNT(*) AS total FROM sessoes WHERE expira_em > CURRENT_TIMESTAMP(3)'
            ).then(([linhas]) => callback(null, Number(linhas[0].total)))
                .catch(callback);
        }

        limparExpiradas(callback = () => {}) {
            db.execute('DELETE FROM sessoes WHERE expira_em <= CURRENT_TIMESTAMP(3)')
                .then(() => callback())
                .catch(callback);
        }
    }();
}

module.exports = {
    calcularExpiracao,
    criarArmazenamentoSessoes
};

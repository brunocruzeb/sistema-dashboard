const mysql = require('mysql2');

function criarClienteBanco({ mysqlApi, env = process.env } = {}) {
    if (!env.DB_USER || !env.DB_PASSWORD || !env.DB_NAME) {
        throw new Error('DB_USER, DB_PASSWORD e DB_NAME devem ser definidos no ambiente.');
    }

    const pool = mysqlApi.createPool({
        host: env.DB_HOST || 'localhost',
        port: Number(env.DB_PORT) || 3306,
        user: env.DB_USER,
        password: env.DB_PASSWORD,
        database: env.DB_NAME,
        waitForConnections: true,
        connectionLimit: 10,
        queueLimit: 0
    });
    const db = pool.promise();

    async function verificarConexao() {
        const conexao = await db.getConnection();
        conexao.release();
    }

    async function encerrarConexoes() {
        await db.end();
    }

    return {
        db,
        verificarConexao,
        encerrarConexoes
    };
}

let clientePadrao = null;

function obterClientePadrao() {
    if (!clientePadrao) {
        clientePadrao = criarClienteBanco({
            mysqlApi: mysql,
            env: process.env
        });
    }

    return clientePadrao;
}

async function verificarConexao() {
    await obterClientePadrao().verificarConexao();
}

async function encerrarConexoes() {
    if (!clientePadrao) return;
    const clienteAtual = clientePadrao;
    clientePadrao = null;
    await clienteAtual.encerrarConexoes();
}

module.exports = {
    criarClienteBanco,
    get db() {
        return obterClientePadrao().db;
    },
    verificarConexao,
    encerrarConexoes
};

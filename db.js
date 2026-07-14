const mysql = require('mysql2');

if (!process.env.DB_USER || !process.env.DB_PASSWORD || !process.env.DB_NAME) {
    throw new Error('DB_USER, DB_PASSWORD e DB_NAME devem ser definidos no ambiente.');
}

const pool = mysql.createPool({
    host: process.env.DB_HOST || 'localhost',
    port: Number(process.env.DB_PORT) || 3306,
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME,
    waitForConnections: true,
    connectionLimit: 10,
    queueLimit: 0
});

// Transforma o pool para aceitar Promises (permite usar async/await, que deixa o código moderno)
const db = pool.promise();

// Teste rápido para avisar no console se a conexão deu certo
pool.getConnection((err, connection) => {
    if (err) {
        console.error('\n❌ Erro ao conectar no MariaDB da Host:', err.message);
    } else {
        console.log('✅ Node.js conectado com sucesso ao MariaDB da Host!');
        connection.release();
    }
});

module.exports = db;

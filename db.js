const mysql = require('mysql2');
const { criarClienteBanco } = require('./src/services/banco');

const clienteBanco = criarClienteBanco({
    mysqlApi: mysql,
    env: process.env
});
const db = clienteBanco.db;

db.verificarConexao = clienteBanco.verificarConexao;
db.encerrarConexoes = clienteBanco.encerrarConexoes;

module.exports = db;

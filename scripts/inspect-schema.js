const mysql = require('mysql2/promise');

function criarConfiguracao(env = process.env) {
    if (!env.DB_USER || !env.DB_PASSWORD || !env.DB_NAME) {
        throw new Error('DB_USER, DB_PASSWORD e DB_NAME devem ser definidos no ambiente.');
    }

    return {
        host: env.DB_HOST || 'localhost',
        port: Number(env.DB_PORT) || 3306,
        user: env.DB_USER,
        password: env.DB_PASSWORD,
        database: env.DB_NAME,
        multipleStatements: false
    };
}

async function inspecionarSchema(conexao) {
    const [[ambiente]] = await conexao.query(`
        SELECT VERSION() AS versao, DATABASE() AS banco
    `);
    const [tabelas] = await conexao.query(`
        SELECT table_name, table_type, engine, table_collation
          FROM information_schema.tables
         WHERE table_schema = DATABASE()
         ORDER BY table_name
    `);
    const [colunas] = await conexao.query(`
        SELECT table_name, ordinal_position, column_name, column_type,
               is_nullable, column_default, extra, collation_name
          FROM information_schema.columns
         WHERE table_schema = DATABASE()
         ORDER BY table_name, ordinal_position
    `);
    const [indices] = await conexao.query(`
        SELECT table_name, index_name, non_unique, seq_in_index,
               column_name, sub_part, index_type
          FROM information_schema.statistics
         WHERE table_schema = DATABASE()
         ORDER BY table_name, index_name, seq_in_index
    `);
    const [constraints] = await conexao.query(`
        SELECT tc.table_name, tc.constraint_name, tc.constraint_type,
               kcu.ordinal_position, kcu.column_name,
               kcu.referenced_table_name, kcu.referenced_column_name
          FROM information_schema.table_constraints AS tc
          LEFT JOIN information_schema.key_column_usage AS kcu
            ON kcu.constraint_schema = tc.constraint_schema
           AND kcu.table_name = tc.table_name
           AND kcu.constraint_name = tc.constraint_name
         WHERE tc.constraint_schema = DATABASE()
         ORDER BY tc.table_name, tc.constraint_name, kcu.ordinal_position
    `);
    const [referencias] = await conexao.query(`
        SELECT table_name, constraint_name, referenced_table_name,
               update_rule, delete_rule
          FROM information_schema.referential_constraints
         WHERE constraint_schema = DATABASE()
         ORDER BY table_name, constraint_name
    `);

    return {
        ambiente,
        tabelas,
        colunas,
        indices,
        constraints,
        referencias
    };
}

async function executar({ env = process.env, mysqlApi = mysql, logger = console } = {}) {
    const conexao = await mysqlApi.createConnection(criarConfiguracao(env));
    try {
        const schema = await inspecionarSchema(conexao);
        logger.log(JSON.stringify(schema, null, 2));
        return schema;
    } finally {
        await conexao.end();
    }
}

if (require.main === module) {
    executar().catch(erro => {
        console.error(`Não foi possível inspecionar o schema: ${erro.message}`);
        process.exitCode = 1;
    });
}

module.exports = {
    criarConfiguracao,
    executar,
    inspecionarSchema
};

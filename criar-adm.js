const db = require('./db');
const bcrypt = require('bcrypt');

async function estruturarEInserir() {
    try {
        const nome = process.env.ADMIN_NAME;
        const email = process.env.ADMIN_EMAIL;
        const senhaPlana = process.env.ADMIN_PASSWORD;

        if (!nome || !email || !senhaPlana) {
            throw new Error('ADMIN_NAME, ADMIN_EMAIL e ADMIN_PASSWORD devem ser definidos no ambiente.');
        }

        console.log('🔄 Criando tabelas e inserindo cargos iniciais...');

        // 1. Criação das tabelas base
        await db.query(`
            CREATE TABLE IF NOT EXISTS \`cargos\` (
              \`id\` INT AUTO_INCREMENT PRIMARY KEY,
              \`nome\` VARCHAR(50) NOT NULL UNIQUE,
              \`descricao\` VARCHAR(255) NULL
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
        `);

        // Povoa os cargos iniciais caso não existam
        await db.query(`
            INSERT IGNORE INTO \`cargos\` (\`id\`, \`nome\`, \`descricao\`) VALUES
            (1, 'adm', 'Dono da empresa - Acesso total e configurações'),
            (2, 'gerente', 'Gestor - Controle de O.S. e todos os relatórios'),
            (3, 'atendente', 'Suporte - Cadastro de clientes, abertura de chamados e relatórios básicos'),
            (4, 'tecnico', 'Operacional - Painel próprio, assume e executa chamados'),
            (5, 'sem permissão', 'Cadastro pendente de aprovação administrativa');
        `);

        await db.query(`
            CREATE TABLE IF NOT EXISTS \`usuarios\` (
              \`id\` INT AUTO_INCREMENT PRIMARY KEY,
              \`cargo_id\` INT NOT NULL,
              \`nome\` VARCHAR(100) NOT NULL,
              \`email\` VARCHAR(100) NOT NULL UNIQUE,
              \`senha\` VARCHAR(255) NOT NULL,
              \`status\` ENUM('ativo', 'inativo') DEFAULT 'ativo',
              \`criado_em\` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
              FOREIGN KEY (\`cargo_id\`) REFERENCES \`cargos\`(\`id\`) ON DELETE RESTRICT
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
        `);

        await db.query(`
            CREATE TABLE IF NOT EXISTS \`configuracoes_empresa\` (
              \`id\` INT AUTO_INCREMENT PRIMARY KEY,
              \`nome_empresa\` VARCHAR(150) NOT NULL DEFAULT 'OESTE PAULISTA RP',
              \`logo_url\` VARCHAR(255) NULL,
              \`tema_padrao\` ENUM('tema-black', 'tema-white') DEFAULT 'tema-black',
              \`atualizado_em\` TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
        `);

        await db.query(`
            INSERT IGNORE INTO \`configuracoes_empresa\` (\`id\`, \`nome_empresa\`, \`tema_padrao\`) VALUES (1, 'OESTE PAULISTA RP', 'tema-black');
        `);

        // 2. Criação da tabela de clientes
        await db.query(`
            CREATE TABLE IF NOT EXISTS \`clientes\` (
              \`id\` INT AUTO_INCREMENT PRIMARY KEY,
              \`tipo_pessoa\` ENUM('F', 'J') NOT NULL,
              \`nome\` VARCHAR(150) NULL,
              \`data_nascimento\` DATE NULL,
              \`cpf\` VARCHAR(14) NULL UNIQUE,
              \`rg\` VARCHAR(20) NULL,
              \`razao_social\` VARCHAR(150) NULL,
              \`nome_fantasia\` VARCHAR(150) NULL,
              \`cnpj\` VARCHAR(18) NULL UNIQUE,
              \`inscricao_estadual\` VARCHAR(20) NULL,
              \`email\` VARCHAR(100) NULL,
              \`whatsapp\` VARCHAR(20) NOT NULL,
              \`telefone_fixo\` VARCHAR(20) NULL,
              \`cep\` VARCHAR(9) NULL,
              \`logradouro\` VARCHAR(150) NULL,
              \`numero\` VARCHAR(20) NULL,
              \`complemento\` VARCHAR(100) NULL,
              \`bairro\` VARCHAR(80) NULL,
              \`cidade\` VARCHAR(100) NULL,
              \`uf\` CHAR(2) NULL,
              \`data_cadastro\` TIMESTAMP DEFAULT CURRENT_TIMESTAMP
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
        `);

        // 3. Criação da tabela de Ordens de Serviço
        await db.query(`
            CREATE TABLE IF NOT EXISTS \`ordens_servico\` (
              \`id\` INT AUTO_INCREMENT PRIMARY KEY,
              \`cliente_id\` INT NOT NULL,
              \`tecnico_id\` INT NULL,
              \`atendente_id\` INT NOT NULL,
              \`prioridade\` ENUM('baixa', 'media', 'alta', 'critica') DEFAULT 'media',
              \`status\` ENUM('agendado', 'aberto', 'em atendimento', 'aguardando peças', 'finalizado', 'cancelado') DEFAULT 'aberto',
              \`equipamento_nome\` VARCHAR(150) NOT NULL,
              \`numero_serie\` VARCHAR(100) NULL,
              \`patrimonio\` VARCHAR(50) NULL,
              \`observacoes_equipamento\` TEXT NULL,
              \`criado_em\` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
              \`atualizado_em\` TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
              FOREIGN KEY (\`cliente_id\`) REFERENCES \`clientes\`(\`id\`) ON DELETE CASCADE,
              FOREIGN KEY (\`tecnico_id\`)\ REFERENCES \`usuarios\`(\`id\`) ON DELETE SET NULL,
              FOREIGN KEY (\`atendente_id\`) REFERENCES \`usuarios\`(\`id\`) ON DELETE RESTRICT
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
        `);

        // 4. Tabelas auxiliares
        await db.query(`
            CREATE TABLE IF NOT EXISTS \`os_servicos\` (
              \`id\` INT AUTO_INCREMENT PRIMARY KEY,
              \`os_id\` INT NOT NULL,
              \`descricao_servico\` VARCHAR(255) NOT NULL,
              \`valor\` DECIMAL(10,2) NOT NULL DEFAULT 0.00,
              FOREIGN KEY (\`os_id\`) REFERENCES \`ordens_servico\`(\`id\`) ON DELETE CASCADE
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
        `);

        await db.query(`
            CREATE TABLE IF NOT EXISTS \`os_anexos\` (
              \`id\` INT AUTO_INCREMENT PRIMARY KEY,
              \`os_id\` INT NOT NULL,
              \`arquivo_url\` VARCHAR(255) NOT NULL,
              \`enviado_em\` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
              FOREIGN KEY (\`os_id\`) REFERENCES \`ordens_servico\`(\`id\`) ON DELETE CASCADE
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
        `);

        console.log('✅ Estrutura de tabelas mapeada com sucesso!');

        // 5. Inserção do Administrador
        const cargoId = 1;

        console.log('🔄 Criptografando a senha...');
        const senhaCriptografada = await bcrypt.hash(senhaPlana, 10);

        console.log('🔄 Cadastrando usuário Administrador...');
        const queryInsert = `
            INSERT INTO usuarios (cargo_id, nome, email, senha, status) 
            VALUES (?, ?, ?, ?, 'ativo')
        `;
        
        await db.execute(queryInsert, [cargoId, nome, email, senhaCriptografada]);

        console.log('\n======================================================');
        console.log('✅ TUDO PRONTO! Banco estruturado e ADM criado!');
        console.log('======================================================');

    } catch (error) {
        if (error.code === 'ER_DUP_ENTRY') {
            console.error('\n❌ Erro: O e-mail informado já está cadastrado.');
        } else {
            console.error('\n❌ Erro durante a execução:', error.message);
        }
    } finally {
        process.exit();
    }
}

estruturarEInserir();

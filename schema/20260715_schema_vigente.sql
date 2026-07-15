-- Fonte normalizada do schema observado somente por metadados em 15/07/2026.
-- Não contém dados, usuários, credenciais, AUTO_INCREMENT corrente ou histórico.
-- Não executar automaticamente; novas mudanças devem usar migrations incrementais.

CREATE TABLE cargos (
    id INT(11) NOT NULL AUTO_INCREMENT,
    nome VARCHAR(50) NOT NULL,
    descricao VARCHAR(255) NULL,
    PRIMARY KEY (id),
    UNIQUE KEY nome (nome)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

CREATE TABLE clientes (
    id INT(11) NOT NULL AUTO_INCREMENT,
    tipo_pessoa ENUM('F','J') NOT NULL,
    nome VARCHAR(150) NULL,
    data_nascimento DATE NULL,
    cpf VARCHAR(14) NULL,
    rg VARCHAR(20) NULL,
    razao_social VARCHAR(150) NULL,
    nome_fantasia VARCHAR(150) NULL,
    cnpj VARCHAR(18) NULL,
    inscricao_estadual VARCHAR(20) NULL,
    email VARCHAR(100) NULL,
    whatsapp VARCHAR(20) NOT NULL,
    telefone_fixo VARCHAR(20) NULL,
    cep VARCHAR(9) NULL,
    logradouro VARCHAR(150) NULL,
    numero VARCHAR(20) NULL,
    complemento VARCHAR(100) NULL,
    bairro VARCHAR(80) NULL,
    cidade VARCHAR(100) NULL,
    uf CHAR(2) NULL,
    data_cadastro TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    UNIQUE KEY cpf (cpf),
    UNIQUE KEY cnpj (cnpj)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

CREATE TABLE configuracoes (
    id INT(11) NOT NULL AUTO_INCREMENT,
    nome_empresa VARCHAR(100) NULL,
    logo_url TEXT NULL,
    descricao VARCHAR(255) NULL DEFAULT 'Sistemas',
    PRIMARY KEY (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

CREATE TABLE password_resets (
    email VARCHAR(255) NOT NULL,
    token VARCHAR(64) NOT NULL,
    expira_em DATETIME NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

CREATE TABLE schema_migrations (
    id VARCHAR(191) NOT NULL,
    checksum CHAR(64) NOT NULL,
    applied_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    PRIMARY KEY (id)
) ENGINE=InnoDB;

CREATE TABLE usuarios (
    id INT(11) NOT NULL AUTO_INCREMENT,
    cargo_id INT(11) NOT NULL,
    nome VARCHAR(100) NOT NULL,
    email VARCHAR(100) NOT NULL,
    senha VARCHAR(255) NOT NULL,
    reset_token_hash CHAR(64) NULL,
    reset_expires_at DATETIME NULL,
    status ENUM('ativo','inativo') NULL DEFAULT 'ativo',
    criado_em TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    UNIQUE KEY email (email),
    UNIQUE KEY email_2 (email),
    UNIQUE KEY uq_usuarios_reset_token_hash (reset_token_hash),
    CONSTRAINT usuarios_ibfk_1 FOREIGN KEY (cargo_id) REFERENCES cargos (id)
        ON UPDATE RESTRICT ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

CREATE TABLE ordens_servico (
    id INT(11) NOT NULL AUTO_INCREMENT,
    cliente_id INT(11) NOT NULL,
    tecnico_id INT(11) NULL,
    atendente_id INT(11) NOT NULL,
    prioridade ENUM('baixa','media','alta','critica') NULL DEFAULT 'media',
    status ENUM('agendado','aberto','em atendimento','aguardando peças','finalizado','cancelado') NULL DEFAULT 'aberto',
    equipamento_nome VARCHAR(150) NOT NULL,
    numero_serie VARCHAR(100) NULL,
    patrimonio VARCHAR(50) NULL,
    observacoes_equipamento TEXT NULL,
    criado_em TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP,
    atualizado_em TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    CONSTRAINT ordens_servico_ibfk_1 FOREIGN KEY (cliente_id) REFERENCES clientes (id)
        ON UPDATE RESTRICT ON DELETE CASCADE,
    CONSTRAINT ordens_servico_ibfk_2 FOREIGN KEY (tecnico_id) REFERENCES usuarios (id)
        ON UPDATE RESTRICT ON DELETE SET NULL,
    CONSTRAINT ordens_servico_ibfk_3 FOREIGN KEY (atendente_id) REFERENCES usuarios (id)
        ON UPDATE RESTRICT ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

CREATE TABLE os_anexos (
    id INT(11) NOT NULL AUTO_INCREMENT,
    os_id INT(11) NOT NULL,
    arquivo_url VARCHAR(255) NOT NULL,
    enviado_em TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    CONSTRAINT os_anexos_ibfk_1 FOREIGN KEY (os_id) REFERENCES ordens_servico (id)
        ON UPDATE RESTRICT ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

CREATE TABLE os_servicos (
    id INT(11) NOT NULL AUTO_INCREMENT,
    os_id INT(11) NOT NULL,
    descricao_servico VARCHAR(255) NOT NULL,
    valor DECIMAL(10,2) NOT NULL DEFAULT 0.00,
    PRIMARY KEY (id),
    CONSTRAINT os_servicos_ibfk_1 FOREIGN KEY (os_id) REFERENCES ordens_servico (id)
        ON UPDATE RESTRICT ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

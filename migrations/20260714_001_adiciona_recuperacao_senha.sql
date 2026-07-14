ALTER TABLE usuarios
    ADD COLUMN reset_token_hash CHAR(64) NULL AFTER senha,
    ADD COLUMN reset_expires_at DATETIME NULL AFTER reset_token_hash,
    ADD UNIQUE INDEX uq_usuarios_reset_token_hash (reset_token_hash);

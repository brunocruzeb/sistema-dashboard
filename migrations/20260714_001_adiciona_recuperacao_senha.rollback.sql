ALTER TABLE usuarios
    DROP INDEX uq_usuarios_reset_token_hash,
    DROP COLUMN reset_expires_at,
    DROP COLUMN reset_token_hash;

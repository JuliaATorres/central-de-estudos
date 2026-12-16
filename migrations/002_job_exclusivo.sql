-- Central de Estudos - uma operação ativa global, mesmo com múltiplos processos.
-- Executar em conexão direta, em transação, primeiro na branch de teste.
-- Recusa se houver mais de uma operação ativa. Não remove nenhum registro.
CREATE UNIQUE INDEX jobs_one_active_idx ON central_estudos.jobs ((true))
    WHERE status IN ('queued','running');
INSERT INTO central_estudos.schema_migrations (version) VALUES (2);

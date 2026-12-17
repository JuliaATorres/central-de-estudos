CREATE TABLE central_estudos.calendar_grants (
 owner_subject text PRIMARY KEY CHECK(length(owner_subject) BETWEEN 1 AND 255),
 encrypted_refresh text CHECK(length(encrypted_refresh)<=8192),
 updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE ON central_estudos.calendar_grants TO central_real_render;
INSERT INTO central_estudos.schema_migrations(version) VALUES (5);

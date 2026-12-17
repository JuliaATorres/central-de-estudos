-- Private mutable agenda and preferences, independent of academic catalog/history.
CREATE TABLE central_estudos.student_workspace (
 owner_subject text PRIMARY KEY CHECK(length(owner_subject) BETWEEN 1 AND 255),
 revision bigint NOT NULL CHECK(revision > 0),
 payload jsonb NOT NULL CHECK(jsonb_typeof(payload)='object' AND octet_length(payload::text)<=1048576),
 updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE ON central_estudos.student_workspace TO central_real_render;
INSERT INTO central_estudos.schema_migrations(version) VALUES (4);

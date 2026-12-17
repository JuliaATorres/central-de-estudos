-- Append-only, private per authenticated Google subject. Apply as database owner.
-- No changes to catalog, sources, generated artifacts, jobs or existing records.
CREATE TABLE central_estudos.study_history (
    seq bigint GENERATED ALWAYS AS IDENTITY UNIQUE,
    owner_subject text NOT NULL CHECK (length(owner_subject) BETWEEN 1 AND 255),
    session_id text NOT NULL CHECK (length(session_id) BETWEEN 1 AND 128),
    payload jsonb NOT NULL CHECK (
      jsonb_typeof(payload) = 'object'
      AND payload->'session'->>'id' = session_id
      AND jsonb_typeof(payload->'attempts') = 'array'
      AND jsonb_array_length(payload->'attempts') <= 1000
      AND octet_length(payload::text) <= 1048576
    ),
    created_at timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (owner_subject, session_id)
);
CREATE INDEX study_history_owner_seq_idx ON central_estudos.study_history(owner_subject, seq);
GRANT SELECT, INSERT ON central_estudos.study_history TO central_real_render;
GRANT USAGE ON SEQUENCE central_estudos.study_history_seq_seq TO central_real_render;
INSERT INTO central_estudos.schema_migrations(version) VALUES (3);

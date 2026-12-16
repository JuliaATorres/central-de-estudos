-- Estrutura 001 já observada no Neon da Júlia. Não reaplicar sobre um banco existente.
CREATE SCHEMA central_estudos;

CREATE TABLE central_estudos.catalog_state (
    singleton boolean PRIMARY KEY DEFAULT true CHECK (singleton),
    revision bigint NOT NULL CHECK (revision > 0),
    catalog jsonb NOT NULL CHECK (
        jsonb_typeof(catalog) = 'object'
        AND catalog ? 'schema_version'
        AND catalog->'schema_version' = '3'::jsonb
        AND catalog ? 'collections'
        AND jsonb_typeof(catalog->'collections') = 'array'
    ),
    updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE central_estudos.generated_files (
    path text PRIMARY KEY CHECK (
        length(path) <= 256
        AND path ~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}/[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}/[0-9]{8}-[0-9]{6}-[0-9a-f]{8}/(manifest[.]json|quiz[.]json|flashcards[.]json|resumo[.]md)$'
    ),
    content bytea NOT NULL CHECK (octet_length(content) BETWEEN 1 AND 16777216),
    sha256 text NOT NULL CHECK (sha256 ~ '^[0-9a-f]{64}$' AND sha256 = encode(pg_catalog.sha256(content), 'hex')),
    updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE central_estudos.jobs (
    id uuid PRIMARY KEY,
    operation text NOT NULL CHECK (length(operation) BETWEEN 1 AND 100),
    status text NOT NULL CHECK (status IN ('queued','running','completed','failed','interrupted')),
    created_at timestamptz NOT NULL,
    updated_at timestamptz NOT NULL DEFAULT now(),
    payload jsonb NOT NULL CHECK (
        jsonb_typeof(payload) = 'object'
        AND payload ? 'id' AND payload->>'id' IS NOT NULL AND payload->>'id' = id::text
        AND payload ? 'operation' AND payload->>'operation' IS NOT NULL AND payload->>'operation' = operation
        AND payload ? 'status' AND payload->>'status' IS NOT NULL AND payload->>'status' = status
        AND payload ? 'created_at' AND jsonb_typeof(payload->'created_at') = 'string'
        AND (payload->>'created_at')::timestamptz = created_at
        AND (payload->>'key_hash' IS NULL OR payload->>'key_hash' ~ '^[0-9a-f]{64}$')
        AND (payload->>'fingerprint' IS NULL OR payload->>'fingerprint' ~ '^[0-9a-f]{64}$')
    )
);
CREATE INDEX jobs_created_at_idx ON central_estudos.jobs (created_at DESC);
CREATE UNIQUE INDEX jobs_idempotency_key_idx ON central_estudos.jobs ((payload->>'key_hash'))
    WHERE payload->>'key_hash' IS NOT NULL;
CREATE INDEX jobs_unfinished_idx ON central_estudos.jobs (status, created_at)
    WHERE status IN ('queued','running','interrupted');

CREATE TABLE central_estudos.schema_migrations (
    version integer PRIMARY KEY CHECK (version > 0),
    applied_at timestamptz NOT NULL DEFAULT now()
);
INSERT INTO central_estudos.schema_migrations (version) VALUES (1);

"""Guardas compartilhadas da prévia sintética, exclusivamente leitura."""
from fila_neon import QueueStorage
from persistencia_neon import StorageError


def require_synthetic(state):
    if not state:
        raise StorageError('Catálogo sintético não inicializado.')
    _, catalog = state
    if ((catalog.get('pending_admin_operation') or {}).get('kind') != 'synthetic_test'
            or any(c.get('name') != 'Teste sintético do driver' for c in catalog['collections'])):
        raise StorageError('Prévia aceita exclusivamente catálogo sintético de homologação.')
    return state


class PreviewStorage(QueueStorage):
    def _connect(self):
        conn = super()._connect()
        conn.read_only = True
        return conn

    def verify_role(self):
        with self._connect() as conn:
            allowed = conn.execute("""SELECT NOT has_schema_privilege(current_user,'central_estudos','CREATE')
                AND NOT EXISTS (SELECT 1 FROM unnest(ARRAY['catalog_state','generated_files','jobs','schema_migrations']) AS t(name)
                    WHERE has_table_privilege(current_user,'central_estudos.'||t.name,'INSERT,UPDATE,DELETE,TRUNCATE,TRIGGER,REFERENCES'))""").fetchone()[0]
        if not allowed:
            raise StorageError('Use uma role dedicada com apenas USAGE/SELECT; não use a role proprietária.')

    def catalog(self):
        return require_synthetic(super().catalog())



"""Prévia Render: somente dados sintéticos, leitura autenticada e sem motor.

Não carrega credenciais Google e recusa conexão que possa escrever nas tabelas.
Não é a API do produto; não habilita mutações, CORS ou documentação pública.
"""
import hmac
import os
from contextlib import asynccontextmanager

from fastapi import Depends, FastAPI, HTTPException, Request
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from fastapi.responses import Response
from uuid import UUID

from backend_estudos_v02 import content_file
from backend_estudos_v01 import catalog_projection
from fila_neon import QueueStorage
from importar_neon import validate_destination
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


def create_preview(storage=None, token=None):
    @asynccontextmanager
    async def lifespan(app):
        try:
            actual_token=token if token is not None else os.environ['PREVIEW_API_TOKEN']
            if len(actual_token)<32:
                raise StorageError('Token da prévia ausente ou curto.')
            if storage is None:
                from psycopg.conninfo import conninfo_to_dict
                dsn=os.environ['DATABASE_URL']
                validate_destination(conninfo_to_dict(dsn),os.environ['PREVIEW_NEON_HOST'])
                target=PreviewStorage(dsn)
            else:
                target=storage
            target.verify_role()
            require_synthetic(target.catalog())
            app.state.storage=target
            app.state.token=actual_token
        except Exception:
            # Não registrar DSN, payload ou outras credenciais.
            raise RuntimeError('Prévia bloqueada: confira configuração, role de leitura e branch sintética.') from None
        yield

    app=FastAPI(title='Central de Estudos — prévia',version='0.2.0',lifespan=lifespan,
                docs_url=None,redoc_url=None,openapi_url=None)
    security=HTTPBearer(auto_error=False)

    def authorize(credentials: HTTPAuthorizationCredentials | None = Depends(security)):
        if (not credentials or credentials.scheme.lower()!='bearer'
                or not hmac.compare_digest(credentials.credentials.encode(),app.state.token.encode())):
            raise HTTPException(401,'Token inválido ou ausente.',headers={'WWW-Authenticate':'Bearer'})

    @app.middleware('http')
    async def prevent_cache(request:Request,call_next):
        if request.method not in ('GET','HEAD'):
            return Response(status_code=405,headers={'Allow':'GET, HEAD','Cache-Control':'no-store'})
        response=await call_next(request)
        response.headers['Cache-Control']='private, no-store'
        response.headers['X-Content-Type-Options']='nosniff'
        return response

    @app.get('/health')
    def health():
        return {'status':'ok','mode':'synthetic-preview','read_only':True}

    @app.get('/catalogo',dependencies=[Depends(authorize)])
    def catalogo():
        try:
            _,catalog=require_synthetic(app.state.storage.catalog())
            return catalog_projection(catalog)
        except Exception:
            raise HTTPException(503,'Prévia indisponível.') from None

    @app.get('/conteudo/{collection_id}/{notebook_id}/{generation_id}/{kind}',dependencies=[Depends(authorize)])
    def conteudo(collection_id:UUID,notebook_id:UUID,generation_id:str,kind:str):
        if kind not in ('quiz','flashcards','report'):
            raise HTTPException(404,'Tipo não encontrado.')
        try:
            require_synthetic(app.state.storage.catalog())
            return content_file(app.state.storage,collection_id,notebook_id,generation_id,kind)
        except HTTPException:
            raise
        except Exception:
            raise HTTPException(503,'Prévia indisponível.') from None
    return app


app=create_preview()

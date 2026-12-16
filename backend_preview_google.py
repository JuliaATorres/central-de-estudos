"""Prévia OIDC sintética e somente leitura; não é o backend de produção.

Executar via uvicorn backend_preview_google:create_google_preview --factory.
Não importa cookies do Google, não abre o motor de jobs e não aceita token
administrativo. A API original backend_preview_render permanece intacta.
"""
import os
from contextlib import asynccontextmanager
from uuid import UUID

from fastapi import Depends, FastAPI, HTTPException, Request
from fastapi.responses import Response
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from starlette.middleware.cors import CORSMiddleware

from auth_google import (ForbiddenIdentity, GoogleAuthConfig, GoogleAuthenticator,
                         IdentityUnavailable, InvalidIdentity, verify_google_token)
from backend_estudos_v01 import catalog_projection
from backend_estudos_v02 import content_file
from backend_preview_render import PreviewStorage, require_synthetic
from importar_neon import validate_destination


def create_google_preview(storage=None, config=None, verifier=verify_google_token):
    try:
        config = config if config is not None else GoogleAuthConfig.from_env()
        authenticator = GoogleAuthenticator(config, verifier)
    except Exception:
        raise RuntimeError('Prévia Google bloqueada: confira configuração OIDC e origem.') from None

    @asynccontextmanager
    async def lifespan(app):
        try:
            if storage is None:
                from psycopg.conninfo import conninfo_to_dict
                dsn = os.environ['DATABASE_URL']
                validate_destination(conninfo_to_dict(dsn), os.environ['PREVIEW_NEON_HOST'])
                target = PreviewStorage(dsn)
            else:
                target = storage
            target.verify_role()
            require_synthetic(target.catalog())
            app.state.storage = target
        except Exception:
            raise RuntimeError('Prévia bloqueada: confira role de leitura e branch sintética.') from None
        yield

    app = FastAPI(title='Central de Estudos — prévia Google', version='0.2.0',
                  lifespan=lifespan, docs_url=None, redoc_url=None, openapi_url=None)
    security = HTTPBearer(auto_error=False)

    def authorize(credentials: HTTPAuthorizationCredentials | None = Depends(security)):
        if not credentials or credentials.scheme.lower() != 'bearer':
            raise HTTPException(401, 'Identificação Google ausente ou inválida.',
                                headers={'WWW-Authenticate': 'Bearer'})
        try:
            return authenticator.authenticate(credentials.credentials)
        except InvalidIdentity:
            raise HTTPException(401, 'Identificação Google ausente ou inválida.',
                                headers={'WWW-Authenticate': 'Bearer'}) from None
        except ForbiddenIdentity:
            raise HTTPException(403, 'Conta não autorizada.') from None
        except IdentityUnavailable:
            raise HTTPException(503, 'Verificação Google temporariamente indisponível.') from None

    @app.middleware('http')
    async def protect(request: Request, call_next):
        if request.method not in ('GET', 'HEAD'):
            response = Response(status_code=405, headers={'Allow': 'GET, HEAD'})
        elif request.headers.get('origin') not in (None, config.frontend_origin):
            response = Response(status_code=403)
        else:
            response = await call_next(request)
        response.headers['Cache-Control'] = 'private, no-store'
        response.headers['X-Content-Type-Options'] = 'nosniff'
        return response

    # CORS é uma barreira do navegador, não substitui a validação do token.
    # Middleware externo atende OPTIONS de preflight; nenhum POST é permitido.
    app.add_middleware(CORSMiddleware, allow_origins=[config.frontend_origin],
                       allow_methods=['GET', 'HEAD'], allow_headers=['Authorization'],
                       allow_credentials=False, max_age=300)

    @app.get('/health')
    def health():
        return {'status': 'ok', 'mode': 'synthetic-google-preview', 'read_only': True}

    @app.get('/auth/me')
    def me(identity=Depends(authorize)):
        return {'authenticated': True, 'email': identity.email, 'subject': identity.subject}

    @app.get('/catalogo', dependencies=[Depends(authorize)])
    def catalog():
        try:
            _, data = require_synthetic(app.state.storage.catalog())
            return catalog_projection(data)
        except Exception:
            raise HTTPException(503, 'Prévia indisponível.') from None

    @app.get('/conteudo/{collection_id}/{notebook_id}/{generation_id}/{kind}',
             dependencies=[Depends(authorize)])
    def content(collection_id: UUID, notebook_id: UUID, generation_id: str, kind: str):
        if kind not in ('quiz', 'flashcards', 'report'):
            raise HTTPException(404, 'Tipo não encontrado.')
        try:
            require_synthetic(app.state.storage.catalog())
            return content_file(app.state.storage, collection_id, notebook_id, generation_id, kind)
        except HTTPException:
            raise
        except Exception:
            raise HTTPException(503, 'Prévia indisponível.') from None

    return app

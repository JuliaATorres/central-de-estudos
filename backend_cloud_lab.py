"""Deploy isolado para homologar autenticação e fila de escrita, sem Google Drive/NLM.
A aplicação só abre banco dedicado e marcador explícito. Nunca usa produção.
"""
import hashlib
import os
import secrets
import threading
import time
from functools import partial
from pathlib import Path
from fastapi import HTTPException, Request
from fastapi.responses import JSONResponse
from starlette.middleware.cors import CORSMiddleware
from auth_google import GoogleAuthConfig, GoogleAuthenticator, InvalidIdentity, ForbiddenIdentity, IdentityUnavailable, verify_google_token
from backend_estudos_v02 import Settings, BASE, create_app
from cloud_lab import LabStorage, lab_runner, check_catalog

class Sessions:
    def __init__(self, ttl=1200, clock=time.monotonic):
        self.ttl=ttl;self.clock=clock;self.lock=threading.RLock();self.rows={};self.attempts=[]
    @staticmethod
    def key(token):return hashlib.sha256(token.encode()).digest()
    def clean(self):
        self.rows={k:v for k,v in self.rows.items() if v[1]>self.clock()}
    def limit_login(self):
        with self.lock:
            now=self.clock();self.attempts=[t for t in self.attempts if now-t<60]
            if len(self.attempts)>=12:raise HTTPException(429,'Muitas tentativas. Aguarde um minuto.')
            self.attempts.append(now)
    def issue(self,identity):
        with self.lock:
            self.clean()
            if len(self.rows)>=32:raise HTTPException(429,'Limite de sessões. Saia de uma sessão anterior ou aguarde sua expiração.')
            token=secrets.token_urlsafe(32);self.rows[self.key(token)]=(identity,self.clock()+self.ttl,[]);return token
    def verify(self,token,write=False):
        with self.lock:
            self.clean();row=self.rows.get(self.key(token)) if token else None
            if not row:raise HTTPException(401,'Sessão encerrada ou expirada.')
            if write:
                now=self.clock();row[2][:]=[x for x in row[2] if now-x<60]
                if len(row[2])>=15:raise HTTPException(429,'Muitas operações. Aguarde um minuto.')
                row[2].append(now)
            return row[0]
    def revoke(self,token):
        with self.lock:self.rows.pop(self.key(token),None)

def bearer(request):
    auth=request.headers.get('authorization','').split(' ',1)
    return auth[1] if len(auth)==2 and auth[0].lower()=='bearer' and len(auth[1])<=8192 else ''

def create_cloud_lab(config=None, storage=None, verifier=verify_google_token, settings=None, sessions=None):
    config=config or GoogleAuthConfig.from_env();authenticator=GoogleAuthenticator(config,verifier);sessions=sessions or Sessions()
    if storage is None:
        from psycopg.conninfo import conninfo_to_dict
        dsn=os.environ['DATABASE_URL'];info=conninfo_to_dict(dsn)
        host=os.environ['CLOUD_LAB_NEON_HOST']
        if (info.get('host')!=host or info.get('dbname')!='central_cloud_lab' or info.get('user')!='central_cloud_lab'
            or info.get('sslmode') not in ('verify-full','verify-ca','require') or info.get('hostaddr') or info.get('service') or ',' in host):raise RuntimeError('Destino do laboratório inválido.')
        storage=LabStorage(dsn)
    settings=settings or Settings(BASE/'motor_estudos_neon.py',Path('/tmp/central-cloud-lab'),'',None)
    def start(st):
        if isinstance(st,LabStorage):st.verify_role()
        check_catalog(st.catalog()[1])
    return create_secured_app(config,authenticator,sessions,settings,storage,partial(lab_runner,storage),start,'synthetic-write-lab',{'status':'ok','mode':'synthetic-write-lab','external_calls':False})

def create_secured_app(config,authenticator,sessions,settings,storage,runner,start,mode,health_response,write_guard=None,integration_check=None,history_storage=None,workspace_storage=None,calendar_enabled=False,calendar_auth=None):
    def authorize(request:Request):return sessions.verify(bearer(request))
    app=create_app(settings,storage,runner=runner,authorization=authorize,api_docs=False,startup_check=start,health_response=health_response)
    @app.post('/auth/session')
    def login(request:Request):
        sessions.limit_login()
        try:identity=authenticator.authenticate(bearer(request))
        except InvalidIdentity:raise HTTPException(401,'Identificação Google inválida.') from None
        except ForbiddenIdentity:raise HTTPException(403,'Conta não autorizada.') from None
        except IdentityUnavailable:raise HTTPException(503,'Google temporariamente indisponível.') from None
        return {'authenticated':True,'email':identity.email,'session_token':sessions.issue(identity),'expires_in':sessions.ttl,'mode':mode}
    @app.get('/auth/me')
    def me(request:Request):
        identity=authorize(request);return {'authenticated':True,'email':identity.email,'mode':mode}
    @app.post('/auth/logout')
    def logout(request:Request):
        sessions.revoke(bearer(request));return {'status':'signed_out'}
    @app.middleware('http')
    async def gate(request,call_next):
        path=request.url.path;method=request.method
        try:
            if path!='/health' and request.headers.get('origin')!=config.frontend_origin:raise HTTPException(403,'Origem não autorizada.')
            if method not in ('GET','HEAD','POST'):raise HTTPException(405,'Método não permitido.')
            if path not in ('/health','/auth/session','/auth/logout'):
                sessions.verify(bearer(request),write=method=='POST')
                if method=='POST' and not request.headers.get('idempotency-key','').strip():raise HTTPException(422,'Idempotency-Key obrigatória.')
                if method=='POST' and not ((history_storage is not None and path=='/estudo/historico') or (workspace_storage is not None and path=='/estudo/espaco') or (calendar_enabled and path in ('/calendar/connect','/calendar/disconnect'))) and write_guard is not None and not write_guard():raise HTTPException(503,'Integrações Google precisam ser conectadas ou renovadas.')
            if method=='POST':
                raw=request.headers.get('content-length')
                if raw is None or not raw.isdigit() or int(raw)>12*1024*1024:raise HTTPException(413,'Envio acima do limite ou tamanho não informado.')
            response=await call_next(request)
        except HTTPException as exc:response=JSONResponse({'detail':exc.detail},status_code=exc.status_code)
        response.headers['Cache-Control']='private, no-store';response.headers['X-Content-Type-Options']='nosniff'
        return response
    if integration_check is not None:
        @app.get('/integracoes')
        def integrations(request:Request):
            authorize(request)
            return integration_check()
    if history_storage is not None:
        from study_history import register_history
        register_history(app,authorize,history_storage)
    if workspace_storage is not None:
        from student_workspace import register_workspace
        register_workspace(app,authorize,workspace_storage)
    if calendar_enabled:
        from calendar_auth import register_calendar
        register_calendar(app,authorize,calendar_auth)
    app.add_middleware(CORSMiddleware,allow_origins=[config.frontend_origin],allow_methods=['GET','HEAD','POST'],allow_headers=['Authorization','Content-Type','Idempotency-Key'],allow_credentials=False,max_age=120)
    return app


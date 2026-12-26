"""Real cloud runtime. Starts read-only until the authorized student checks both integrations.
No browser authentication or credentials are accepted from HTTP. Render secret files only.
"""
import json, os, shutil, threading, time, subprocess, sys, logging
from pathlib import Path
from tempfile import TemporaryDirectory
from backend_cloud_lab import Sessions, create_secured_app
from backend_estudos_v02 import BASE, Settings, invoke_engine, interrupted
from auth_google import GoogleAuthConfig, GoogleAuthenticator, verify_google_token
from fila_neon import QueueStorage
from persistencia_neon import StorageError
from testar_acessos_google import check_drive
from drive_estudos import SCOPE

MODE='real-study-cloud'
ROLE='central_real_render'

def verify_destination(info, host):
    if (info.get('host')!=host or not host.endswith('.neon.tech') or ',' in host
        or info.get('dbname')!='neondb' or info.get('user')!=ROLE or info.get('sslmode')!='verify-full'
        or info.get('service') or info.get('hostaddr')):
        raise RuntimeError('Destino real não autorizado.')

def verify_catalog(catalog):
    if (not isinstance(catalog,dict) or catalog.get('schema_version')!=3
        or catalog.get('cloud_lab') or catalog.get('synthetic_test')
        or not isinstance(catalog.get('collections'),list)
        or any(c.get('synthetic') is True for c in catalog['collections'])):
        raise StorageError('Catálogo real incompatível.')

class RealStorage(QueueStorage):
    def verify_role(self):
        with self._connect() as conn:
            ok=conn.execute("""SELECT current_user = 'central_real_render' AND current_database() = 'neondb'
                AND NOT has_schema_privilege(current_user,'central_estudos','CREATE')
                AND NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname=current_user AND (rolsuper OR rolcreatedb OR rolcreaterole OR rolreplication OR rolbypassrls OR rolinherit))
                AND NOT EXISTS (SELECT 1 FROM pg_auth_members m JOIN pg_roles r ON r.oid=m.member WHERE r.rolname=current_user)
                AND NOT EXISTS (SELECT 1 FROM unnest(ARRAY['catalog_state','generated_files','jobs','schema_migrations']) AS t(name) WHERE has_table_privilege(current_user,'central_estudos.'||t.name,'DELETE,TRUNCATE,TRIGGER,REFERENCES'))""").fetchone()[0]
        if not ok:raise StorageError('Role real não dedicada ou privilegiada.')
        verify_catalog(self.catalog()[1])

class CredentialsGate:
    """Read-only verification, cached briefly; no secrets in responses or logs.
    Secret files are copied once to private ephemeral writable directories so
    CLI refreshes are never attempted against a read-only Render mount.
    """
    def __init__(self,email,anchor,secret_dir=Path('/etc/secrets')):
        self.email=email;self.anchor=anchor;self.secrets=secret_dir
        self.lock=threading.RLock();self.ready=False;self.checked=0.0;self.runtime=None;self.running=False
        self.state={'drive':'not_configured','notebooklm':'not_configured','ready':False}
        self.temp=TemporaryDirectory(prefix='central-real-')
        self.root=Path(self.temp.name);self.client=self.root/'drive_credentials.json'
        self.token=self.root/'config'/'CentralDeEstudos'/'drive_token.json'
        self.nlm=self.root/'notebooklm'/'profiles'/'default'/'storage_state.json'
    def prepare(self,pairs):
        # Verify each service separately; one missing secret must not mask the other.
        if not all(path.is_file() or (self.secrets/name).is_file() for name,path in pairs):
            return False
        for name,path in pairs:
            if path.is_file():continue
            path.parent.mkdir(parents=True,exist_ok=True,mode=0o700)
            tmp=path.with_suffix(path.suffix+'.tmp')
            try:
                with (self.secrets/name).open('rb') as src:
                    with os.fdopen(os.open(tmp,os.O_WRONLY|os.O_CREAT|os.O_EXCL,0o600),'wb') as dst:shutil.copyfileobj(src,dst)
                os.replace(tmp,path)
            finally:
                tmp.unlink(missing_ok=True)
        return True
    def check(self,force=False):
        with self.lock:
            if self.running:return dict(self.state)
            if not force and self.checked and time.monotonic()-self.checked<90:return dict(self.state)
            self.ready=False
            result={'drive':'not_configured','notebooklm':'not_configured','ready':False}
            reasons={'drive':'secret_missing','notebooklm':'secret_missing'}
            # Dedicated single-account worker. Never use inherited auth.
            for key in ('LOCALAPPDATA','NOTEBOOKLM_AUTH_JSON','NOTEBOOKLM_REFRESH_CMD','NOTEBOOKLM_BACKEND','NOTEBOOKLM_PROFILE','NOTEBOOKLM_STORAGE'):
                os.environ.pop(key,None)
            os.environ.update(XDG_CONFIG_HOME=str(self.root/'config'),NOTEBOOKLM_HOME=str(self.root/'notebooklm'))
            try:
                if self.prepare([('drive_credentials.json',self.client),('drive_token.json',self.token)]):
                    result['drive']='needs_authorization'
                    reasons['drive']='credential_format_or_client_mismatch'
                    desktop=json.loads(self.client.read_text(encoding='utf-8-sig'))['installed']
                    saved=json.loads(self.token.read_text(encoding='utf-8-sig'))
                    if saved.get('client_id')!=desktop.get('client_id') or set(saved.get('scopes') or [])!={SCOPE}:raise ValueError()
                    reasons['drive']='refresh_or_account_check_failed'
                    check_drive(self.token,self.email)
                    result['drive']='connected';reasons['drive']='verified'
            except Exception as exc:
                # Never log exception messages, response bodies or token material.
                if type(exc).__name__=='RefreshError':reasons['drive']='refresh_rejected'
            try:
                if self.prepare([('nlm_storage_state.json',self.nlm)]):
                    result['notebooklm']='needs_authorization'
                    reasons['notebooklm']='account_metadata_mismatch'
                    state=json.loads(self.nlm.read_text(encoding='utf-8-sig'))
                    metadata=state.get('notebooklm',{}).get('account',{}).get('email','')
                    if metadata.casefold()!=self.email.casefold():raise ValueError()
                    cli=Path(sys.executable).parent/('notebooklm.exe' if os.name=='nt' else 'notebooklm')
                    reasons['notebooklm']='cli_session_check_failed'
                    r=subprocess.run([str(cli),'--storage',str(self.nlm),'collection','list','--json'],capture_output=True,encoding='utf-8',errors='replace',timeout=60)
                    if r.returncode:raise ValueError()
                    payload=json.loads(r.stdout)
                    reasons['notebooklm']='anchor_not_verified'
                    if payload.get('error') or not any(c.get('id')==self.anchor for c in payload.get('collections',[])):raise ValueError()
                    result['notebooklm']='connected';reasons['notebooklm']='verified'
            except Exception as exc:
                if isinstance(exc,subprocess.TimeoutExpired):reasons['notebooklm']='cli_timeout'
            self.ready=result['ready']=result['drive']==result['notebooklm']=='connected'
            self.state=result;self.checked=time.monotonic()
            logging.getLogger('uvicorn.error').info('Integration preflight: drive=%s reason=%s notebooklm=%s reason=%s',result['drive'],reasons['drive'],result['notebooklm'],reasons['notebooklm'])
            return dict(result)
    def can_write(self):return self.ready
    def run(self,settings,args,jid,executor):
        # Recheck if stale before touching external services. If not ready, no engine invocation.
        if not self.check()['ready']:
            return interrupted('GOOGLE_AUTH_REQUIRED','Integrações não confirmadas; nenhuma chamada de escrita iniciada.')
        with self.lock:self.running=True
        try:
            outcome=invoke_engine(settings,args,jid,executor)
            if outcome.get('status')!='completed':
                with self.lock:self.ready=False;self.checked=0.0
            return outcome
        finally:
            with self.lock:self.running=False

def create_cloud_real(config=None,storage=None,verifier=verify_google_token,settings=None,gate=None,sessions=None):
    config=config or GoogleAuthConfig.from_env()
    if storage is None:
        from psycopg.conninfo import conninfo_to_dict
        dsn=os.environ['DATABASE_URL'];verify_destination(conninfo_to_dict(dsn),os.environ['CENTRAL_REAL_NEON_HOST'])
        storage=RealStorage(dsn)
    gate=gate or CredentialsGate(config.allowed_email,os.environ['CENTRAL_NLM_ANCHOR_COLLECTION'])
    settings=settings or Settings(BASE/'motor_estudos_neon.py',gate.root/'jobs','',gate.client)
    history=None
    if os.environ.get('CENTRAL_HISTORY_ENABLED')=='1':
        from study_history import HistoryStorage
        history=HistoryStorage(storage._connect)
    workspace=None
    if os.environ.get('CENTRAL_WORKSPACE_ENABLED')=='1':
        from student_workspace import WorkspaceStorage
        workspace=WorkspaceStorage(storage._connect)
    calendar=None
    secret=os.getenv("GOOGLE_WEB_CLIENT_SECRET")
    if secret:
        from calendar_auth import CalendarAuth
        calendar=CalendarAuth(storage._connect,config,secret)
    def start(st):
        if isinstance(st,RealStorage):st.verify_role()
        state=st.catalog()
        if not state:raise StorageError('Catálogo real não inicializado.')
        verify_catalog(state[1])
        if history is not None:history.verify()
        if workspace is not None:workspace.verify()
    return create_secured_app(config,GoogleAuthenticator(config,verifier),sessions or Sessions(ttl=6*3600),settings,storage,
        gate.run,start,MODE,{'status':'ok','mode':MODE,'writes_require_google_preflight':True},gate.can_write,gate.check,history_storage=history,workspace_storage=workspace,calendar_enabled=True,calendar_auth=calendar)



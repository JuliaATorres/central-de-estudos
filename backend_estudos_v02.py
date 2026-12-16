"""FastAPI v0.2 — protótipo Neon, uso privado/local até homologar acesso remoto.

Reaproveita os contratos HTTP da v0.1. Somente a fila e armazenamento mudam.
Sem login interativo, sem reenvio automático, sem fallback ao catálogo local.
"""
import hashlib
import hmac
import json
import os
import shutil
import subprocess
import sys
import tempfile
import threading
from concurrent.futures import ThreadPoolExecutor
from contextlib import asynccontextmanager
from dataclasses import dataclass
from pathlib import Path
from typing import Annotated
from uuid import UUID, uuid4

from fastapi import APIRouter, Depends, FastAPI, File, Form, Header, HTTPException, UploadFile
from fastapi.responses import Response
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from starlette.concurrency import run_in_threadpool

from backend_estudos_v01 import (
    MAX_UPLOAD, GEN_KIND, Names, Generation, Item, Rename, Move, DeleteConfirm,
    Acknowledge, clean_name, filename_pdf, from_stdout, catalog_projection,
    select_one, is_active, active_output, id_args, item_args,
)
from fila_neon import QueueStorage, Busy, NeedsRecovery, public, now
from persistencia_neon import Conflict, checked_path

BASE = Path(__file__).resolve().parent


@dataclass(frozen=True)
class Settings:
    engine: Path
    state: Path
    token: str
    drive_credentials: Path | None = None

    @staticmethod
    def from_env():
        local = Path(os.getenv('LOCALAPPDATA') or os.getenv('XDG_STATE_HOME') or (Path.home()/'.local'/'state'))
        credentials = os.getenv('CENTRAL_DRIVE_CREDENTIALS')
        return Settings(BASE/'motor_estudos_neon.py',local/'CentralDeEstudos'/'api-neon-v02',os.getenv('CENTRAL_API_TOKEN',''),Path(credentials).expanduser().resolve() if credentials else None)


def db_error(exc):
    if isinstance(exc, (Busy, NeedsRecovery, Conflict)):
        return HTTPException(409, str(exc))
    return HTTPException(503, 'Armazenamento Neon indisponível ou operação não confirmada. Não repita escritas sem conferir o estado.')


def interrupted(code, message):
    return {'status':'interrupted','error':{'code':code,'message':message}}


def invoke_engine(settings, args, jid, executor_id):
    # Subprocesso usa pasta nova; origem de verdade nunca é o filesystem efêmero.
    env=dict(os.environ,PYTHONIOENCODING='utf-8',PYTHONUTF8='1',NO_COLOR='1',
             CENTRAL_JOB_ID=jid,CENTRAL_EXECUTOR_ID=executor_id)
    env.pop('CENTRAL_API_TOKEN',None)
    with tempfile.TemporaryDirectory(prefix='job-',dir=settings.state) as root:
        cmd=[sys.executable,str(settings.engine),*args,'--out',root]
        if settings.drive_credentials and (args[0] == 'upload' or args[0] == 'mover-notebook'
                or args[0] == 'excluir' or args[0].startswith('renomear-')):
            cmd += ['--drive-credentials', str(settings.drive_credentials)]
        try:
            process=subprocess.run(cmd,cwd=str(settings.engine.parent),env=env,shell=False,
                                   capture_output=True,encoding='utf-8',errors='replace',timeout=7200)
        except subprocess.TimeoutExpired:
            return interrupted('ENGINE_TIMEOUT','Motor interrompido por timeout. A escrita remota pode ter ocorrido; reconcilie antes de repetir.')
        if process.returncode:
            if 'DRIVE_AUTH_REQUIRED' in process.stderr:
                return interrupted('DRIVE_AUTH_REQUIRED','Autorização Drive necessária fora da API. Reconcilie antes de retomar.')
            if 'AUTH_ERROR' in process.stderr:
                return interrupted('NOTEBOOKLM_AUTH_REQUIRED','Sessão NotebookLM precisa ser renovada fora da API. Reconcilie antes de retomar.')
            # Uma falha não garante que uma chamada remota não tenha gravado.
            return interrupted('ENGINE_UNCERTAIN','Execução não foi confirmada. Confira catálogo, journal, NotebookLM e Drive antes de repetir.')
        result=from_stdout(process.stdout)
        if result == {'status':'complete'}:
            return interrupted('RESULT_UNCONFIRMED','Motor terminou sem resultado reconhecível. Consulte o catálogo antes de repetir.')
        return {'status':'completed','result':result}


class Queue:
    def __init__(self,settings,storage,runner):
        self.settings,self.storage,self.runner=settings,storage,runner
        self.executor_id=str(uuid4());self.executor=None;self.guard=threading.RLock()
        self.staging=settings.state/'staging'

    def start(self):
        self.settings.state.mkdir(parents=True,exist_ok=True,mode=0o700)
        self.staging.mkdir(parents=True,exist_ok=True,mode=0o700)
        # Verifica acesso/esquema, mas não inicializa o catálogo nem interrompe
        # jobs encontrados: outro executor pode estar ativo.
        self.storage.catalog()
        self.executor=ThreadPoolExecutor(max_workers=1,thread_name_prefix='central-neon')

    def stop(self):
        with self.guard:
            executor,self.executor=self.executor,None
        if executor:executor.shutdown(wait=True,cancel_futures=False)

    def submit(self,operation,args,*,key=None,identity=None,stage=None):
        if key is not None and (not key.strip() or len(key)>128):
            raise HTTPException(422,'Idempotency-Key inválida.')
        key_hash=hashlib.sha256(key.encode()).hexdigest() if key else None
        fingerprint=hashlib.sha256(json.dumps({'operation':operation,'identity':identity if identity is not None else args},ensure_ascii=False,sort_keys=True).encode()).hexdigest()
        with self.guard:
            if not self.executor:raise HTTPException(503,'Fila indisponível.')
            job={'id':str(uuid4()),'operation':operation,'status':'queued','created_at':now(),
                 'key_hash':key_hash,'fingerprint':fingerprint,'executor_id':self.executor_id}
            try:
                saved,new=self.storage.submit_job(job)
            except Exception as exc:
                raise db_error(exc) from None
            if not new:
                if stage:shutil.rmtree(stage,ignore_errors=True)
                return public(saved)
            try:self.executor.submit(self._work,job['id'],args,stage)
            except Exception:
                # O queued já está durável. Não promover/retomar automaticamente.
                raise HTTPException(503,'Job registrado, mas executor indisponível. Confira a operação antes de repetir.') from None
            return public(saved)

    def _work(self,jid,args,stage):
        try:
            # claim deve ser confirmado antes de iniciar qualquer subprocesso.
            self.storage.claim(jid,self.executor_id)
        except Exception:
            if stage:shutil.rmtree(stage,ignore_errors=True)
            return  # registro pode estar queued/running; nunca iniciar por suposição.
        try:
            outcome=self.runner(self.settings,args,jid,self.executor_id)
            if outcome.get('status') not in ('completed','interrupted'):
                outcome=interrupted('ENGINE_UNCERTAIN','Execução não confirmada. Reconcilie antes de repetir.')
        except Exception:
            outcome=interrupted('ENGINE_EXECUTION','Falha no executor. Reconcilie antes de repetir.')
        finally:
            if stage:shutil.rmtree(stage,ignore_errors=True)
        try:
            self.storage.finish(jid,self.executor_id,outcome)
        except Exception:
            # Commit ambíguo: running poderá permanecer bloqueante no banco.
            # Não criar outro job, não tentar concluir com dados antigos.
            return

    def all_jobs(self):
        try:return [public(j) for j in self.storage.jobs(100)]
        except Exception as exc:raise db_error(exc) from None

    def get(self,jid):
        try:job=self.storage.get_job(jid)
        except Exception as exc:raise db_error(exc) from None
        if job is None:raise HTTPException(404,'Operação não encontrada.')
        return public(job)

    def acknowledge(self,jid):
        try:job=self.storage.acknowledge(jid)
        except Exception as exc:raise db_error(exc) from None
        if job is None:raise HTTPException(404,'Operação não encontrada.')
        return public(job)


def load_catalog(storage):
    try:state=storage.catalog()
    except Exception as exc:raise db_error(exc) from None
    if state is None:raise HTTPException(503,'Catálogo Neon não inicializado. Importe o backup de forma explícita.')
    return state[1]


def content_file(storage,cid,nid,gid,kind):
    data=load_catalog(storage);c=select_one(data['collections'],str(cid));n=select_one(c.get('notebooks',[]),str(nid))
    if not is_active(c) or not is_active(n):raise HTTPException(404,'Conteúdo inativo.')
    gen=select_one(n.get('generations',[]),gid);out=gen.get('outputs',{}).get(kind)
    if not out or not active_output(n,out):raise HTTPException(404,'Conteúdo indisponível.')
    try:
        relative=checked_path(out['file'])
        if relative.rsplit('/',1)[-1]!={'quiz':'quiz.json','flashcards':'flashcards.json','report':'resumo.md'}[kind]:
            raise ValueError()
        result=storage.file(relative)
    except Exception as exc:raise db_error(exc) from None
    if result is None:raise HTTPException(503,'Catálogo referencia material ausente. Reconcilie o banco.')
    return Response(content=result,media_type='text/markdown' if kind=='report' else 'application/json',headers={'Cache-Control':'private, no-store'})


def create_app(settings:Settings|None=None,storage=None,runner=invoke_engine, *, authorization=None, api_docs=True, startup_check=None, health_response=None):
    settings=settings or Settings.from_env()
    @asynccontextmanager
    async def lifespan(app):
        if authorization is None and len(settings.token)<32:raise RuntimeError('Defina CENTRAL_API_TOKEN com pelo menos 32 caracteres.')
        if not settings.engine.is_file():raise RuntimeError('Motor Neon não encontrado.')
        try:
            queue=Queue(settings,storage if storage is not None else QueueStorage(),runner)
            if startup_check is not None:startup_check(queue.storage)
            queue.start()
        except Exception:
            raise RuntimeError('Neon indisponível ou migrações não homologadas. Não há fallback local.') from None
        app.state.queue=queue
        try:yield
        finally:queue.stop()

    app=FastAPI(title='Central de Estudos — API Neon (prévia privada)',version='0.2.0',lifespan=lifespan,
                description='Uso local/privado até homologar autenticação remota. Uma operação ativa por banco. Não envia tarefas novamente após falha.',
                docs_url='/docs' if api_docs else None, redoc_url='/redoc' if api_docs else None, openapi_url='/openapi.json' if api_docs else None)
    security=HTTPBearer(auto_error=False)
    def auth(credentials:Annotated[HTTPAuthorizationCredentials|None,Depends(security)]):
        if not credentials or credentials.scheme.lower()!='bearer' or not hmac.compare_digest(credentials.credentials.encode(),settings.token.encode()):
            raise HTTPException(401,'Token ausente ou inválido.',headers={'WWW-Authenticate':'Bearer'})
    router=APIRouter(dependencies=[Depends(authorization if authorization is not None else auth)])
    Key=Annotated[str|None,Header(alias='Idempotency-Key',max_length=128)]
    def queue():return app.state.queue
    @app.get('/health',tags=['Sistema'])
    def health():return health_response if health_response is not None else {'status':'ok','mode':'neon','api_version':'0.2.0','engine':'0.5C','remote_health':'not_checked'}
    @router.get('/catalogo',tags=['Catálogo'])
    def catalogo(incluir_inativos:bool=False):return catalog_projection(load_catalog(queue().storage),incluir_inativos)
    @router.get('/operacoes',tags=['Sistema'])
    def operacoes():
        data=load_catalog(queue().storage);return {'pendente':data.get('pending_admin_operation'),'historico':[{k:v for k,v in op.items() if k!='confirmation_token'} for op in data.get('admin_history',[])]}
    @router.get('/jobs',tags=['Operações'])
    def jobs():return queue().all_jobs()
    @router.get('/jobs/{job_id}',tags=['Operações'])
    def job(job_id:UUID):return queue().get(str(job_id))
    @router.post('/jobs/{job_id}/reconhecer-interrupcao',tags=['Operações'])
    def acknowledge(job_id:UUID,body:Acknowledge):return queue().acknowledge(str(job_id))
    @router.post('/disciplinas',status_code=202,tags=['Disciplinas'])
    def create_collection(body:Names,key:Key=None):return queue().submit('criar_disciplina',['disciplina','--disciplina',clean_name(body.name)],key=key)
    @router.post('/disciplinas/{collection_id}/notebooks',status_code=202,tags=['Notebooks'])
    def create_notebook(collection_id:UUID,body:Names,key:Key=None):
        return queue().submit('criar_notebook',['notebook',*id_args(collection_id),'--aula',clean_name(body.name)],key=key)
    @router.post('/disciplinas/{collection_id}/notebooks/{notebook_id}/fontes/consultar',status_code=202,tags=['Fontes'])
    def refresh_sources(collection_id:UUID,notebook_id:UUID,key:Key=None):
        return queue().submit('consultar_fontes',['fontes',*id_args(collection_id,notebook_id)],key=key)
    @router.post('/disciplinas/{collection_id}/notebooks/{notebook_id}/artefatos/consultar',status_code=202,tags=['Materiais'])
    def refresh_artifacts(collection_id:UUID,notebook_id:UUID,key:Key=None):
        return queue().submit('consultar_artefatos',['artefatos',*id_args(collection_id,notebook_id)],key=key)
    @router.post('/disciplinas/{collection_id}/notebooks/{notebook_id}/upload',status_code=202,tags=['Fontes'])
    async def upload(collection_id:UUID,notebook_id:UUID,arquivo:Annotated[UploadFile,File()],titulo:Annotated[str|None,Form(max_length=180)]=None,key:Key=None):
        stage=None
        try:
            name=filename_pdf(arquivo.filename or '');custom=clean_name(titulo) if titulo is not None else None
            stage=queue().staging/uuid4().hex;stage.mkdir(parents=True,exist_ok=False,mode=0o700)
            target=stage/name;size=0;hasher=hashlib.sha256();first=b''
            with target.open('xb') as dest:
                while chunk:=await arquivo.read(1024*1024):
                    size+=len(chunk)
                    if size>MAX_UPLOAD:raise HTTPException(413,'PDF acima de 100 MiB.')
                    if len(first)<1024:first=(first+chunk)[:1024]
                    hasher.update(chunk);dest.write(chunk)
            if b'%PDF-' not in first:raise HTTPException(422,'Arquivo não possui cabeçalho PDF válido.')
            args=['upload',str(target),*id_args(collection_id,notebook_id)]
            if custom is not None:args+=['--titulo',custom]
            ident={'collection_id':str(collection_id),'notebook_id':str(notebook_id),'filename':name,'sha256':hasher.hexdigest(),'titulo':custom}
            result=await run_in_threadpool(queue().submit,'upload',args,key=key,identity=ident,stage=stage)
            stage=None;return result
        finally:
            await arquivo.close()
            if stage:shutil.rmtree(stage,ignore_errors=True)
    @router.post('/disciplinas/{collection_id}/notebooks/{notebook_id}/gerar',status_code=202,tags=['Materiais'])
    def generate(collection_id:UUID,notebook_id:UUID,body:Generation,key:Key=None):
        args=['gerar',*id_args(collection_id,notebook_id),'--tipos',*dict.fromkeys(body.tipos)]
        for source in dict.fromkeys(body.fontes):args+=['--fonte',str(source)]
        return queue().submit('gerar',args,key=key)
    @router.get('/conteudo/{collection_id}/{notebook_id}/{generation_id}/{kind}',tags=['Materiais'])
    def content(collection_id:UUID,notebook_id:UUID,generation_id:str,kind:GEN_KIND):return content_file(queue().storage,collection_id,notebook_id,generation_id,kind)
    @router.post('/renomear',status_code=202,tags=['Gerenciamento'])
    def rename(body:Rename,key:Key=None):
        args=['renomear-'+body.tipo,*id_args(body.collection_id,body.notebook_id),'--novo-nome',clean_name(body.novo_nome)]
        if body.item_id:args+=['--item-id',str(body.item_id)]
        return queue().submit('renomear',args,key=key)
    @router.post('/mover',status_code=202,tags=['Gerenciamento'])
    def move(body:Move,key:Key=None):
        if body.collection_id==body.destino_collection_id:raise HTTPException(422,'Destino deve ser diferente da origem.')
        return queue().submit('mover',['mover-notebook',*id_args(body.collection_id,body.notebook_id),'--destino-collection-id',str(body.destino_collection_id)],key=key)
    @router.post('/arquivar',status_code=202,tags=['Gerenciamento'])
    def archive(body:Item,key:Key=None):return queue().submit('arquivar',['arquivar',*item_args(body)],key=key)
    @router.post('/restaurar',status_code=202,tags=['Gerenciamento'])
    def restore(body:Item,key:Key=None):return queue().submit('restaurar',['restaurar',*item_args(body)],key=key)
    @router.post('/exclusoes/previa',status_code=202,tags=['Gerenciamento'])
    def deletion_preview(body:Item,key:Key=None):return queue().submit('exclusao_previa',['excluir',*item_args(body)],key=key)
    @router.post('/exclusoes/confirmar',status_code=202,tags=['Gerenciamento'])
    def deletion_confirm(body:DeleteConfirm,key:Key=None):
        return queue().submit('exclusao_confirmada',['excluir',*item_args(body),'--confirmar',body.codigo_confirmacao],key=key)
    app.include_router(router)
    return app


app=create_app()

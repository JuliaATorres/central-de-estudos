"""Central de Estudos — FastAPI local v0.1, adaptador do motor v0.5C.

Execução exclusivamente local, uma fila sequencial; não é um servidor de produção.
Não inicia login, não repete mutações automaticamente e não publica materiais.
"""
import contextlib
import hashlib
import hmac
import json
import os
import re
import shutil
import subprocess
import sys
import threading
from concurrent.futures import ThreadPoolExecutor
from contextlib import asynccontextmanager
from dataclasses import dataclass
from datetime import datetime, timezone
from pathlib import Path
from typing import Annotated, Literal
from uuid import UUID, uuid4

from fastapi import APIRouter, Depends, FastAPI, File, Form, Header, HTTPException, UploadFile
from fastapi.responses import FileResponse
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from pydantic import BaseModel, Field, model_validator

BASE = Path(__file__).resolve().parent
MAX_UPLOAD = 100 * 1024 * 1024
MAX_QUEUE = 16
KINDS = Literal['disciplina', 'notebook', 'pdf', 'artefato']
GEN_KIND = Literal['quiz', 'flashcards', 'report']
NAME = Annotated[str, Field(min_length=1, max_length=180)]


def now(): return datetime.now(timezone.utc).isoformat()


def atomic_json(path: Path, data: dict):
    tmp = path.with_name(path.name + '.tmp-' + uuid4().hex)
    try:
        tmp.write_text(json.dumps(data, ensure_ascii=False, indent=2), encoding='utf-8')
        os.replace(tmp, path)
    finally:
        tmp.unlink(missing_ok=True)


def read_json(path: Path):
    return json.loads(path.read_text(encoding='utf-8-sig'))


@dataclass(frozen=True)
class Settings:
    engine: Path
    materials: Path
    state: Path
    token: str
    def from_env():
        local = Path(os.getenv('LOCALAPPDATA') or os.getenv('XDG_STATE_HOME') or (Path.home() / '.local' / 'state'))
        return Settings(BASE/'gerador_estudos_v05c.py', BASE/'materiais', local/'CentralDeEstudos'/'api-local', os.getenv('CENTRAL_API_TOKEN',''))


class LocalLock:
    """Impede dois servidores usando a mesma fila local; liberado pelo SO."""
    def __init__(self,path):self.path=path;self.file=None
    def acquire(self):
        self.path.parent.mkdir(parents=True,exist_ok=True)
        f=self.path.open('a+b')
        try:
            if f.seek(0,2)==0:f.write(b'0');f.flush()
            f.seek(0)
            if os.name=='nt':
                import msvcrt
                msvcrt.locking(f.fileno(),msvcrt.LK_NBLCK,1)
            else:
                import fcntl
                fcntl.flock(f.fileno(),fcntl.LOCK_EX|fcntl.LOCK_NB)
        except Exception:
            f.close();raise RuntimeError('Outra instância da API está usando esta fila. Encerre-a primeiro.')
        self.file=f
    def release(self):
        if self.file:self.file.close();self.file=None


def clean_name(value: str):
    value=value.strip()
    if not value or value.startswith('-') or len(value)>180 or any(ord(c)<32 or ord(c)==127 for c in value):
        raise HTTPException(422,'Nome inválido.')
    return value


def filename_pdf(name: str):
    name=clean_name(name)
    # Não interpretar nenhum segmento de caminho enviado pelo cliente.
    if not name.lower().endswith('.pdf') or any(c in name for c in '<>:"/\\|?*') or name[:-4].rstrip(' .')!=name[:-4] or not name[:-4] or re.fullmatch(r'(?i)(CON|PRN|AUX|NUL|COM[1-9¹²³]|LPT[1-9¹²³])(?:\..*)?',name[:-4]):
        raise HTTPException(422,'Informe um nome de arquivo PDF simples, sem caminhos ou caracteres reservados.')
    return name


def from_stdout(stdout: str):
    """O CLI imprime progresso antes do JSON; recuperar somente o último objeto completo."""
    lines=stdout.splitlines()
    for i in reversed(range(len(lines))):
        if lines[i].lstrip().startswith(('{','[')):
            try:
                parsed=json.loads('\n'.join(lines[i:]))
            except ValueError:
                continue
            if isinstance(parsed,(dict,list)):return parsed
    for line in reversed(lines):
        match=re.fullmatch(r'Coleção:\s*(.+)\s+\(([0-9a-fA-F-]{36})\)',line.strip())
        if match:return {'id':match.group(2),'name':match.group(1)}
        if line.strip().startswith('Concluído:'):
            # Não serializar caminhos absolutos do computador.
            return {'status':'complete','scientific_validation':'pending'}
    return {'status':'complete'}


def safe_error(stderr: str,stdout: str,code: int):
    joined=stderr+'\n'+stdout
    if 'AUTH_ERROR' in joined:
        return {'code':'NOTEBOOKLM_AUTH_REQUIRED','message':'A sessão NotebookLM precisa ser renovada. Pare as mutações, execute notebooklm login localmente e confira operacoes antes de retomar.'}
    # Nunca devolver stdout/URL OAuth, cookies, tokens, arquivos de credenciais ou tracebacks.
    candidates=[x.strip() for x in stderr.splitlines() if x.strip().startswith('Interrompido:')]
    msg=candidates[-1][:500] if candidates else 'O motor local não concluiu a operação. Consulte o estado do catálogo e do journal antes de repetir.'
    msg=re.sub(r'https?://\S+','[URL privada omitida]',msg)
    if re.search(r'(?i)cookie|access_token|refresh_token|client_secret|authorization\s*[:=]|storage_state\.json',msg):
        msg='O motor encontrou um problema de sessão/credenciais. Verifique a configuração local sem expor segredos.'
    return {'code':'ENGINE_ERROR','message':msg,'exit_code':code}


def invoke_engine(settings:Settings,args:list[str]):
    cmd=[sys.executable,str(settings.engine),*args,'--out',str(settings.materials)]
    env=dict(os.environ,PYTHONIOENCODING='utf-8',PYTHONUTF8='1',NO_COLOR='1')
    # O token local protege a API, e não precisa ser transmitido ao motor/subprocessos.
    env.pop('CENTRAL_API_TOKEN',None)
    try:
        process=subprocess.run(cmd,cwd=str(settings.engine.parent),env=env,shell=False,
                               capture_output=True,encoding='utf-8',errors='replace',timeout=7200)
    except subprocess.TimeoutExpired:
        return {'status':'interrupted','error':{'code':'ENGINE_TIMEOUT','message':'Limite de espera atingido. A escrita remota pode ter ocorrido; verifique o estado antes de qualquer nova tentativa.'}}
    if process.returncode:
        return {'status':'failed','error':safe_error(process.stderr,process.stdout,process.returncode)}
    return {'status':'completed','result':from_stdout(process.stdout)}


class Queue:
    def __init__(self,settings,runner):
        self.settings=settings;self.runner=runner;self.guard=threading.RLock()
        self.jobs=settings.state/'jobs';self.staging=settings.state/'staging';self.lock=LocalLock(settings.state/'server.lock');self.executor=None
    def start(self):
        self.lock.acquire()
        try:
            self.jobs.mkdir(parents=True,exist_ok=True);self.staging.mkdir(parents=True,exist_ok=True)
            for path in self.jobs.glob('*.json'):
                job=read_json(path)
                if job.get('status') in ('queued','running'):
                    job.update(status='interrupted',finished_at=now(),error={'code':'SERVER_RESTART','message':'Execução prévia interrompida. Confira o motor e o catálogo; não houve reenvio automático.'})
                    atomic_json(path,job)
            self.executor=ThreadPoolExecutor(max_workers=1,thread_name_prefix='central-estudos')
        except Exception:
            self.lock.release();raise
    def stop(self):
        try:
            if self.executor:self.executor.shutdown(wait=True,cancel_futures=False)
        finally:self.lock.release()
    def all_jobs(self):
        return sorted((read_json(x) for x in self.jobs.glob('*.json')),key=lambda x:x['created_at'],reverse=True)
    def get(self,jid: str):
        try:jid=str(UUID(jid))
        except ValueError:raise HTTPException(404,'Operação não encontrada.')
        path=self.jobs/(jid+'.json')
        if not path.is_file():raise HTTPException(404,'Operação não encontrada.')
        with self.guard:return read_json(path)
    def _write(self,job):atomic_json(self.jobs/(job['id']+'.json'),job)
    @staticmethod
    def public(job):return {k:v for k,v in job.items() if k not in ('key_hash','fingerprint')}
    def submit(self,operation,args,*,key=None,identity=None,stage=None):
        if key is not None and (not key.strip() or len(key)>128):raise HTTPException(422,'Idempotency-Key inválida.')
        key_hash=hashlib.sha256(key.encode()).hexdigest() if key else None
        fingerprint=hashlib.sha256(json.dumps({'operation':operation,'identity':identity if identity is not None else args},ensure_ascii=False,sort_keys=True).encode()).hexdigest()
        with self.guard:
            existing=self.all_jobs()
            if key_hash:
                old=next((j for j in existing if j.get('key_hash')==key_hash),None)
                if old:
                    if old.get('fingerprint')!=fingerprint:raise HTTPException(409,'Esta chave já foi usada para outra operação.')
                    if stage:shutil.rmtree(stage,ignore_errors=True)
                    return self.public(old)
            if any(j.get('status')=='interrupted' and not j.get('acknowledged_at') for j in existing):
                raise HTTPException(409,'Há operação interrompida. Verifique o motor e reconheça a interrupção antes de enviar outra escrita.')
            if sum(j.get('status') in ('queued','running') for j in existing)>=MAX_QUEUE:raise HTTPException(429,'Fila local cheia; aguarde.')
            if not self.executor:raise HTTPException(503,'Fila indisponível.')
            job={'id':str(uuid4()),'operation':operation,'status':'queued','created_at':now(),'key_hash':key_hash,'fingerprint':fingerprint}
            self._write(job)
            try:self.executor.submit(self._work,job['id'],args,stage)
            except Exception:
                job.update(status='interrupted',finished_at=now(),error={'code':'QUEUE_ERROR','message':'Não foi possível iniciar a operação.'});self._write(job);raise
            return self.public(job)
    def _work(self,jid,args,stage):
        with self.guard:
            job=self.get(jid)
            if any(j['id']!=jid and j.get('status')=='interrupted' and not j.get('acknowledged_at') for j in self.all_jobs()):
                job.update(status='interrupted',finished_at=now(),error={'code':'BLOCKED_BY_INTERRUPTION','message':'Não executada devido a uma operação anterior interrompida. Confira o journal antes de reconhecer.'})
                self._write(job)
                if stage:shutil.rmtree(stage,ignore_errors=True)
                return
            job.update(status='running',started_at=now());self._write(job)
        try:
            outcome=self.runner(self.settings,args)
            if outcome.get('status') not in ('completed','failed','interrupted'):raise RuntimeError('bad outcome')
        except Exception:
            outcome={'status':'interrupted','error':{'code':'ENGINE_EXECUTION','message':'Falha de execução local. Não houve repetição automática; confira o journal e o catálogo.'}}
        finally:
            if stage:shutil.rmtree(stage,ignore_errors=True)
        with self.guard:
            job.update(outcome,finished_at=now());self._write(job)
    def acknowledge(self,jid):
        with self.guard:
            j=self.get(jid)
            if j.get('status')!='interrupted':raise HTTPException(409,'A operação não está interrompida.')
            j['acknowledged_at']=now();self._write(j);return self.public(j)


def load_catalog(settings):
    path=settings.materials/'catalogo.json'
    if not path.exists():return {'schema_version':3,'collections':[]}
    try:
        data=read_json(path)
        if not isinstance(data.get('collections'),list):raise ValueError()
        return data
    except (OSError,ValueError,TypeError,AttributeError):
        raise HTTPException(503,'Catálogo local não pôde ser lido. Não tente reescrever manualmente enquanto o motor estiver em execução.')


def is_active(row):return not (row.get('archived') or row.get('deleted'))


def active_output(n,out):
    state=n.get('artifact_states',{}).get(out.get('artifact_id'),{})
    return is_active(out) and is_active(state)


def catalog_projection(data,include_inactive=False):
    result={'schema_version':data.get('schema_version'),'collections':[],'operation_pending':bool(data.get('pending_admin_operation'))}
    for c in data['collections']:
        if not include_inactive and not is_active(c):continue
        entry={k:c[k] for k in ('id','name','archived','deleted','drive_folder_id') if k in c};entry['notebooks']=[]
        result['collections'].append(entry)
        for n in c.get('notebooks',[]):
            if not include_inactive and not is_active(n):continue
            notebook={k:n[k] for k in ('id','title','archived','deleted','drive_folder_id') if k in n}
            notebook['sources']=[dict(s) for s in n.get('sources',[]) if include_inactive or (is_active(s) and s.get('available',True))]
            active_ids={s['id'] for s in notebook['sources']}
            notebook['documents']={sha:dict(doc) for sha,doc in n.get('documents',{}).items() if include_inactive or (doc.get('status')=='complete' and is_active(doc) and doc.get('notebooklm_source_id') in active_ids)}
            notebook['generations']=[]
            for gen in n.get('generations',[]):
                outputs={kind:dict(out) for kind,out in gen.get('outputs',{}).items() if include_inactive or active_output(n,out)}
                if not include_inactive and not outputs:continue
                notebook['generations'].append({**{k:v for k,v in gen.items() if k!='outputs'},'outputs':outputs})
            entry['notebooks'].append(notebook)
    return result


def select_one(rows,ident):
    hits=[r for r in rows if r.get('id')==ident]
    if len(hits)!=1:raise HTTPException(404,'Item não encontrado ou ambíguo.')
    return hits[0]


def content_file(settings,cid,nid,gid,kind):
    data=load_catalog(settings);c=select_one(data['collections'],str(cid));n=select_one(c.get('notebooks',[]),str(nid))
    if not is_active(c) or not is_active(n):raise HTTPException(404,'Conteúdo inativo.')
    gen=select_one(n.get('generations',[]),gid)
    out=gen.get('outputs',{}).get(kind)
    if not out or not active_output(n,out):raise HTTPException(404,'Conteúdo indisponível.')
    expected='.md' if kind=='report' else '.json'
    base=settings.materials.resolve();path=(base/Path(out['file'])).resolve()
    if not path.is_relative_to(base) or path.suffix.lower()!=expected or not path.is_file():raise HTTPException(404,'Arquivo gerado não encontrado.')
    return FileResponse(path,media_type='text/markdown' if kind=='report' else 'application/json')


class Names(BaseModel):name:NAME
class Generation(BaseModel):
    tipos:list[GEN_KIND]=Field(min_length=1,max_length=3)
    fontes:list[UUID]=Field(default_factory=list,max_length=300)
class Item(BaseModel):
    tipo:KINDS
    collection_id:UUID
    notebook_id:UUID|None=None
    item_id:UUID|None=None
    @model_validator(mode='after')
    def valid_scope(self):
        if self.tipo=='disciplina' and (self.notebook_id or self.item_id):raise ValueError('Disciplina não recebe notebook_id ou item_id.')
        if self.tipo!='disciplina' and not self.notebook_id:raise ValueError('Informe notebook_id.')
        if self.tipo=='notebook' and self.item_id:raise ValueError('Notebook não recebe item_id.')
        if self.tipo in ('pdf','artefato') and not self.item_id:raise ValueError('Informe item_id.')
        return self
class Rename(Item):novo_nome:NAME
class Move(BaseModel):collection_id:UUID;destino_collection_id:UUID;notebook_id:UUID
class DeleteConfirm(Item):codigo_confirmacao:Annotated[str,Field(pattern=r'^[a-f0-9]{20}$')]
class Acknowledge(BaseModel):conferi_operacao:Literal[True]


def id_args(cid,nid=None):
    return ['--collection-id',str(cid)]+(['--notebook-id',str(nid)] if nid is not None else [])


def item_args(item):
    return ['--tipo',item.tipo,*id_args(item.collection_id,item.notebook_id)]+(['--item-id',str(item.item_id)] if item.item_id is not None else [])


def create_app(settings:Settings|None=None,runner=invoke_engine):
    settings=settings or Settings.from_env();queue=Queue(settings,runner)
    @asynccontextmanager
    async def lifespan(app):
        if len(settings.token)<32:raise RuntimeError('Defina CENTRAL_API_TOKEN com pelo menos 32 caracteres antes de iniciar.')
        if not settings.engine.is_file():raise RuntimeError('O motor gerador_estudos_v05c.py não está na pasta esperada.')
        queue.start()
        try:yield
        finally:queue.stop()
    app=FastAPI(title='Central de Estudos — API local',version='0.1.0',lifespan=lifespan,description='API privada de desenvolvimento. Use somente em localhost. Toda escrita passa pelo motor v0.5C e sua fila sequencial. Consulte /docs.')
    security=HTTPBearer(auto_error=False)
    def auth(credentials:Annotated[HTTPAuthorizationCredentials|None,Depends(security)]):
        if not credentials or credentials.scheme.lower()!='bearer' or not hmac.compare_digest(credentials.credentials.encode('utf-8'),settings.token.encode('utf-8')):
            raise HTTPException(401,'Token local ausente ou inválido.',headers={'WWW-Authenticate':'Bearer'})
    router=APIRouter(dependencies=[Depends(auth)])
    Key=Annotated[str|None,Header(alias='Idempotency-Key',max_length=128)]
    @app.get('/health',tags=['Sistema'])
    def health():return {'status':'ok','mode':'local','api_version':'0.1.0','engine':'0.5C','remote_health':'not_checked'}
    @router.get('/catalogo',tags=['Catálogo'])
    def catalogo(incluir_inativos:bool=False):return catalog_projection(load_catalog(settings),incluir_inativos)
    @router.get('/operacoes',tags=['Sistema'])
    def operacoes():
        data=load_catalog(settings);return {'pendente':data.get('pending_admin_operation'),'historico':[{k:v for k,v in op.items() if k not in ('confirmation_token',)} for op in data.get('admin_history',[])]}
    @router.get('/jobs',tags=['Operações'])
    def jobs():
        with queue.guard:return [queue.public(j) for j in queue.all_jobs()[:100]]
    @router.get('/jobs/{job_id}',tags=['Operações'])
    def job(job_id:UUID):return queue.public(queue.get(str(job_id)))
    @router.post('/jobs/{job_id}/reconhecer-interrupcao',tags=['Operações'])
    def acknowledge(job_id:UUID,body:Acknowledge):return queue.acknowledge(str(job_id))
    @router.post('/disciplinas',status_code=202,tags=['Disciplinas'])
    def create_collection(body:Names,key:Key=None):return queue.submit('criar_disciplina',['disciplina','--disciplina',clean_name(body.name)],key=key)
    @router.post('/disciplinas/{collection_id}/notebooks',status_code=202,tags=['Notebooks'])
    def create_notebook(collection_id:UUID,body:Names,key:Key=None):
        return queue.submit('criar_notebook',['notebook',*id_args(collection_id),'--aula',clean_name(body.name)],key=key)
    @router.post('/disciplinas/{collection_id}/notebooks/{notebook_id}/fontes/consultar',status_code=202,tags=['Fontes'])
    def refresh_sources(collection_id:UUID,notebook_id:UUID,key:Key=None):
        return queue.submit('consultar_fontes',['fontes',*id_args(collection_id,notebook_id)],key=key)
    @router.post('/disciplinas/{collection_id}/notebooks/{notebook_id}/artefatos/consultar',status_code=202,tags=['Materiais'])
    def refresh_artifacts(collection_id:UUID,notebook_id:UUID,key:Key=None):
        return queue.submit('consultar_artefatos',['artefatos',*id_args(collection_id,notebook_id)],key=key)
    @router.post('/disciplinas/{collection_id}/notebooks/{notebook_id}/upload',status_code=202,tags=['Fontes'])
    async def upload(collection_id:UUID,notebook_id:UUID,arquivo:Annotated[UploadFile,File()],titulo:Annotated[str|None,Form(max_length=180)]=None,key:Key=None):
        stage=None
        try:
            name=filename_pdf(arquivo.filename or '')
            custom=clean_name(titulo) if titulo is not None else None
            stage=queue.staging/uuid4().hex;stage.mkdir(parents=True,exist_ok=False)
            target=stage/name;size=0;hasher=hashlib.sha256();first=b''
            with target.open('xb') as dest:
                while chunk:=await arquivo.read(1024*1024):
                    size+=len(chunk)
                    if size>MAX_UPLOAD:raise HTTPException(413,'PDF acima de 100 MiB nesta API local.')
                    if len(first)<1024:first=(first+chunk)[:1024]
                    hasher.update(chunk);dest.write(chunk)
            if b'%PDF-' not in first:raise HTTPException(422,'Arquivo não possui cabeçalho PDF válido.')
            args=['upload',str(target),*id_args(collection_id,notebook_id)]
            if custom is not None:args+=['--titulo',custom]
            ident={'collection_id':str(collection_id),'notebook_id':str(notebook_id),'filename':name,'sha256':hasher.hexdigest(),'titulo':custom}
            result=queue.submit('upload',args,key=key,identity=ident,stage=stage);stage=None;return result
        finally:
            await arquivo.close()
            if stage:shutil.rmtree(stage,ignore_errors=True)
    @router.post('/disciplinas/{collection_id}/notebooks/{notebook_id}/gerar',status_code=202,tags=['Materiais'])
    def generate(collection_id:UUID,notebook_id:UUID,body:Generation,key:Key=None):
        args=['gerar',*id_args(collection_id,notebook_id),'--tipos',*dict.fromkeys(body.tipos)]
        for source in dict.fromkeys(body.fontes):args+=['--fonte',str(source)]
        return queue.submit('gerar',args,key=key)
    @router.get('/conteudo/{collection_id}/{notebook_id}/{generation_id}/{kind}',tags=['Materiais'])
    def content(collection_id:UUID,notebook_id:UUID,generation_id:str,kind:GEN_KIND):return content_file(settings,collection_id,notebook_id,generation_id,kind)
    @router.post('/renomear',status_code=202,tags=['Gerenciamento'])
    def rename(body:Rename,key:Key=None):
        args=['renomear-'+body.tipo,*id_args(body.collection_id,body.notebook_id),'--novo-nome',clean_name(body.novo_nome)]
        if body.item_id:args+=['--item-id',str(body.item_id)]
        return queue.submit('renomear',args,key=key)
    @router.post('/mover',status_code=202,tags=['Gerenciamento'])
    def move(body:Move,key:Key=None):
        if body.collection_id==body.destino_collection_id:raise HTTPException(422,'Destino deve ser diferente da origem.')
        return queue.submit('mover',['mover-notebook',*id_args(body.collection_id,body.notebook_id),'--destino-collection-id',str(body.destino_collection_id)],key=key)
    @router.post('/arquivar',status_code=202,tags=['Gerenciamento'])
    def archive(body:Item,key:Key=None):return queue.submit('arquivar',['arquivar',*item_args(body)],key=key)
    @router.post('/restaurar',status_code=202,tags=['Gerenciamento'])
    def restore(body:Item,key:Key=None):return queue.submit('restaurar',['restaurar',*item_args(body)],key=key)
    @router.post('/exclusoes/previa',status_code=202,tags=['Gerenciamento'])
    def deletion_preview(body:Item,key:Key=None):return queue.submit('exclusao_previa',['excluir',*item_args(body)],key=key)
    @router.post('/exclusoes/confirmar',status_code=202,tags=['Gerenciamento'])
    def deletion_confirm(body:DeleteConfirm,key:Key=None):
        return queue.submit('exclusao_confirmada',['excluir',*item_args(body),'--confirmar',body.codigo_confirmacao],key=key)
    app.include_router(router)
    return app


app=create_app()

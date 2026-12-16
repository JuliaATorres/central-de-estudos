"""Homologação integrada v0.2: disciplina isolada, notebook, PDF e um quiz.

Executa escritas reais somente após conferência de conta/destino e confirmação.
Não modifica nem exclui os notebooks de estudo existentes. Não repete jobs
incertos. Conserva os objetos de teste para inspeção. Credenciais não são exibidas.
"""
import argparse
import getpass
import hashlib
import json
import os
import secrets
import subprocess
import sys
import tempfile
import time
import warnings
from datetime import datetime, timezone
from pathlib import Path
from uuid import UUID, uuid4

from fastapi.testclient import TestClient
from backend_estudos_v02 import Settings, create_app
from fila_neon import QueueStorage
from importar_neon import validate_destination
from persistencia_neon import StorageError
from drive_estudos import authenticate


def require(condition, message):
    if not condition:
        raise StorageError(message)


def check_accounts(collection_id, credentials, drive_account):
    cli = Path(sys.executable).parent / ('notebooklm.exe' if os.name == 'nt' else 'notebooklm')
    require(cli.is_file(), 'CLI do NotebookLM ausente na venv.')
    env = dict(os.environ, PYTHONIOENCODING='utf-8', NO_COLOR='1')
    for key in ('DATABASE_URL','CENTRAL_API_TOKEN','CENTRAL_JOB_ID','CENTRAL_EXECUTOR_ID'):
        env.pop(key, None)
    result = subprocess.run([str(cli),'collection','notebooks',collection_id,'--json'],
                            shell=False,capture_output=True,encoding='utf-8',errors='replace',
                            timeout=120,env=env)
    require(result.returncode == 0, 'NotebookLM não confirmou a coleção de estudos. Verifique a sessão local.')
    payload = json.loads(result.stdout)
    require(isinstance(payload,dict) and payload.get('collection_id') == collection_id,
            'NotebookLM não confirmou o ID da coleção esperado.')
    from google_auth_oauthlib.flow import InstalledAppFlow
    original = InstalledAppFlow.run_local_server
    try:
        def no_login(*args, **kwargs):
            raise StorageError('Drive necessita de autorização local antes da homologação.')
        InstalledAppFlow.run_local_server = no_login
        service = authenticate(credentials)
        about = service.about().get(fields='user(emailAddress)').execute()
        require(about.get('user',{}).get('emailAddress','').lower() == drive_account.lower(),
                'Conta Drive diferente da conta exclusiva de estudos.')
    finally:
        InstalledAppFlow.run_local_server = original


def await_job(client, headers, response, label):
    require(response.status_code == 202, f'{label}: API não confirmou o envio (HTTP {response.status_code}).')
    job = response.json()
    jid = str(UUID(job['id']))
    print(json.dumps({'etapa':label,'job_id':jid,'status':job.get('status')},ensure_ascii=False),flush=True)
    deadline = time.monotonic()+7250
    while time.monotonic() < deadline:
        r = client.get('/jobs/'+jid, headers=headers)
        require(r.status_code==200, f'{label}: não foi possível consultar o job; não repita.')
        job = r.json()
        if job['status']=='completed':
            print(json.dumps({'etapa':label,'job_id':jid,'status':'completed'},ensure_ascii=False),flush=True)
            return job['result']
        if job['status'] not in ('queued','running'):
            code = job.get('error',{}).get('code','UNCONFIRMED')
            # Só código do job; não divulga stdout ou credenciais.
            print(json.dumps({'etapa':label,'job_id':jid,'status':job['status'],'code':code},ensure_ascii=False),flush=True)
            raise StorageError('Job não concluído. Reconcilie antes de uma nova execução.')
        time.sleep(3)
    raise StorageError(f'{label}: tempo de espera excedido; confira o job {jid}, não reenvie.')


def recheck_catalog(client, headers, cid, nid):
    response = client.get('/catalogo',headers=headers)
    require(response.status_code==200,'Catálogo HTTP não disponível.')
    collections = [c for c in response.json()['collections'] if c['id']==cid]
    require(len(collections)==1,'Disciplina de teste não encontrada.')
    notebooks = [n for n in collections[0]['notebooks'] if n['id']==nid]
    require(len(notebooks)==1,'Notebook de teste não encontrado.')
    return notebooks[0]


def run(storage, dsn, credentials, pdf, name):
    prior = storage.catalog()
    require(prior is not None,'Banco não inicializado.')
    require(not prior[1].get('pending_admin_operation'),'Operação administrativa pendente; reconcilie primeiro.')
    with storage._connect() as conn:
        active = conn.execute("SELECT count(*) FROM central_estudos.jobs WHERE status IN ('queued','running')").fetchone()[0]
    require(active == 0,'Outro job está ativo.')
    before_env = os.environ.get('DATABASE_URL')
    os.environ['DATABASE_URL']=dsn
    try:
        with tempfile.TemporaryDirectory(prefix='central-real-smoke-') as folder:
            settings=Settings(Path(__file__).resolve().parent/'motor_estudos_neon.py',Path(folder),
                              secrets.token_urlsafe(32),credentials)
            headers={'Authorization':'Bearer '+settings.token}
            def submit(client,path,stage,**kwargs):
                head={**headers,'Idempotency-Key':str(uuid4())}
                return await_job(client,headers,client.post(path,headers=head,**kwargs),stage)
            with TestClient(create_app(settings,storage)) as client:
                created=submit(client,'/disciplinas','criar_disciplina',json={'name':name})
                cid=str(UUID(created['id']))
                print(json.dumps({'disciplina_id':cid},ensure_ascii=False),flush=True)
                require(created['name']==name,'Título da coleção divergente.')
                notebook=submit(client,f'/disciplinas/{cid}/notebooks','criar_notebook',json={'name':'Homologação do motor'})
                nid=str(UUID(notebook['id']))
                print(json.dumps({'notebook_id':nid},ensure_ascii=False),flush=True)
                with pdf.open('rb') as stream:
                    digest=hashlib.file_digest(stream,'sha256').hexdigest()
                base=f'/disciplinas/{cid}/notebooks/{nid}'
                with pdf.open('rb') as stream:
                    upload=submit(client,base+'/upload','upload',files={'arquivo':(pdf.name,stream,'application/pdf')},
                                  data={'titulo':'PDF de teste da integração'})
                require(upload.get('status')=='complete' and upload.get('sha256')==digest
                        and not upload.get('geracao_solicitada') and upload.get('drive_file_id')
                        and upload.get('notebooklm_source_id'),'Upload não confirmou os dois destinos e hash.')
                source=str(UUID(upload['notebooklm_source_id']))
                n=recheck_catalog(client,headers,cid,nid)
                require(not n.get('generations'),'Upload não deveria gerar materiais automaticamente.')
                submit(client,base+'/gerar','gerar_quiz',json={'tipos':['quiz'],'fontes':[source]})
                n=recheck_catalog(client,headers,cid,nid)
                outputs=[(g['id'],g['outputs']['quiz']) for g in n.get('generations',[]) if 'quiz' in g.get('outputs',{})]
                require(len(outputs)==1,'Esperava um quiz no notebook de teste.')
                gid,out=outputs[0]
                url=f'/conteudo/{cid}/{nid}/{gid}/quiz'
                response=client.get(url,headers=headers)
                require(response.status_code==200 and response.content==storage.file(out['file']),
                        'Quiz HTTP não corresponde ao arquivo armazenado.')
                data=response.json()
                questions=data.get('questions',[]) if isinstance(data,dict) else []
                require(bool(questions),'Quiz sem questões.')
            with TestClient(create_app(settings,storage)) as client:
                n=recheck_catalog(client,headers,cid,nid)
                response=client.get(url,headers=headers)
                require(response.status_code==200 and response.content==storage.file(out['file']),
                        'Quiz não recuperado após reiniciar API.')
            after=storage.catalog()
            return {'status':'ok','disciplina_id':cid,'notebook_id':nid,'revision':after[0],
                    'upload_drive_notebooklm':True,'hash_ok':True,'upload_sem_geracao':True,
                    'quiz_questions':len(questions),'content_http_ok':True,'restart_ok':True,
                    'scientific_validation':'pending','test_data_retained':True}
    finally:
        if before_env is None:os.environ.pop('DATABASE_URL',None)
        else:os.environ['DATABASE_URL']=before_env


def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--expected-host',required=True)
    parser.add_argument('--collection-check-id',required=True,type=UUID)
    parser.add_argument('--drive-credentials',required=True,type=Path)
    parser.add_argument('--drive-account',required=True)
    parser.add_argument('--pdf',required=True,type=Path)
    args=parser.parse_args()
    try:
        credentials=args.drive_credentials.expanduser().resolve(strict=True)
        pdf=args.pdf.expanduser().resolve(strict=True)
        require(credentials.is_file() and pdf.is_file(),'Arquivo local ausente.')
        require(pdf.suffix.lower()=='.pdf' and 0<pdf.stat().st_size<=100*1024*1024,'PDF inválido ou acima do limite.')
        with pdf.open('rb') as f:
            require(b'%PDF-' in f.read(1024),'Cabeçalho PDF inválido.')
        with warnings.catch_warnings():
            warnings.simplefilter('error',getpass.GetPassWarning)
            dsn=getpass.getpass('Cole a URL direta do Neon (entrada oculta): ').strip()
        from psycopg.conninfo import conninfo_to_dict
        validate_destination(conninfo_to_dict(dsn),args.expected_host)
        storage=QueueStorage(dsn)
        state=storage.catalog()
        require(state is not None and any(c['id']==str(args.collection_check_id) for c in state[1]['collections']),
                'Catálogo Neon não contém a coleção de estudos esperada.')
        name='Homologação Neon - '+datetime.now(timezone.utc).strftime('%Y%m%d-%H%M%S')+'-'+uuid4().hex[:5]
        print('Novo espaço isolado:',name)
        print('Serão criados uma disciplina e um notebook, um PDF será enviado ao NotebookLM e Drive e UM quiz será gerado. Nenhum item existente será excluído.')
        if input('Digite HOMOLOGAR para confirmar as escritas de teste: ').strip()!='HOMOLOGAR':
            print('Cancelado. Nenhuma escrita remota iniciada.')
            return 1
        check_accounts(str(args.collection_check_id),credentials,args.drive_account)
        result=run(storage,dsn,credentials,pdf,name)
        print(json.dumps(result,ensure_ascii=False,indent=2))
        return 0
    except StorageError as exc:
        print('Interrompido:',str(exc))
    except Exception as exc:
        print(f'Interrompido ({type(exc).__name__}). Confira o catálogo e os jobs antes de repetir; nenhum segredo exibido.')
    return 1


if __name__=='__main__':
    raise SystemExit(main())

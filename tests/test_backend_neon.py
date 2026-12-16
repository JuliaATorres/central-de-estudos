"""Testes do contrato HTTP e integração motor com armazenamento e CLI simulados."""
import contextlib
import copy
import io
import json
import tempfile
import threading
import time
import unittest
from pathlib import Path
from unittest.mock import patch
from uuid import uuid4

from fastapi.testclient import TestClient

import backend_estudos_v02 as api
import gerador_estudos_v05c as engine
from fila_neon import Busy, NeedsRecovery, now
from motor_estudos_neon import run_claimed
from persistencia_neon import Conflict, StorageError, catalog_paths

CID='00000000-0000-4000-8000-000000000001'
NID='00000000-0000-4000-8000-000000000002'
SID='00000000-0000-4000-8000-000000000003'
AID='00000000-0000-4000-8000-000000000004'
GID='20261215-220000-abcdef12'
PREFIX=f'{CID}/{NID}/{GID}/'
TOKEN='test-only-'+('x'*40)
HEAD={'Authorization':'Bearer '+TOKEN}
QUIZ={'title':'Synthetic','questions':[{'type':'multiple_choice','question':'Pergunta sintética','hint':'Teste','answerOptions':[{'text':'A','isCorrect':True,'rationale':'A'},{'text':'B','isCorrect':False,'rationale':'B'}]}]}


def sample_catalog(with_material=True):
    generations=[{'id':GID,'manifest':PREFIX+'manifest.json','outputs':{'quiz':{'file':PREFIX+'quiz.json','artifact_id':AID}}}] if with_material else []
    return {'schema_version':3,'collections':[{'id':CID,'name':'Disciplina teste','notebooks':[{'id':NID,'title':'Notebook teste','sources':[{'id':SID,'title':'Fonte','status':'ready','available':True}],'documents':{},'generations':generations}]}]}


class MemoryQueueStorage:
    """Imita contrato PostgreSQL, não testa implementação SQL nem psycopg."""
    def __init__(self):
        self.state=(1,sample_catalog())
        self.files={PREFIX+'manifest.json':b'{}',PREFIX+'quiz.json':json.dumps(QUIZ).encode()}
        self.records={};self.guard=threading.RLock();self.checkpoints=[]
        self.fail_claim=False;self.fail_finish=False;self.fail_checkpoint=False;self.fail_catalog=False
    def catalog(self):
        if self.fail_catalog:raise RuntimeError('secret DSN must not leak')
        with self.guard:return copy.deepcopy(self.state)
    def file(self,path):return self.files.get(path)
    def jobs(self,limit=100):return copy.deepcopy(list(self.records.values())[:limit])
    def get_job(self,jid):return copy.deepcopy(self.records.get(jid))
    def submit_job(self,job):
        with self.guard:
            if job.get('key_hash'):
                for found in self.records.values():
                    if found.get('key_hash')==job['key_hash']:
                        if found.get('fingerprint')!=job.get('fingerprint'):raise Conflict('key mismatch')
                        return copy.deepcopy(found),False
            if any(x['status']=='interrupted' and not x.get('acknowledged_at') for x in self.records.values()):raise NeedsRecovery('interrupted')
            if any(x['status'] in ('queued','running') for x in self.records.values()):raise Busy('busy')
            if self.state is None:raise StorageError('uninitialized')
            self.records[job['id']]=copy.deepcopy(job);return copy.deepcopy(job),True
    def claim(self,jid,executor_id):
        with self.guard:
            if self.fail_claim:raise RuntimeError('uncertain claim')
            j=self.records[jid]
            if j['status']!='queued' or j['executor_id']!=executor_id:raise Conflict('claim')
            j.update(status='running',started_at=now());return copy.deepcopy(j)
    def _require_running(self,conn,jid,executor_id):
        j=self.records.get(jid)
        if not j or j['status']!='running' or j['executor_id']!=executor_id:raise Conflict('fence')
        return copy.deepcopy(j)
    def check_claim(self,jid,executor_id):
        with self.guard:return self._require_running(None,jid,executor_id)
    def checkpoint(self,revision,catalog,files,*,fence=None):
        with self.guard:
            if fence:fence(None)
            if self.fail_checkpoint or revision!=self.state[0]:raise Conflict('checkpoint')
            if not catalog_paths(catalog)<=self.files.keys()|files.keys():raise StorageError('missing file')
            self.files.update(files);self.state=(revision+1,copy.deepcopy(catalog))
            self.checkpoints.append((copy.deepcopy(catalog),copy.deepcopy(files)))
            return revision+1
    def finish(self,jid,executor_id,outcome):
        with self.guard:
            self._require_running(None,jid,executor_id)
            if self.fail_finish:raise RuntimeError('uncertain commit')
            j=self.records[jid];j.update(outcome,finished_at=now());return copy.deepcopy(j)
    def acknowledge(self,jid):
        with self.guard:
            j=self.records.get(jid)
            if j is None:return None
            if j['status']!='interrupted':raise Conflict('not interrupted')
            j['acknowledged_at']=now();return copy.deepcopy(j)


def wait_status(client,jid,expected):
    for _ in range(200):
        r=client.get('/jobs/'+jid,headers=HEAD);r.raise_for_status()
        if r.json()['status']==expected:return r.json()
        time.sleep(.01)
    raise AssertionError('job did not become '+expected)


class ApiTests(unittest.TestCase):
    def setUp(self):
        self.tmp=tempfile.TemporaryDirectory();self.addCleanup(self.tmp.cleanup)
        self.root=Path(self.tmp.name);self.storage=MemoryQueueStorage();self.calls=[]
        self.settings=api.Settings(Path(api.BASE/'motor_estudos_neon.py'),self.root,TOKEN)
    def runner(self,settings,args,jid,executor_id):
        self.calls.append(args);return {'status':'completed','result':{'ok':True}}
    def client(self,runner=None):
        return TestClient(api.create_app(self.settings,self.storage,runner=runner or self.runner))
    def test_auth_catalog_and_content(self):
        with self.client() as c:
            self.assertEqual(c.get('/health').status_code,200)
            self.assertEqual(c.get('/catalogo').status_code,401)
            self.assertEqual(c.get('/catalogo',headers={'Authorization':'Bearer invalid'}).status_code,401)
            self.assertEqual(c.get('/catalogo',headers=HEAD).json()['collections'][0]['id'],CID)
            p=f'/conteudo/{CID}/{NID}/{GID}/quiz';r=c.get(p,headers=HEAD)
            self.assertEqual(r.json(),QUIZ);self.assertEqual(r.headers['cache-control'],'private, no-store')
            self.storage.state[1]['collections'][0]['archived']=True
            self.assertEqual(c.get(p,headers=HEAD).status_code,404)
    def test_content_missing_is_failure(self):
        with self.client() as c:
            self.storage.files.pop(PREFIX+'quiz.json')
            self.assertEqual(c.get(f'/conteudo/{CID}/{NID}/{GID}/quiz',headers=HEAD).status_code,503)
    def test_no_implicit_empty_catalog(self):
        self.storage.state=None
        with self.client() as c:
            self.assertEqual(c.get('/catalogo',headers=HEAD).status_code,503)
            self.assertEqual(c.post('/disciplinas',headers=HEAD,json={'name':'X'}).status_code,503)
    def test_idempotency_and_job_privacy(self):
        with self.client() as c:
            h={**HEAD,'Idempotency-Key':'test-key'}
            r=c.post('/disciplinas',headers=h,json={'name':'X'});self.assertEqual(r.status_code,202)
            jid=r.json()['id'];done=wait_status(c,jid,'completed')
            self.assertNotIn('key_hash',done);self.assertNotIn('executor_id',done)
            self.assertEqual(c.post('/disciplinas',headers=h,json={'name':'X'}).json()['id'],jid)
            self.assertEqual(c.post('/disciplinas',headers=h,json={'name':'Y'}).status_code,409)
            self.assertEqual(len(self.calls),1)
    def test_two_api_instances_cannot_execute_two_jobs(self):
        entered=threading.Event();release=threading.Event()
        def runner(*args):
            entered.set();release.wait(5);return {'status':'completed'}
        with self.client(runner) as a, self.client() as b:
            try:
                job=a.post('/disciplinas',headers=HEAD,json={'name':'A'}).json()
                self.assertTrue(entered.wait(2));wait_status(a,job['id'],'running')
                self.assertEqual(b.post('/disciplinas',headers=HEAD,json={'name':'B'}).status_code,409)
                self.assertEqual(b.get('/jobs/'+job['id'],headers=HEAD).json()['status'],'running')
            finally:release.set()
            wait_status(b,job['id'],'completed')
    def test_uncertain_claim_never_calls_runner(self):
        self.storage.fail_claim=True
        with self.client() as c:
            r=c.post('/disciplinas',headers=HEAD,json={'name':'X'});self.assertEqual(r.status_code,202)
        self.assertEqual(self.calls,[]);self.assertEqual(self.storage.records[r.json()['id']]['status'],'queued')
        with self.client() as restarted:
            self.assertEqual(restarted.post('/disciplinas',headers=HEAD,json={'name':'Y'}).status_code,409)
    def test_uncertain_finish_blocks_restart(self):
        self.storage.fail_finish=True
        with self.client() as c:
            r=c.post('/disciplinas',headers=HEAD,json={'name':'X'});self.assertEqual(r.status_code,202)
        self.assertEqual(self.storage.records[r.json()['id']]['status'],'running')
        with self.client() as c:
            self.assertEqual(c.get('/jobs/'+r.json()['id'],headers=HEAD).json()['status'],'running')
            self.assertEqual(c.post('/disciplinas',headers=HEAD,json={'name':'Y'}).status_code,409)
            self.assertEqual(c.post('/jobs/'+r.json()['id']+'/reconhecer-interrupcao',headers=HEAD,json={'conferi_operacao':True}).status_code,409)
    def test_interruption_needs_acknowledgement(self):
        with self.client(lambda *_:{'status':'interrupted','error':{'code':'NOTEBOOKLM_AUTH_REQUIRED'}}) as c:
            r=c.post('/disciplinas',headers=HEAD,json={'name':'X'});jid=r.json()['id']
            wait_status(c,jid,'interrupted')
            self.assertEqual(c.post('/disciplinas',headers=HEAD,json={'name':'Y'}).status_code,409)
            self.assertEqual(c.post('/jobs/'+jid+'/reconhecer-interrupcao',headers=HEAD,json={'conferi_operacao':True}).status_code,200)
            self.assertEqual(c.post('/disciplinas',headers=HEAD,json={'name':'Y'}).status_code,202)
    def test_database_error_is_sanitized(self):
        with self.client() as c:
            self.storage.fail_catalog=True;r=c.get('/catalogo',headers=HEAD)
            self.assertEqual(r.status_code,503);self.assertNotIn('secret DSN',r.text)
    def test_upload_dedup_and_staging_removed(self):
        def runner(settings,args,jid,executor_id):
            self.assertEqual(args[0],'upload');self.assertTrue(Path(args[1]).is_file());self.calls.append(args)
            return {'status':'completed'}
        with self.client(runner) as c:
            url=f'/disciplinas/{CID}/notebooks/{NID}/upload';h={**HEAD,'Idempotency-Key':'pdf-key'}
            bad=c.post(url,headers=HEAD,files={'arquivo':('bad.pdf',b'invalid','application/pdf')});self.assertEqual(bad.status_code,422)
            for _ in range(2):
                r=c.post(url,headers=h,files={'arquivo':('test.pdf',b'%PDF-1.4\nsynthetic','application/pdf')});self.assertEqual(r.status_code,202)
                wait_status(c,r.json()['id'],'completed')
            self.assertEqual(len(self.calls),1)
        self.assertEqual(list((self.root/'staging').iterdir()),[])


class MotorTests(unittest.TestCase):
    def setUp(self):
        self.storage=MemoryQueueStorage();self.storage.state=(1,sample_catalog(False));self.storage.files={}
        self.jid=str(uuid4());self.owner=str(uuid4());self.storage.records[self.jid]={'id':self.jid,'status':'running','executor_id':self.owner}
        self.calls=[]
    def fake_run(self,*args,**kwargs):
        self.calls.append(args[:2])
        if args[:2]==('collection','list'):return {'collections':[{'id':CID,'name':'Disciplina teste'}]}
        if args[:2]==('collection','notebooks'):return {'notebooks':[{'id':NID,'title':'Notebook teste'}]}
        if args[:2]==('source','list'):return {'sources':[{'id':SID,'title':'Fonte','status':'ready'}]}
        if args[:2]==('generate','quiz'):
            previous=self.storage.checkpoints[-1][1]
            manifest=next(v for k,v in previous.items() if k.endswith('manifest.json'))
            if json.loads(manifest)['tasks']['quiz']['status']!='submitting':raise AssertionError('submit sem checkpoint')
            return {'task_id':AID,'notebook_id':NID,'status':'pending'}
        if args[:2]==('artifact','wait'):return {'status':'completed'}
        if args[:2]==('download','quiz'):
            Path(args[2]).write_text(json.dumps(QUIZ),encoding='utf-8');return ''
        raise AssertionError(args)
    def test_real_engine_generation_uses_remote_checkpoints(self):
        with tempfile.TemporaryDirectory() as tmp, patch.object(engine,'run',self.fake_run), patch('sys.argv',['motor','gerar','--collection-id',CID,'--notebook-id',NID,'--tipos','quiz','--out',tmp]), contextlib.redirect_stdout(io.StringIO()):
            self.assertEqual(run_claimed(self.storage,self.jid,self.owner,engine),0)
            self.assertFalse((Path(tmp)/'catalogo.json').exists())
        final=self.storage.state[1]['collections'][0]['notebooks'][0]['generations'][0]
        self.assertEqual(final['status'],'completed')
        self.assertEqual(json.loads(self.storage.files[final['outputs']['quiz']['file']]),QUIZ)
        self.assertIn(('generate','quiz'),self.calls)
    def test_failed_first_checkpoint_prevents_generation(self):
        self.storage.fail_checkpoint=True
        with tempfile.TemporaryDirectory() as tmp, patch.object(engine,'run',self.fake_run), patch('sys.argv',['motor','gerar','--collection-id',CID,'--notebook-id',NID,'--tipos','quiz','--out',tmp]), contextlib.redirect_stdout(io.StringIO()),contextlib.redirect_stderr(io.StringIO()):
            self.assertEqual(run_claimed(self.storage,self.jid,self.owner,engine),1)
        self.assertNotIn(('generate','quiz'),self.calls)
    def test_wrong_owner_never_loads_engine(self):
        with patch.object(engine,'main') as main:
            with self.assertRaises(StorageError):run_claimed(self.storage,self.jid,str(uuid4()),engine)
        main.assert_not_called()


if __name__=='__main__':unittest.main()

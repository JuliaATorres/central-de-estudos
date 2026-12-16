import tempfile,time,unittest
from pathlib import Path
from fastapi.testclient import TestClient
from auth_google import GoogleAuthConfig
from backend_estudos_v02 import Settings,BASE
from backend_cloud_lab import create_cloud_lab,Sessions
from cloud_lab import LAB_MARKER
from test_backend_neon import MemoryQueueStorage

ORIGIN='https://example.github.io'
CONFIG=GoogleAuthConfig('123-test.apps.googleusercontent.com','study@gmail.com',ORIGIN,'student')

def claims(token,_):
    return {'iss':'accounts.google.com','aud':CONFIG.client_id,'exp':int(time.time())+120,'sub':'student' if token=='a.b.c' else 'other','email':CONFIG.allowed_email,'email_verified':True}

class LabTests(unittest.TestCase):
    def setUp(self):
        self.tmp=tempfile.TemporaryDirectory();self.addCleanup(self.tmp.cleanup);self.store=MemoryQueueStorage();self.store.state=(1,{'schema_version':3,'cloud_lab':LAB_MARKER,'collections':[]});self.store.files={};self.settings=Settings(BASE/'motor_estudos_neon.py',Path(self.tmp.name),'')
    def client(self,sessions=None):return TestClient(create_cloud_lab(CONFIG,self.store,claims,self.settings,sessions))
    def login(self,c):
        r=c.post('/auth/session',headers={'origin':ORIGIN,'authorization':'Bearer a.b.c'});self.assertEqual(r.status_code,200,r.text);return {'origin':ORIGIN,'authorization':'Bearer '+r.json()['session_token']}
    def job(self,c,h,path,body=None,files=None,key=None):
        kw={'files':files} if files is not None else {'json':body} if body is not None else {}
        r=c.post(path,headers={**h,'Idempotency-Key':key or path},**kw);self.assertEqual(r.status_code,202,r.text);jid=r.json()['id']
        for _ in range(100):
            r=c.get('/jobs/'+jid,headers=h);v=r.json()
            if v['status'] not in ('queued','running'):self.assertEqual(v['status'],'completed',v);return jid,v['result']
            time.sleep(.01)
        self.fail('job did not complete')
    def test_session_and_origin(self):
        with self.client() as c:
            self.assertEqual(c.post('/auth/session',headers={'origin':ORIGIN,'authorization':'Bearer x.y.z'}).status_code,403)
            h=self.login(c)
            self.assertEqual(c.get('/catalogo',headers={'authorization':h['authorization']}).status_code,403)
            self.assertEqual(c.get('/catalogo',headers={'origin':ORIGIN,'authorization':'Bearer a.b.c'}).status_code,401)
            self.assertEqual(c.post('/disciplinas',headers=h,json={'name':'Teste'}).status_code,422)
            self.assertEqual(c.post('/auth/logout',headers=h).status_code,200)
            self.assertEqual(c.get('/catalogo',headers=h).status_code,401)
    def test_session_expiry(self):
        now=[0];sessions=Sessions(ttl=5,clock=lambda:now[0])
        with self.client(sessions) as c:
            h=self.login(c);now[0]=6;self.assertEqual(c.get('/catalogo',headers=h).status_code,401)
    def test_lab_flow(self):
        with self.client() as c:
            h=self.login(c);jid,r=self.job(c,h,'/disciplinas',{'name':'Laboratório'});cid=r['id']
            self.assertEqual(self.job(c,h,'/disciplinas',{'name':'Laboratório'})[0],jid)
            _,r=self.job(c,h,f'/disciplinas/{cid}/notebooks',{'name':'Aula'});nid=r['id'];base=f'/disciplinas/{cid}/notebooks/{nid}'
            _,r=self.job(c,h,base+'/upload',files={'arquivo':('teste.pdf',b'%PDF-1.4\nsynthetic','application/pdf')});self.assertFalse(r['external_upload']);self.assertFalse(r['geracao_solicitada'])
            self.assertEqual(self.store.state[1]['collections'][0]['notebooks'][0]['generations'],[])
            _,r=self.job(c,h,base+'/gerar',{'tipos':['quiz','flashcards','report'],'fontes':[r['notebooklm_source_id']]});gid=r['generation_id'];self.assertFalse(r['external_generation'])
            self.assertEqual(len(self.store.files),4)
            self.assertEqual(c.get(f'/conteudo/{cid}/{nid}/{gid}/quiz',headers=h).status_code,200)
            _,preview=self.job(c,h,'/exclusoes/previa',{'tipo':'notebook','collection_id':cid,'notebook_id':nid});self.assertEqual(preview['status'],'preview_only')
            self.job(c,h,'/exclusoes/confirmar',{'tipo':'notebook','collection_id':cid,'notebook_id':nid,'codigo_confirmacao':preview['codigo_confirmacao']})
            self.assertEqual(c.get(f'/conteudo/{cid}/{nid}/{gid}/quiz',headers=h).status_code,404)
            self.assertEqual(len(self.store.files),4)
    def test_rename_move_archive_restore(self):
        with self.client() as c:
            h=self.login(c);_,a=self.job(c,h,'/disciplinas',{'name':'Origem'},key='a');_,b=self.job(c,h,'/disciplinas',{'name':'Destino'},key='b');cid=a['id'];dest=b['id']
            _,n=self.job(c,h,f'/disciplinas/{cid}/notebooks',{'name':'Aula'});nid=n['id']
            obj={'tipo':'notebook','collection_id':cid,'notebook_id':nid}
            self.job(c,h,'/renomear',{**obj,'novo_nome':'Revisão'})
            self.job(c,h,'/mover',{'collection_id':cid,'notebook_id':nid,'destino_collection_id':dest})
            obj['collection_id']=dest
            self.job(c,h,'/arquivar',obj)
            data=c.get('/catalogo',headers=h).json();self.assertFalse(next(x for x in data['collections'] if x['id']==dest)['notebooks'])
            self.job(c,h,'/restaurar',obj)
            data=c.get('/catalogo',headers=h).json();self.assertEqual(next(x for x in data['collections'] if x['id']==dest)['notebooks'][0]['title'],'Revisão')
    def test_wrong_catalog_refuses_start(self):
        self.store.state[1].pop('cloud_lab')
        with self.assertRaises(RuntimeError):
            with self.client():pass

if __name__=='__main__':unittest.main()

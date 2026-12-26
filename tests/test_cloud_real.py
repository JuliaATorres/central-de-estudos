import tempfile,time,unittest,json,os
from unittest.mock import patch
from pathlib import Path
from fastapi.testclient import TestClient
from auth_google import GoogleAuthConfig
from backend_estudos_v02 import Settings,BASE
from backend_cloud_real import create_cloud_real,verify_destination,verify_catalog,CredentialsGate
from test_backend_neon import MemoryQueueStorage

ORIGIN='https://example.github.io'
CONFIG=GoogleAuthConfig('123-test.apps.googleusercontent.com','study@gmail.com',ORIGIN,'student')
def claims(token,_):
    return {'iss':'accounts.google.com','aud':CONFIG.client_id,'exp':int(time.time())+120,'sub':'student','email':CONFIG.allowed_email,'email_verified':True}
class Gate:
    ready=False
    def can_write(self):return self.ready
    def check(self):return {'ready':self.ready,'drive':'not_configured','notebooklm':'not_configured'}
    def run(self,*args):raise AssertionError('Must not execute when not connected')
class RealTests(unittest.TestCase):
    def test_destination_and_synthetic_guard(self):
        x={'host':'ep-test.neon.tech','dbname':'neondb','user':'central_real_render','sslmode':'verify-full'}
        verify_destination(x,x['host'])
        for k,v in [('host','untrusted.example'),('dbname','central_cloud_lab'),('user','owner'),('sslmode','require')]:
            with self.assertRaises(RuntimeError):verify_destination({**x,k:v},x['host'])
        verify_catalog({'schema_version':3,'collections':[]})
        for extra in [{'cloud_lab':'lab'},{'synthetic_test':True},{'collections':[{'synthetic':True}]}]:
            with self.assertRaises(Exception):verify_catalog({'schema_version':3,'collections':[],**extra})
    def test_credentials_missing_no_call(self):
        with tempfile.TemporaryDirectory() as root:
            g=CredentialsGate('study@gmail.com','anchor',Path(root))
            self.addCleanup(g.temp.cleanup)
            self.assertEqual(g.check(),{'drive':'not_configured','notebooklm':'not_configured','ready':False})
            self.assertFalse(g.can_write())
    def test_missing_notebooklm_does_not_mask_drive(self):
        with tempfile.TemporaryDirectory() as root, patch.dict(os.environ,{},clear=False):
            root=Path(root)
            g=CredentialsGate('study@gmail.com','anchor',root)
            self.addCleanup(g.temp.cleanup)
            (root/'drive_credentials.json').write_text(json.dumps({'installed':{'client_id':'fake'}}))
            from drive_estudos import SCOPE
            (root/'drive_token.json').write_text(json.dumps({'client_id':'fake','scopes':[SCOPE]}))
            with patch('backend_cloud_real.check_drive') as check:
                self.assertEqual(g.check(),{'drive':'connected','notebooklm':'not_configured','ready':False})
                check.assert_called_once()
            self.assertFalse(g.can_write())
    def test_missing_drive_does_not_mask_notebooklm(self):
        with tempfile.TemporaryDirectory() as root, patch.dict(os.environ,{},clear=False):
            root=Path(root)
            g=CredentialsGate('study@gmail.com','anchor',root)
            self.addCleanup(g.temp.cleanup)
            (root/'nlm_storage_state.json').write_text(json.dumps({'notebooklm':{'account':{'email':'study@gmail.com'}}}))
            with patch('backend_cloud_real.subprocess.run') as run:
                run.return_value.returncode=0
                run.return_value.stdout=json.dumps({'collections':[{'id':'anchor'}]})
                self.assertEqual(g.check(),{'drive':'not_configured','notebooklm':'connected','ready':False})
                run.assert_called_once()
            self.assertFalse(g.can_write())
    def test_real_read_with_write_guard(self):
        with tempfile.TemporaryDirectory() as root:
            storage=MemoryQueueStorage();storage.state=(1,{'schema_version':3,'collections':[]})
            gate=Gate()
            settings=Settings(BASE/'motor_estudos_neon.py',Path(root),'')
            with TestClient(create_cloud_real(CONFIG,storage,claims,settings,gate)) as c:
                self.assertEqual(c.get('/health').json()['mode'],'real-study-cloud')
                self.assertEqual(c.get('/catalogo',headers={'origin':ORIGIN}).status_code,401)
                r=c.post('/auth/session',headers={'origin':ORIGIN,'authorization':'Bearer a.b.c'})
                self.assertEqual(r.status_code,200);self.assertEqual(r.json()['mode'],'real-study-cloud')
                h={'origin':ORIGIN,'authorization':'Bearer '+r.json()['session_token']}
                self.assertEqual(c.get('/catalogo',headers=h).status_code,200)
                self.assertFalse(c.get('/integracoes',headers=h).json()['ready'])
                self.assertEqual(c.post('/disciplinas',headers={**h,'Idempotency-Key':'test'},json={'name':'Test'}).status_code,503)
                self.assertEqual(len(storage.jobs()),0)


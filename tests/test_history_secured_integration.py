"""Regression of real secured app with a simulated history adapter; no external calls."""
import os
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch
from fastapi.testclient import TestClient
from backend_cloud_real import create_cloud_real
from backend_estudos_v02 import BASE, Settings
from test_backend_neon import MemoryQueueStorage
from test_cloud_real import CONFIG, ORIGIN, claims, Gate
from test_study_history import FakeStorage

class IntegrationHistory(FakeStorage):
    def verify(self):
        pass

class SecuredHistoryTests(unittest.TestCase):
    def test_history_feature_respects_auth_origin_and_write_guard(self):
        with tempfile.TemporaryDirectory() as root:
            storage=MemoryQueueStorage()
            storage.state=(1,{'schema_version':3,'collections':[]})
            # Adapter below never connects to a real database.
            storage._connect=lambda: self.fail('Unexpected external connection')
            history=IntegrationHistory()
            gate=Gate()
            settings=Settings(BASE/'motor_estudos_neon.py',Path(root),'')
            with patch.dict(os.environ,{'CENTRAL_HISTORY_ENABLED':'1'}), patch('study_history.HistoryStorage',return_value=history):
                app=create_cloud_real(CONFIG,storage,claims,settings,gate)
            with TestClient(app) as client:
                login=client.post('/auth/session',headers={'origin':ORIGIN,'authorization':'Bearer a.b.c'})
                self.assertEqual(login.status_code,200)
                h={'origin':ORIGIN,'authorization':'Bearer '+login.json()['session_token']}
                body={'session':{'id':'synthetic-history','subjectId':'synthetic-discipline','dateISO':'2026-12-17','minutes':1,'modality':'Livre'},'attempts':[]}
                self.assertEqual(client.get('/estudo/historico',headers={'origin':ORIGIN}).status_code,401)
                self.assertEqual(client.get('/estudo/historico',headers={**h,'origin':'https://not-approved.example'}).status_code,403)
                self.assertEqual(client.get('/catalogo',headers=h).status_code,200)
                self.assertEqual(client.post('/estudo/historico',headers=h,json=body).status_code,422)
                key={**h,'Idempotency-Key':'synthetic-history'}
                for _ in range(2):
                    self.assertEqual(client.post('/estudo/historico',headers=key,json=body).status_code,200)
                self.assertEqual(len(history.rows),1)
                self.assertEqual(client.get('/estudo/historico',headers=h).json()['records'][0]['session']['id'],'synthetic-history')
                self.assertEqual(client.post('/disciplinas',headers={**h,'Idempotency-Key':'no-change'},json={'name':'Blocked'}).status_code,503)
                self.assertEqual(len(storage.jobs()),0)
                self.assertEqual(client.post('/auth/logout',headers=h,json={}).status_code,200)
                self.assertEqual(client.get('/estudo/historico',headers=h).status_code,401)

if __name__=='__main__':
    unittest.main()

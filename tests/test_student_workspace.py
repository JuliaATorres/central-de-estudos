import os, tempfile, unittest
from pathlib import Path
from unittest.mock import patch
from fastapi.testclient import TestClient
from backend_cloud_real import create_cloud_real
from backend_estudos_v02 import BASE, Settings
from test_backend_neon import MemoryQueueStorage
from test_cloud_real import CONFIG, ORIGIN, claims, Gate
from student_workspace import WorkspaceConflict

class MemoryWorkspace:
    def __init__(self):self.rows={}
    def verify(self):pass
    def get(self,subject):return self.rows.get(subject,{'revision':0,'workspace':None})
    def put(self,subject,body):
        r=self.get(subject);payload=body.workspace.model_dump(mode='json',exclude_none=True)
        if r['revision']==body.revision+1 and r['workspace']==payload:return {'revision':r['revision']}
        if r['revision']!=body.revision:raise WorkspaceConflict()
        self.rows[subject]={'revision':body.revision+1,'workspace':payload}
        return {'revision':body.revision+1}

def body():
    return {'revision':0,'workspace':{'tasks':[{'id':'test-task','subjectId':'','subjectCode':'Pessoal','title':'Synthetic test','dateISO':'2026-12-17','time':'10:00','durationMinutes':30,'materialLabel':'Agenda','status':'pending','type':'Leitura'}],'preferences':{'language':'pt-BR','timezone':'America/Sao_Paulo','notificationsEnabled':True,'upcomingExamsAlerts':True,'defaultReminderMinutes':30,'studyTextSize':'md','defaultAgendaView':'month'},'profile':{'name':'Synthetic','course':'Medicine','semester':'','institution':'','avatar':'','studyPeriod':'Manhã'}}}

class SecuredWorkspaceTests(unittest.TestCase):
    def test_auth_conflict_retry_relogin_validation_and_guard(self):
        with tempfile.TemporaryDirectory() as root:
            storage=MemoryQueueStorage();storage.state=(1,{'schema_version':3,'collections':[]})
            storage._connect=lambda:self.fail('Unexpected database connection')
            ws=MemoryWorkspace()
            with patch.dict(os.environ,{'CENTRAL_WORKSPACE_ENABLED':'1','CENTRAL_HISTORY_ENABLED':'0'}),patch('student_workspace.WorkspaceStorage',return_value=ws):
                app=create_cloud_real(CONFIG,storage,claims,Settings(BASE/'motor_estudos_neon.py',Path(root),''),Gate())
            with TestClient(app) as c:
                def login():
                    r=c.post('/auth/session',headers={'origin':ORIGIN,'authorization':'Bearer a.b.c'})
                    self.assertEqual(r.status_code,200)
                    return {'origin':ORIGIN,'authorization':'Bearer '+r.json()['session_token']}
                h=login();path='/estudo/espaco'
                self.assertEqual(c.get(path,headers={'origin':ORIGIN}).status_code,401)
                self.assertEqual(c.get(path,headers={**h,'origin':'https://bad.example'}).status_code,403)
                self.assertEqual(c.get(path,headers=h).json(),{'revision':0,'workspace':None})
                b=body();self.assertEqual(c.post(path,headers=h,json=b).status_code,422)
                key={**h,'Idempotency-Key':'workspace-0'}
                for _ in range(2):self.assertEqual(c.post(path,headers=key,json=b).json(),{'revision':1})
                b['workspace']['tasks'][0]['title']='Other device'
                self.assertEqual(c.post(path,headers=key,json=b).status_code,409)
                b['revision']=1
                self.assertEqual(c.post(path,headers={**h,'Idempotency-Key':'workspace-1'},json=b).json(),{'revision':2})
                self.assertEqual(c.get(path,headers=login()).json()['workspace']['tasks'][0]['title'],'Other device')
                b['workspace']['profile']['email']='spoof'
                self.assertEqual(c.post(path,headers={**h,'Idempotency-Key':'workspace-1'},json=b).status_code,422)
                self.assertEqual(c.post('/disciplinas',headers={**h,'Idempotency-Key':'blocked'},json={'name':'Blocked'}).status_code,503)
                self.assertEqual(len(storage.jobs()),0)

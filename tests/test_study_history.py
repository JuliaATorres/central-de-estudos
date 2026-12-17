import unittest
from types import SimpleNamespace
from fastapi import FastAPI, HTTPException
from fastapi.testclient import TestClient
from study_history import register_history, HistoryConflict

class FakeStorage:
    def __init__(self):self.rows={}
    def put(self,owner,record):
        k=(owner,record.session.id);v=record.model_dump(mode='json',exclude_none=True)
        if k in self.rows and self.rows[k]!=v:raise HistoryConflict()
        self.rows[k]=v
        return {'saved':True,'id':record.session.id}
    def list(self,owner,after,limit):
        rows=[v for (k,_),v in self.rows.items() if k==owner]
        return {'records':rows[after:after+limit],'next':after+limit if len(rows)>after+limit else None}

class StudyHistoryTests(unittest.TestCase):
    def setUp(self):
        self.storage=FakeStorage();app=FastAPI()
        def authorize(req):
            user=req.headers.get('authorization')
            if user not in ('Bearer a','Bearer b'):raise HTTPException(401)
            return SimpleNamespace(subject=user[-1])
        register_history(app,authorize,self.storage)
        self.client=TestClient(app);self.headers={'Authorization':'Bearer a','Idempotency-Key':'ses-1'}
        self.body={'session':{'id':'ses-1','subjectId':'c1','dateISO':'2026-12-17','minutes':10,'modality':'Questões'},'attempts':[]}
    def test_idempotency_isolation(self):
        for _ in range(2):self.assertEqual(self.client.post('/estudo/historico',json=self.body,headers=self.headers).status_code,200)
        self.assertEqual(len(self.storage.rows),1)
        self.assertEqual(len(self.client.get('/estudo/historico',headers=self.headers).json()['records']),1)
        self.assertEqual(self.client.get('/estudo/historico',headers={'Authorization':'Bearer b'}).json()['records'],[])
        self.body['session']['minutes']=20
        self.assertEqual(self.client.post('/estudo/historico',json=self.body,headers=self.headers).status_code,409)
    def test_reject_unauthenticated(self):
        self.assertEqual(self.client.get('/estudo/historico').status_code,401)
        self.assertEqual(self.client.post('/estudo/historico',json=self.body,headers={'Idempotency-Key':'ses-1'}).status_code,401)
    def test_reject_demo_and_wrong_key(self):
        self.assertEqual(self.client.post('/estudo/historico',json=self.body,headers={**self.headers,'Idempotency-Key':'other'}).status_code,422)
        self.body['session']['isDemo']=True
        self.assertEqual(self.client.post('/estudo/historico',json=self.body,headers=self.headers).status_code,422)
    def test_reject_foreign_session_attempt(self):
        self.body['attempts']=[{'id':'a1','sessionId':'other','questionId':'q1','subjectId':'c1','dateISO':'2026-12-17','answeredAtISO':'2026-12-17T10:00:00Z','isCorrect':True,'isFirstAttempt':True,'attemptNumber':1}]
        self.assertEqual(self.client.post('/estudo/historico',json=self.body,headers=self.headers).status_code,422)
if __name__=='__main__':unittest.main()

import unittest
from types import SimpleNamespace
from calendar_auth import CalendarAuth,SCOPE
from fastapi import HTTPException

class Response:
    def __init__(self,data,status=200): self.data=data;self.status_code=status
    def json(self):return self.data
class HTTP:
    def __init__(self):self.subject='jul'; self.expired=False
    def post(self,*args,**kw):
        if self.expired:return Response({'error':'invalid_grant'},400)
        return Response({'access_token':'short','refresh_token':'private-refresh','scope':SCOPE,'expires_in':3600})
    def get(self,*args,**kw):return Response({'sub':self.subject,'email':'julia@example.test','email_verified':True})
class TestCalendarAuth(unittest.TestCase):
    def setUp(self):
        self.http=HTTP()
        self.config=SimpleNamespace(client_id='client',frontend_origin='https://example.test')
        self.user=SimpleNamespace(subject='jul',email='julia@example.test')
        self.auth=CalendarAuth(None,self.config,'test-secret',self.http)
        self.tokens={}
        self.auth.save=lambda sub,value:self.tokens.update({sub:value})
        self.auth.saved=lambda sub:self.tokens.get(sub)
    def test_grant_bound_and_refresh_not_returned(self):
        v=self.auth.connect_code(self.user,'code')
        self.assertEqual(v,{'status':'connected','access_token':'short','expires_in':3600})
        self.assertEqual(self.tokens['jul'],'private-refresh')
        self.assertEqual(self.auth.renew(self.user),v)
        self.auth.disconnect(self.user)
        self.assertEqual(self.auth.renew(self.user),{'status':'disconnected'})
    def test_other_account_refused(self):
        self.http.subject='wrong'
        with self.assertRaises(HTTPException):self.auth.connect_code(self.user,'code')
        self.assertEqual(self.tokens,{})
    def test_expired_grant(self):
        self.auth.connect_code(self.user,'code');self.http.expired=True
        self.assertEqual(self.auth.renew(self.user),{'status':'disconnected'})
    def test_encryption(self):
        enc=self.auth.fernet.encrypt(b'private-refresh')
        self.assertNotIn(b'private-refresh',enc)
        self.assertEqual(self.auth.fernet.decrypt(enc),b'private-refresh')

"""Calendar-only OAuth grant, bound to the authenticated Google subject.
Refresh tokens remain encrypted server-side; short-lived access tokens are
returned only to the authenticated, origin-checked browser.
"""
import hashlib,base64,threading
from fastapi import HTTPException, Request
from pydantic import BaseModel, Field, ConfigDict

from cryptography.fernet import Fernet, InvalidToken

SCOPE='https://www.googleapis.com/auth/calendar.events.owned'
TOKEN_URL='https://oauth2.googleapis.com/token'
USERINFO='https://www.googleapis.com/oauth2/v3/userinfo'

class Code(BaseModel):
    model_config=ConfigDict(extra='forbid')
    code:str=Field(min_length=1,max_length=4096)

class CalendarAuth:
    def __init__(self,connect,config,secret,http=None):
        if http is None:
            import requests
            http=requests
        self.connect=connect; self.config=config; self.secret=secret; self.http=http
        self.fernet=Fernet(base64.urlsafe_b64encode(hashlib.sha256(b'learnthru-calendar-v1:'+secret.encode()).digest()))
        self.lock=threading.RLock()
    def saved(self,subject):
        with self.connect() as conn:
            row=conn.execute('SELECT encrypted_refresh FROM central_estudos.calendar_grants WHERE owner_subject=%s',(subject,)).fetchone()
        return self.fernet.decrypt(row[0].encode()).decode() if row and row[0] else None
    def save(self,subject,refresh):
        sealed=self.fernet.encrypt(refresh.encode()).decode() if refresh else None
        with self.connect() as conn:
            conn.execute('''INSERT INTO central_estudos.calendar_grants(owner_subject,encrypted_refresh) VALUES(%s,%s)
              ON CONFLICT(owner_subject) DO UPDATE SET encrypted_refresh=excluded.encrypted_refresh,updated_at=now()''',(subject,sealed))
    def exchange(self,params):
        try:
            r=self.http.post(TOKEN_URL,data={**params,'client_id':self.config.client_id,'client_secret':self.secret},timeout=15,allow_redirects=False)
            if r.status_code!=200:
                if r.status_code==400 and r.json().get('error')=='invalid_grant':return None
                raise ValueError()
            v=r.json()
            if not isinstance(v.get('access_token'),str) or not 0<int(v.get('expires_in',0))<=86400:raise ValueError()
            if SCOPE not in v.get('scope',SCOPE if params.get('grant_type')=='refresh_token' else '').split():raise ValueError()
            return v
        except Exception:raise HTTPException(502,'Não foi possível renovar a autorização Google Agenda.') from None
    def identity(self,token,identity):
        try:
            r=self.http.get(USERINFO,headers={'Authorization':'Bearer '+token},timeout=10,allow_redirects=False)
            v=r.json()
            if r.status_code!=200 or v.get('sub')!=identity.subject or v.get('email_verified') is not True or v.get('email','').casefold()!=identity.email.casefold():raise ValueError()
        except Exception:raise HTTPException(422,'Selecione a mesma conta Google da Central de Estudos.') from None
    @staticmethod
    def public(v):
        return {'status':'connected','access_token':v['access_token'],'expires_in':int(v['expires_in'])}
    def connect_code(self,identity,code):
        with self.lock:
            token=self.exchange({'code':code,'grant_type':'authorization_code','redirect_uri':self.config.frontend_origin})
            if token is None:raise HTTPException(422,'Código de autorização expirado. Tente novamente.')
            self.identity(token['access_token'],identity)
            refresh=token.get('refresh_token')
            if not refresh:
                # Existing grant may be reusable only after account verification.
                refresh=self.saved(identity.subject)
            if not refresh:raise HTTPException(422,'O Google não concedeu autorização persistente. Renove o consentimento.')
            self.save(identity.subject,refresh)
            return self.public(token)
    def renew(self,identity):
        with self.lock:
            try:refresh=self.saved(identity.subject)
            except InvalidToken:return {'status':'disconnected'}
            if not refresh:return {'status':'disconnected'}
            token=self.exchange({'refresh_token':refresh,'grant_type':'refresh_token'})
            if token is None:return {'status':'disconnected'}
            self.identity(token['access_token'],identity)
            if token.get('refresh_token'):self.save(identity.subject,token['refresh_token'])
            return self.public(token)
    def disconnect(self,identity):
        with self.lock:self.save(identity.subject,None)
        return {'status':'disconnected'}

def register_calendar(app,authorize,calendar):
    @app.get('/calendar/token')
    def token(request:Request):
        identity=authorize(request)
        return calendar.renew(identity) if calendar else {'status':'not_configured'}
    @app.post('/calendar/connect')
    def connect(request:Request,body:Code):
        identity=authorize(request)
        if not calendar:raise HTTPException(503,'Autorização persistente ainda não configurada.')
        return calendar.connect_code(identity,body.code)
    @app.post('/calendar/disconnect')
    def disconnect(request:Request):
        identity=authorize(request)
        return calendar.disconnect(identity) if calendar else {'status':'disconnected'}

"""Authenticated, revision-guarded workspace; no Google calls or credentials."""
from datetime import date
from typing import Annotated, Literal
from fastapi import HTTPException, Request, Header
from pydantic import BaseModel, ConfigDict, Field, model_validator

class StrictModel(BaseModel):
    model_config=ConfigDict(extra='forbid')
Id=Annotated[str,Field(min_length=1,max_length=512)]
Short=Annotated[str,Field(max_length=500)]
Time=Annotated[str,Field(pattern=r'^(?:[01][0-9]|2[0-3]):[0-5][0-9]$')]
Category=Literal['Prova','Aula','Trabalho','Sessão de estudo','Compromisso pessoal']
class Reminder(StrictModel):
    id:Id
    minutesBefore:int=Field(ge=0,le=40320)
    method:Literal['notification','email']
class Task(StrictModel):
    id:Id
    subjectId:Short
    subjectCode:Short
    title:str=Field(min_length=1,max_length=500)
    description:str|None=Field(default=None,max_length=10000)
    dateISO:date
    endDateISO:date|None=None
    time:Time
    endTime:Time|None=None
    allDay:bool|None=None
    durationMinutes:int=Field(ge=0,le=525600)
    materialLabel:Short
    status:Literal['done','pending']
    category:Category|None=None
    type:Literal['Aula','Leitura','Questões','Prática']
    reminders:list[Reminder]|None=Field(default=None,max_length=5)
    timezone:Literal['America/Sao_Paulo']|None=None
    source:Literal['local']|None=None
    @model_validator(mode='after')
    def dates(self):
        if self.endDateISO and self.endDateISO<self.dateISO:raise ValueError('Data final anterior à inicial.')
        return self
class Preferences(StrictModel):
    language:Literal['pt-BR']
    timezone:Literal['America/Sao_Paulo','America/Manaus','America/Fortaleza','America/Rio_Branco','UTC']
    notificationsEnabled:bool
    upcomingExamsAlerts:bool
    defaultReminderMinutes:int=Field(ge=0,le=40320)
    studyTextSize:Literal['sm','md','lg']
    defaultAgendaView:Literal['month','week','list']
class Profile(StrictModel):
    name:Short
    course:Short
    semester:Short
    institution:Short=''
    avatar:str=Field(max_length=350000,pattern=r'^(?:data:image/jpeg;base64,[A-Za-z0-9+/=]+)?$')
    studyPeriod:Literal['Manhã','Tarde','Noite']
class Mark(StrictModel):
    completed:bool=False
    favorite:bool=False
class Workspace(StrictModel):
    marks:dict[Id,Mark]=Field(default_factory=dict,max_length=10000)
    tasks:list[Task]=Field(max_length=1000)
    preferences:Preferences
    profile:Profile
    @model_validator(mode='after')
    def unique_and_size(self):
        if len({t.id for t in self.tasks})!=len(self.tasks):raise ValueError('Compromissos duplicados.')
        if len(self.model_dump_json().encode())>900000:raise ValueError('Espaço de trabalho acima do limite.')
        return self
class Write(StrictModel):
    revision:int=Field(ge=0,le=9007199254740990)
    workspace:Workspace
class WorkspaceConflict(Exception):pass

class WorkspaceStorage:
    def __init__(self,connect):self.connect=connect
    def verify(self):
        with self.connect() as conn:
            ok=conn.execute("""SELECT EXISTS(SELECT 1 FROM central_estudos.schema_migrations WHERE version=4)
                AND has_table_privilege(current_user,'central_estudos.student_workspace','SELECT')
                AND has_table_privilege(current_user,'central_estudos.student_workspace','INSERT')
                AND has_table_privilege(current_user,'central_estudos.student_workspace','UPDATE')
                AND NOT has_table_privilege(current_user,'central_estudos.student_workspace','DELETE,TRUNCATE,TRIGGER,REFERENCES')""").fetchone()[0]
            if not ok:raise RuntimeError('Migração ou privilégio do espaço de trabalho inválido.')
    def get(self,subject):
        with self.connect() as conn:
            row=conn.execute('SELECT revision,payload FROM central_estudos.student_workspace WHERE owner_subject=%s',(subject,)).fetchone()
        return {'revision':row[0],'workspace':row[1]} if row else {'revision':0,'workspace':None}
    def put(self,subject,body):
        from psycopg.types.json import Jsonb
        payload=body.workspace.model_dump(mode='json',exclude_none=True)
        with self.connect() as conn:
            if body.revision==0:
                row=conn.execute("""INSERT INTO central_estudos.student_workspace(owner_subject,revision,payload)
                    VALUES(%s,1,%s) ON CONFLICT(owner_subject) DO NOTHING RETURNING revision""",(subject,Jsonb(payload))).fetchone()
            else:
                row=conn.execute("""UPDATE central_estudos.student_workspace SET revision=revision+1,payload=%s,updated_at=now()
                    WHERE owner_subject=%s AND revision=%s RETURNING revision""",(Jsonb(payload),subject,body.revision)).fetchone()
            if row:return {'revision':row[0]}
            current=conn.execute('SELECT revision,payload FROM central_estudos.student_workspace WHERE owner_subject=%s',(subject,)).fetchone()
            # Exact retry after lost acknowledgement; never overwrite another device.
            if current and current[0]==body.revision+1 and current[1]==payload:return {'revision':current[0]}
            raise WorkspaceConflict()

def register_workspace(app,authorize,storage):
    @app.get('/estudo/espaco')
    def read(request:Request):
        return storage.get(authorize(request).subject)
    @app.post('/estudo/espaco')
    def write(request:Request,body:Write,idempotency_key:Annotated[str,Header(max_length=128)]):
        identity=authorize(request)
        if idempotency_key!=f'workspace-{body.revision}':raise HTTPException(422,'Chave deve indicar a revisão.')
        try:return storage.put(identity.subject,body)
        except WorkspaceConflict:raise HTTPException(409,'Espaço de trabalho alterado em outro dispositivo.') from None

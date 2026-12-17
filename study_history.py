"""Authenticated append-only study history, independent of Drive/NotebookLM."""
from datetime import date, datetime
from typing import Annotated, Literal
from fastapi import HTTPException, Request, Header, Query
from pydantic import BaseModel, ConfigDict, Field, model_validator

Id=Annotated[str,Field(min_length=1,max_length=128)]
Ref=Annotated[str,Field(min_length=1,max_length=512)]
Count=Annotated[int,Field(ge=0,le=10000)]
class StudySession(BaseModel):
    model_config=ConfigDict(extra='forbid')
    id:Id
    subjectId:Ref
    topicId:Ref|None=None
    materialIds:list[Ref]|None=Field(default=None,max_length=500)
    quizTitle:str|None=Field(default=None,max_length=500)
    modality:Literal['Resumo','Questões','Flashcards','Livre']|None=None
    dateISO:date
    startedAtISO:datetime|None=None
    completedAtISO:datetime|None=None
    minutes:Annotated[int,Field(ge=1,le=1440)]
    totalQuestions:Count|None=None
    correctAnswers:Count|None=None
    wrongAnswers:Count|None=None
    firstAttemptQuestions:Count|None=None
    firstAttemptCorrect:Count|None=None
    repeatedQuestions:Count|None=None
    repeatedCorrect:Count|None=None
    accuracy:Annotated[float,Field(ge=0,le=100)]|None=None
    cardsReviewed:Count|None=None
    selfAssessedKnown:Count|None=None
    selfAssessedReview:Count|None=None
    isDemo:Literal[False]=False

class Attempt(BaseModel):
    model_config=ConfigDict(extra='forbid')
    id:Id
    sessionId:Id
    questionId:Ref
    subjectId:Ref
    topicId:Ref|None=None
    materialId:Ref|None=None
    dateISO:date
    answeredAtISO:datetime
    isCorrect:bool
    isFirstAttempt:bool
    attemptNumber:Annotated[int,Field(ge=1,le=100000)]
    isDemo:Literal[False]=False

class HistoryRecord(BaseModel):
    model_config=ConfigDict(extra='forbid')
    session:StudySession
    attempts:list[Attempt]=Field(max_length=1000)
    @model_validator(mode='after')
    def consistent(self):
        if any(a.sessionId!=self.session.id or a.subjectId!=self.session.subjectId for a in self.attempts):
            raise ValueError('Tentativas de outra sessão/disciplina.')
        if len({a.id for a in self.attempts})!=len(self.attempts):
            raise ValueError('Tentativas duplicadas.')
        if self.attempts and self.session.modality!='Questões':
            raise ValueError('Tentativas objetivas somente em questões.')
        return self

class HistoryConflict(Exception): pass

class HistoryStorage:
    def __init__(self,connect):
        self.connect=connect
    def verify(self):
        with self.connect() as conn:
            ok=conn.execute("""SELECT EXISTS(SELECT 1 FROM central_estudos.schema_migrations WHERE version=3)
                AND has_table_privilege(current_user,'central_estudos.study_history','SELECT')
                AND has_table_privilege(current_user,'central_estudos.study_history','INSERT')
                AND NOT has_table_privilege(current_user,'central_estudos.study_history','UPDATE,DELETE,TRUNCATE,TRIGGER,REFERENCES')""").fetchone()[0]
            if not ok:raise RuntimeError('Migração ou privilégio do histórico inválido.')
    def put(self,subject,record):
        payload=record.model_dump(mode='json',exclude_none=True)
        from psycopg.types.json import Jsonb
        with self.connect() as conn:
            conn.execute("""INSERT INTO central_estudos.study_history(owner_subject,session_id,payload)
                VALUES (%s,%s,%s) ON CONFLICT(owner_subject,session_id) DO NOTHING""",
                (subject,record.session.id,Jsonb(payload)))
            row=conn.execute("""SELECT payload FROM central_estudos.study_history
                WHERE owner_subject=%s AND session_id=%s""",(subject,record.session.id)).fetchone()
            if not row or row[0]!=payload:raise HistoryConflict()
        return {'saved':True,'id':record.session.id}
    def list(self,subject,after,limit):
        with self.connect() as conn:
            rows=conn.execute("""SELECT seq,payload FROM central_estudos.study_history
                WHERE owner_subject=%s AND seq>%s ORDER BY seq LIMIT %s""",
                (subject,after,limit+1)).fetchall()
        selected=rows[:limit]
        return {'records':[r[1] for r in selected],
                'next':selected[-1][0] if len(rows)>limit else None}

def register_history(app,authorize,storage):
    @app.get('/estudo/historico')
    def read(request:Request,after:Annotated[int,Query(ge=0)]=0,limit:Annotated[int,Query(ge=1,le=200)]=100):
        identity=authorize(request)
        return storage.list(identity.subject,after,limit)
    @app.post('/estudo/historico')
    def write(request:Request,body:HistoryRecord,idempotency_key:Annotated[str,Header(max_length=128)]):
        identity=authorize(request)
        if idempotency_key!=body.session.id:raise HTTPException(422,'Chave deve ser o ID da sessão.')
        try:return storage.put(identity.subject,body)
        except HistoryConflict:raise HTTPException(409,'ID de sessão já utilizado com conteúdo diferente.') from None

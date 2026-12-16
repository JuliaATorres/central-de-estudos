"""Fila remota conservadora, uma operação ativa. Ações externas nunca são reexecutadas
automaticamente. Job queued/running abandonado requer recuperação administrativa.
"""
from __future__ import annotations

from datetime import datetime, timezone
from uuid import UUID

from persistencia_neon import NeonStorage, StorageError, Conflict, checked_job


def now():
    return datetime.now(timezone.utc).isoformat()


class Busy(Conflict):
    pass


class NeedsRecovery(Conflict):
    pass


def public(job):
    return {k: v for k, v in job.items() if k not in ('key_hash', 'fingerprint', 'executor_id')}


class QueueStorage(NeonStorage):
    """O índice de migração 002 protege contra um segundo job ativo independentemente
    do processo. A trava transacional comum serializa submit, claim, recovery e checkpoint.
    Nenhuma trava de sessão ou heartbeat que manteria o compute ativo indefinidamente.
    """
    def _verify_version(self, conn):
        super()._verify_version(conn)
        row = conn.execute("SELECT version FROM central_estudos.schema_migrations WHERE version=2").fetchone()
        if not row:
            raise StorageError('Capture a migração 002 antes de usar a API Neon.')

    @staticmethod
    def _job(conn, jid):
        row = conn.execute('SELECT payload FROM central_estudos.jobs WHERE id=%s', (str(UUID(jid)),)).fetchone()
        return row[0] if row else None

    def get_job(self, jid):
        with self._connect() as conn:
            return self._job(conn, jid)

    def _change(self, conn, before, after):
        checked_job(before); checked_job(after)
        row = conn.execute('''UPDATE central_estudos.jobs SET status=%s,payload=%s,updated_at=now()
            WHERE id=%s AND payload=%s RETURNING id''',
            (after['status'], self._json(after), before['id'], self._json(before))).fetchone()
        if not row:
            raise Conflict('O estado do job mudou. Nenhuma repetição automática.')

    def submit_job(self, job):
        """Retorna (job, novo). Os argumentos e PDF ficam somente no executor original."""
        checked_job(job)
        if job['status'] != 'queued' or not job.get('executor_id'):
            raise StorageError('Job deve estar queued e conter executor identificado.')
        UUID(job['executor_id'])
        with self._connect() as conn:
            self._verify_version(conn)
            self._lock(conn)
            if job.get('key_hash'):
                row = conn.execute("SELECT payload FROM central_estudos.jobs WHERE payload->>'key_hash'=%s", (job['key_hash'],)).fetchone()
                if row:
                    existing = row[0]
                    if existing.get('fingerprint') != job.get('fingerprint'):
                        raise Conflict('Chave de idempotência usada para outra operação.')
                    return existing, False
            if conn.execute("SELECT 1 FROM central_estudos.jobs WHERE status='interrupted' AND payload->>'acknowledged_at' IS NULL LIMIT 1").fetchone():
                raise NeedsRecovery('Há uma interrupção não reconhecida. Reconcilie os serviços primeiro.')
            if conn.execute("SELECT 1 FROM central_estudos.jobs WHERE status IN ('queued','running') LIMIT 1").fetchone():
                raise Busy('Há uma operação ativa. Aguarde ou, se o executor encerrou, reconcilie.')
            if not conn.execute('SELECT 1 FROM central_estudos.catalog_state WHERE singleton').fetchone():
                raise StorageError('Catálogo não inicializado. Não crie um catálogo vazio implicitamente.')
            self._insert_job(conn, job)
            return job, True

    def claim(self, jid, executor_id):
        with self._connect() as conn:
            self._verify_version(conn)
            self._lock(conn)
            old = self._job(conn, jid)
            if not old or old.get('status') != 'queued' or old.get('executor_id') != executor_id:
                raise Conflict('Job não pertence a este executor ou não está queued.')
            if conn.execute("SELECT 1 FROM central_estudos.jobs WHERE status='interrupted' AND payload->>'acknowledged_at' IS NULL LIMIT 1").fetchone():
                raise NeedsRecovery('Há uma interrupção pendente. Não execute o job.')
            new = {**old, 'status': 'running', 'started_at': now()}
            self._change(conn, old, new)
            return new

    def _require_running(self, conn, jid, executor_id):
        job = self._job(conn, jid)
        if not job or job.get('status') != 'running' or job.get('executor_id') != executor_id:
            raise Conflict('Executor não possui job running confirmado. Pare a operação.')
        return job

    def check_claim(self, jid, executor_id):
        with self._connect() as conn:
            self._verify_version(conn)
            self._require_running(conn, jid, executor_id)

    def finish(self, jid, executor_id, outcome):
        if outcome.get('status') not in ('completed','interrupted'):
            raise StorageError('Resultado não confirmado não pode ser concluído.')
        if set(outcome) - {'status','result','error'}:
            raise StorageError('Campos de resultado inesperados.')
        with self._connect() as conn:
            self._verify_version(conn)
            self._lock(conn)
            old = self._require_running(conn, jid, executor_id)
            new = {**old, **outcome, 'finished_at': now()}
            self._change(conn, old, new)
            return new

    def acknowledge(self, jid):
        with self._connect() as conn:
            self._lock(conn)
            old = self._job(conn, jid)
            if old is None:
                return None
            if old.get('status') != 'interrupted':
                raise Conflict('Somente job interrompido pode ser reconhecido.')
            if old.get('acknowledged_at'):
                return old
            new = {**old, 'acknowledged_at': now()}
            self._change(conn, old, new)
            return new

    def recover_abandoned(self, jid, *, confirm_executor_stopped=False):
        """Admin CLI apenas: nunca inferir abandono por tempo ou reinício do servidor.
        O operador precisa confirmar que TODOS os executores anteriores terminaram.
        Não reconhece a interrupção; é obrigatório reconciliar antes de continuar.
        """
        if confirm_executor_stopped is not True:
            raise StorageError('Confirme que o executor e subprocessos anteriores encerraram.')
        with self._connect() as conn:
            self._verify_version(conn)
            self._lock(conn)
            old = self._job(conn, jid)
            if not old or old['status'] not in ('queued','running'):
                raise Conflict('Job não está ativo; não alterado.')
            new = {**old, 'status':'interrupted','finished_at':now(),
                   'error':{'code':'MANUAL_RECOVERY','message':'Executor confirmado encerrado pelo operador. Reconcilie catálogo, journal e serviços antes de reconhecer.'}}
            self._change(conn, old, new)
            return new


class JobBoundStorage:
    """A propriedade do job é verificada junto ao checkpoint, na mesma transação."""
    def __init__(self, storage, jid, executor_id):
        self.storage, self.jid, self.executor_id = storage, str(UUID(jid)), str(UUID(executor_id))

    def check(self):
        try:
            self.storage.check_claim(self.jid, self.executor_id)
        except Exception:
            raise StorageError('Não foi possível confirmar o executor no banco. Operação interrompida.') from None

    def catalog(self):
        self.check()
        try:
            return self.storage.catalog()
        except Exception:
            raise StorageError('Catálogo Neon indisponível.') from None

    def checkpoint(self, revision, catalog, files):
        try:
            return self.storage.checkpoint(revision, catalog, files,
                fence=lambda conn: self.storage._require_running(conn, self.jid, self.executor_id))
        except Exception:
            raise StorageError('Checkpoint Neon não confirmado. Pare e reconcilie, sem reenvio automático.') from None

"""Entrada privada do motor v0.5C com catálogo e checkpoints Neon.
Chamado exclusivamente pelo executor da API v0.2, não execute diretamente.
"""
import os
import sys

from fila_neon import QueueStorage, JobBoundStorage
from persistencia_neon import EngineCheckpoint, StorageError


def run_claimed(storage, jid, executor_id, engine):
    bound = JobBoundStorage(storage, jid, executor_id)
    bound.check()
    bridge = EngineCheckpoint(bound)
    original_run = engine.run
    original_load, original_store = engine.load_catalog, engine.store

    def guarded_run(*args, **kwargs):
        if bridge.faulted:
            raise StorageError('Checkpoint falhou, não execute mais chamadas externas.')
        try:
            bound.check()
        except Exception:
            bridge.faulted = True
            raise
        # Manipulação de catálogos, geração e upload continuam no motor validado.
        return original_run(*args, **kwargs)

    # Cada subprocesso executa um job, sem estado global compartilhado entre jobs.
    engine.load_catalog = bridge.load
    engine.store = bridge.store
    engine.run = guarded_run
    try:
        result = engine.main()
        # Um erro capturado pelo motor não deve se mascarar como sucesso.
        if bridge.faulted or bridge.root is None:
            return 1
        bound.check()
        return result
    finally:
        engine.load_catalog, engine.store, engine.run = original_load, original_store, original_run


def main():
    try:
        jid = os.environ.pop('CENTRAL_JOB_ID')
        executor_id = os.environ.pop('CENTRAL_EXECUTOR_ID')
        dsn = os.environ.pop('DATABASE_URL')
        # Credenciais DB não chegam aos subprocessos NotebookLM/Drive.
        os.environ.pop('CENTRAL_API_TOKEN', None)
        storage = QueueStorage(dsn)
        # O token Drive deve estar previamente autorizado. Em servidor, login
        # interativo nunca deve abrir navegador/HTTP localhost ou imprimir URL OAuth.
        try:
            from google_auth_oauthlib.flow import InstalledAppFlow
        except ImportError:
            pass  # O motor reportará dependência ausente se usar Drive.
        else:
            def no_interactive_login(*_args, **_kwargs):
                raise StorageError('DRIVE_AUTH_REQUIRED: autorize a conta de estudos fora da API.')
            InstalledAppFlow.run_local_server = no_interactive_login
        import gerador_estudos_v05c as engine
        return run_claimed(storage, jid, executor_id, engine)
    except Exception:
        # Nunca imprimir DSN, traceback nem resposta externa bruta.
        print('Interrompido: motor Neon não conseguiu confirmar a execução.', file=sys.stderr)
        return 1


if __name__ == '__main__':
    sys.exit(main())

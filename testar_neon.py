"""Teste do driver psycopg em Python local. Não usa NotebookLM ou Drive.

Por padrão só leitura. --smoke-test exige o marcador de catálogo sintético
criado na branch de testes, e escreve somente novos dados sintéticos.
Nunca enviar a URL de conexão pelo chat/GitHub ou guardá-la no histórico do shell.
"""
import argparse
import getpass
import hashlib
import json
import os
import sys
from datetime import datetime, timezone
from uuid import uuid4

from fila_neon import QueueStorage, JobBoundStorage, Busy, public, now
from persistencia_neon import Conflict, StorageError


def run_smoke(storage):
    state=storage.catalog()
    if state is None or (state[1].get('pending_admin_operation') or {}).get('kind')!='synthetic_test':
        raise StorageError('Sem marcador de branch sintética. Nenhuma escrita foi realizada.')
    rev,catalog=state
    if any(c.get('name')!='Teste sintético do driver' for c in catalog['collections']):
        raise StorageError('Catálogo contém coleção não sintética. Nenhuma escrita efetuada.')

    jid,owner=str(uuid4()),str(uuid4())
    fingerprint=hashlib.sha256(b'synthetic_driver_smoke').hexdigest()
    job={'id':jid,'operation':'synthetic_driver_smoke','status':'queued','created_at':now(),
         'executor_id':owner,'key_hash':hashlib.sha256(jid.encode()).hexdigest(),'fingerprint':fingerprint}
    print('Job sintético:',jid,flush=True)
    saved,new=storage.submit_job(job)
    if not new or saved['id']!=jid:raise StorageError('Job sintético não confirmado.')
    repeated,new=storage.submit_job(job)
    if new or repeated['id']!=jid:raise StorageError('Idempotência não confirmada.')
    contender={**job,'id':str(uuid4()),'key_hash':hashlib.sha256(uuid4().bytes).hexdigest()}
    try:storage.submit_job(contender)
    except Busy:pass
    else:raise StorageError('Exclusão mútua não confirmada.')
    storage.claim(jid,owner)
    bound=JobBoundStorage(storage,jid,owner)
    bound.check()
    cid,nid,aid=(str(uuid4()) for _ in range(3))
    gid=datetime.now(timezone.utc).strftime('%Y%m%d-%H%M%S')+'-'+uuid4().hex[:8]
    prefix=f'{cid}/{nid}/{gid}/'
    quiz=prefix+'quiz.json';manifest=prefix+'manifest.json'
    sample=json.dumps({'title':'Teste sintético','questions':[{'type':'multiple_choice','question':'Teste','answerOptions':[{'text':'Sim','isCorrect':True,'rationale':'Teste'},{'text':'Não','isCorrect':False,'rationale':'Teste'}]}]},ensure_ascii=False).encode()
    catalog['collections'].append({'id':cid,'name':'Teste sintético do driver','notebooks':[{'id':nid,'title':'Teste sintético','sources':[],'documents':{},'generations':[{'id':gid,'manifest':manifest,'status':'completed','outputs':{'quiz':{'file':quiz,'artifact_id':aid}}}]}]})
    updated=bound.checkpoint(rev,catalog,{manifest:b'{"status":"completed","synthetic":true}',quiz:sample})
    if updated!=rev+1 or storage.file(quiz)!=sample:raise StorageError('Checkpoint ou hash incorreto.')
    try:storage.checkpoint(rev,catalog,{},fence=lambda conn: storage._require_running(conn,jid,owner))
    except Conflict:pass
    else:raise StorageError('Revisão antiga não foi bloqueada.')
    done=storage.finish(jid,owner,{'status':'completed','result':{'synthetic':True}})
    return {'status':'ok','job':public(done),'revision':updated,'exclusive_job':True,'idempotency':True,'hash_ok':True,'stale_revision_rejected':True}


def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--smoke-test',action='store_true',help='Executa escrita exclusivamente no catálogo sintético existente.')
    args=parser.parse_args()
    try:
        # Entrada mascarada; não exporta ou grava a URL em arquivo.
        dsn=os.getenv('DATABASE_URL') or getpass.getpass('Cole a conexão da BRANCH DE TESTE Neon (entrada oculta): ')
        import psycopg
        storage=QueueStorage(dsn)
        with storage._connect() as conn:
            storage._verify_version(conn)
            version=conn.execute('SHOW server_version').fetchone()[0]
            count=conn.execute('SELECT count(*) FROM central_estudos.catalog_state').fetchone()[0]
        print(json.dumps({'connection':'ok','python':sys.version.split()[0],'psycopg':psycopg.__version__,'postgres':version,'catalogs':count,'mode':'read_only' if not args.smoke_test else 'synthetic_smoke'},ensure_ascii=False))
        if args.smoke_test:print(json.dumps(run_smoke(storage),ensure_ascii=False,indent=2))
        return 0
    except StorageError as exc:
        print(f'Interrompido: {exc}. Não repita uma escrita sem reconciliar.',file=sys.stderr)
    except Exception as exc:
        print(f'Interrompido ({type(exc).__name__}); verifique ambiente e estado do job. Nenhuma credencial exibida.',file=sys.stderr)
    return 1


if __name__=='__main__':raise SystemExit(main())

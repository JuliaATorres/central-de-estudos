"""Cloud lab: real durable queue, explicitly fictional data and generated artifacts.
Never imports or calls NotebookLM/Drive, never uses production data.
"""
from datetime import datetime, timezone
from hashlib import sha256
import json
from pathlib import Path
from uuid import uuid4
from fila_neon import JobBoundStorage, QueueStorage
from persistencia_neon import StorageError

LAB_MARKER='central-cloud-lab-v1'

def check_catalog(catalog):
    if catalog.get('cloud_lab')!=LAB_MARKER or any(c.get('synthetic') is not True for c in catalog['collections']):
        raise StorageError('Somente catálogo sintético do laboratório autorizado.')
    return catalog

class LabStorage(QueueStorage):
    def catalog(self):
        state=super().catalog()
        if not state:raise StorageError('Catálogo de laboratório ausente.')
        check_catalog(state[1]);return state
    def checkpoint(self, revision, catalog, files, *, fence=None):
        check_catalog(catalog)
        return super().checkpoint(revision,catalog,files,fence=fence)
    def verify_role(self):
        with self._connect() as conn:
            ok=conn.execute("""SELECT current_user = 'central_cloud_lab' AND current_database() = 'central_cloud_lab'
                AND NOT has_schema_privilege(current_user,'central_estudos','CREATE')
                AND NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname=current_user AND (rolsuper OR rolcreatedb OR rolcreaterole OR rolreplication OR rolbypassrls))
                AND NOT EXISTS (SELECT 1 FROM pg_auth_members m JOIN pg_roles r ON r.oid=m.member WHERE r.rolname=current_user)
                AND NOT EXISTS (SELECT 1 FROM unnest(ARRAY['catalog_state','generated_files','jobs','schema_migrations']) AS t(name) WHERE has_table_privilege(current_user,'central_estudos.'||t.name,'DELETE,TRUNCATE,TRIGGER,REFERENCES'))""").fetchone()[0]
        if not ok:raise StorageError('Use role dedicada de laboratório, sem privilégios administrativos ou DELETE.')
        self.catalog()

def item(rows, ident, allow_inactive=False):
    found=[x for x in rows if x['id']==ident and (allow_inactive or not (x.get('archived') or x.get('deleted')))]
    if len(found)!=1:raise ValueError('Item sintético ausente/inativo.')
    return found[0]

def lab_runner(storage, settings, args, jid, executor_id):
    """Real checkpoints, synthetic results only. No PDF contents retained in DB."""
    bound=JobBoundStorage(storage,jid,executor_id)
    revision, catalog=bound.catalog();check_catalog(catalog)
    def arg(key,default=None):
        return args[args.index(key)+1] if key in args else default
    def new_id():return str(uuid4())
    try:
        action=args[0];files={};result={'synthetic':True}
        cols=catalog['collections'];cid=arg('--collection-id');nid=arg('--notebook-id');target=arg('--item-id');kind=arg('--tipo')
        if action=='disciplina':
            name=arg('--disciplina');c=next((x for x in cols if x['name']==name and not(x.get('deleted') or x.get('archived'))),None)
            if c is None:c={'id':new_id(),'name':name,'synthetic':True,'notebooks':[]};cols.append(c)
            result.update(id=c['id'],name=c['name'])
        else:
            c=item(cols,cid,allow_inactive=action=='restaurar')
            if action=='notebook':
                title=arg('--aula');n=next((x for x in c['notebooks'] if x['title']==title and not(x.get('deleted') or x.get('archived'))),None)
                if n is None:n={'id':new_id(),'title':title,'sources':[],'documents':{},'generations':[]};c['notebooks'].append(n)
                result.update(id=n['id'],title=n['title'])
            else:
                n=item(c['notebooks'],nid,allow_inactive=action=='restaurar') if nid else None
                if action=='upload':
                    pdf=Path(args[1]);data=pdf.read_bytes();h=sha256(data).hexdigest();known=next((s for s in n['sources'] if s.get('sha256')==h and not s.get('deleted')),None)
                    if known and known.get('archived'):raise ValueError('Fonte arquivada.')
                    if known is None:
                        title=arg('--titulo',pdf.name);title=title if title.lower().endswith('.pdf') else title+'.pdf'
                        known={'id':new_id(),'title':title,'sha256':h,'status':'ready','available':True,'synthetic':True};n['sources'].append(known)
                    result.update(notebooklm_source_id=known['id'],sha256=h,geracao_solicitada=False,external_upload=False)
                elif action=='gerar':
                    selected=[args[i+1] for i,x in enumerate(args) if x=='--fonte'];available=[s['id'] for s in n['sources'] if not(s.get('archived') or s.get('deleted'))]
                    if not available or not set(selected)<=set(available):raise ValueError('Selecione fontes sintéticas ativas.')
                    kinds=[]
                    for x in args[args.index('--tipos')+1:]:
                        if x.startswith('--'):break
                        kinds.append(x)
                    gid=datetime.now(timezone.utc).strftime('%Y%m%d-%H%M%S')+'-'+uuid4().hex[:8];prefix=f'{cid}/{nid}/{gid}/';outputs={}
                    payloads={'quiz':('quiz.json',{'title':'Quiz sintético','questions':[{'question':'Este quiz é fictício?','answerOptions':[{'text':'Sim','isCorrect':True},{'text':'Não','isCorrect':False}]}]}),'flashcards':('flashcards.json',{'cards':[{'front':'Origem','back':'Laboratório sintético'}]}),'report':('resumo.md','# Resumo sintético\nNão gerado pelo NotebookLM.')}
                    for k in kinds:
                        name,payload=payloads[k];p=prefix+name;files[p]=(payload if isinstance(payload,str) else json.dumps(payload,ensure_ascii=False)).encode();outputs[k]={'file':p,'artifact_id':new_id(),'title':'Material sintético'}
                    manifest=prefix+'manifest.json';files[manifest]=json.dumps({'synthetic':True,'source_ids':selected or available}).encode()
                    n['generations'].append({'id':gid,'manifest':manifest,'source_ids':selected or available,'scientific_validation':'pending','outputs':outputs});result.update(generation_id=gid,external_generation=False)
                elif action in ('fontes','artefatos'):
                    result['items']=len(n['sources']) if action=='fontes' else sum(len(g['outputs']) for g in n['generations'])
                elif action=='mover-notebook':
                    dest=item(cols,arg('--destino-collection-id'));c['notebooks'].remove(n);dest['notebooks'].append(n)
                elif action.startswith('renomear-') or action in ('arquivar','restaurar','excluir'):
                    k=action.removeprefix('renomear-') if action.startswith('renomear-') else kind
                    row=c if k=='disciplina' else n if k=='notebook' else item(n['sources'],target,allow_inactive=action=='restaurar') if k=='pdf' else next((o for g in n['generations'] for o in g['outputs'].values() if o.get('artifact_id')==target),None)
                    if not row or row.get('deleted'):raise ValueError('Item sintético indisponível.')
                    if action.startswith('renomear-'):row['name' if k=='disciplina' else 'title']=arg('--novo-nome')
                    elif action in ('arquivar','restaurar'):row['archived']=action=='arquivar'
                    else:
                        if k=='disciplina' and any(not x.get('deleted') for x in c['notebooks']):raise ValueError('Disciplina não vazia.')
                        # Prévia vinculada ao item/conteúdo/revisão, sem exclusão física.
                        check=sha256(json.dumps([r for r in (revision,cid,nid,target,k,row)],sort_keys=True).encode()).hexdigest()[:20]
                        if not arg('--confirmar'):return {'status':'completed','result':{'status':'preview_only','synthetic':True,'impact':{'tipo':k,'title':row.get('name',row.get('title')),'local_history_preserved':True},'codigo_confirmacao':check}}
                        if arg('--confirmar')!=check:raise ValueError('Confirmação inválida ou desatualizada.')
                        row['deleted']=True
                else:raise ValueError('Operação não suportada no laboratório.')
        bound.checkpoint(revision,catalog,files)
        return {'status':'completed','result':{'status':'complete',**result}}
    except Exception:
        return {'status':'interrupted','error':{'code':'LAB_UNCONFIRMED','message':'Operação sintética não confirmada. Confira o estado antes de repetir.'}}

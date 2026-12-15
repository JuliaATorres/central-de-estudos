"""Central de Estudos v0.5C — gerenciamento, movimentação, arquivo local e exclusão confirmada. Execução local, sequencial."""
import argparse
import hashlib
import json
import os
import re
import subprocess
import shutil
import tempfile
import sys
import time
from datetime import datetime, timezone
from pathlib import Path
from uuid import uuid4

UUID = r'[0-9a-fA-F]{8}-(?:[0-9a-fA-F]{4}-){3}[0-9a-fA-F]{12}'


class CLIError(RuntimeError):
    def __init__(self, message, payload=None):
        super().__init__(message)
        self.payload = payload or {}


def run(*args, timeout=720, machine=False):
    cli = Path(sys.executable).parent / ('notebooklm.exe' if os.name == 'nt' else 'notebooklm')
    if not cli.is_file():
        raise RuntimeError('CLI não encontrada. Use o Python da .venv.')
    env = dict(os.environ, PYTHONIOENCODING='utf-8', NO_COLOR='1')
    result = subprocess.run([str(cli), *map(str, args)], capture_output=True,
                            encoding='utf-8', errors='replace', timeout=timeout, env=env)
    payload = None
    if machine or result.returncode:
        try:
            payload = json.loads(result.stdout)
        except ValueError:
            pass
    if result.returncode or (isinstance(payload, dict) and payload.get('error')):
        # Evita imprimir saída bruta que possa conter dados sensíveis.
        code = payload.get('code', 'CLI_ERROR') if isinstance(payload, dict) else 'CLI_ERROR'
        raise CLIError(f'Falha em {args[0]}: {code} (exit {result.returncode}).', payload if isinstance(payload, dict) else None)
    if machine:
        if not isinstance(payload, dict):
            raise RuntimeError(f'Resposta JSON inesperada em {args[0]}.')
        return payload
    return result.stdout


def api(*args, timeout=720):
    return run(*args, '--json', machine=True, timeout=timeout)


def unique(rows, field, value):
    matches = [r for r in rows if r.get(field) == value]
    if len(matches) > 1:
        raise RuntimeError(f'Mais de um item corresponde a {value!r}. Use o ID explícito.')
    return matches[0] if matches else None


def collections():
    return api('collection', 'list')['collections']


def members(cid):
    return api('collection', 'notebooks', cid)['notebooks']


def ensure_collection(name, cid=None):
    before = collections()
    if cid:
        row = unique(before, 'id', cid)
        if not row:
            raise RuntimeError('ID de coleção não encontrado.')
        if name and row['name'] != name:
            raise RuntimeError('Nome e ID da coleção não correspondem.')
        return row
    existing = unique(before, 'name', name)
    if existing:
        return existing
    candidate_ids = set()
    uncertain = False
    try:
        created = api('collection', 'create', name)
        c = created.get('collection', created)
        if c.get('id'):
            candidate_ids.add(c['id'])
    except CLIError as exc:
        if exc.payload.get('code') != 'UNCONFIRMED_WRITE':
            raise
        uncertain = True
        candidate_ids = {x['id'] for x in exc.payload.get('reconciliation', {}).get('candidates', []) if x.get('id')}
    previous = {r['id'] for r in before}
    for attempt in range(5):
        rows = [r for r in collections() if r['name'] == name and r['id'] not in previous]
        if len(rows) > 1:
            raise RuntimeError('Criação ambígua: múltiplas coleções novas. Não será repetida.')
        if len(rows) == 1 and (not candidate_ids or rows[0]['id'] in candidate_ids):
            if uncertain:
                print('Criação reconciliada pela listagem; nenhuma nova tentativa de escrita.', flush=True)
            return rows[0]
        if attempt < 4:
            time.sleep(2)
    raise RuntimeError('Criação da coleção não confirmada. Inspecione collection list antes de repetir.')


def ensure_membership(cid, nid):
    if unique(members(cid), 'id', nid):
        return
    try:
        api('collection', 'add', cid, nid)
    except CLIError as exc:
        if exc.payload.get('code') != 'UNCONFIRMED_WRITE':
            raise
    if not unique(members(cid), 'id', nid):
        raise RuntimeError('Associação não confirmada. Inspecione a coleção antes de repetir.')


def ensure_notebook(cid, title, nid=None):
    if nid:
        # ID explícito permite associar notebook preexistente à coleção.
        if not re.fullmatch(UUID, nid):
            raise ValueError('Informe o UUID completo do notebook.')
        notebooks = api('list')['notebooks']
        row = unique(notebooks, 'id', nid)
        if not row:
            raise RuntimeError('Notebook não encontrado na conta.')
        if title and row['title'] != title:
            raise RuntimeError('Título e ID do notebook não correspondem.')
    else:
        row = unique(members(cid), 'title', title)
        if not row:
            # Não adota silenciosamente um notebook homônimo de outra coleção.
            all_rows = api('list')['notebooks']
            if any(r.get('title') == title for r in all_rows):
                raise RuntimeError('Já existe notebook com esse título fora da coleção. Use --notebook-id para associá-lo.')
            try:
                raw = run('create', title)
            except CLIError as exc:
                raise RuntimeError('Criação do notebook falhou ou não foi confirmada. Consulte list antes de repetir.') from exc
            match = re.search(r'Created notebook:\s*(' + UUID + ')', raw)
            if not match:
                raise RuntimeError('ID do notebook não confirmado. Consulte list antes de repetir.')
            row = {'id': match.group(1), 'title': title}
    ensure_membership(cid, row['id'])
    return row


def obj(path):
    return json.loads(path.read_text(encoding='utf-8-sig'))


def validate_quiz(path):
    data = obj(path)
    questions = data['questions']
    if not isinstance(questions, list) or not questions:
        raise ValueError('Quiz sem questões.')
    for q in questions:
        if q['type'] != 'multiple_choice' or not q['question'].strip():
            raise ValueError('Questão inválida ou tipo não suportado.')
        opts = q['answerOptions']
        if len(opts) < 2 or any(type(o['isCorrect']) is not bool or not o['text'].strip() or not o['rationale'].strip() for o in opts):
            raise ValueError('Alternativas incompletas.')
        if sum(o['isCorrect'] for o in opts) != 1:
            raise ValueError('Gabarito inválido.')
    return len(questions)


def validate_cards(path):
    cards = obj(path)['cards']
    if not isinstance(cards, list) or not cards:
        raise ValueError('Baralho vazio.')
    for card in cards:
        for side in ('front', 'back'):
            blocks = card[side]['flashcardContentBlock']
            if not blocks or not all(b['type'] == 'text' and isinstance(b['content'], str) and b['content'].strip() for b in blocks):
                raise ValueError('Flashcard vazio ou com bloco não textual.')
    return len(cards)


def atomic_json(path, data):
    tmp = path.with_name(path.name + '.tmp-' + uuid4().hex)
    tmp.write_text(json.dumps(data, ensure_ascii=False, indent=2), encoding='utf-8')
    tmp.replace(path)


def save_manifest(folder, manifest):
    atomic_json(folder / 'manifest.json', manifest)


def load_catalog(root):
    root.mkdir(parents=True, exist_ok=True)
    path = root / 'catalogo.json'
    data = obj(path) if path.exists() else {'schema_version': 3, 'collections': []}
    if data['schema_version'] not in (1, 2, 3):
        raise ValueError('Versão de catálogo não suportada.')
    if data['schema_version'] in (1, 2):
        backup = root / f"catalogo.v{data['schema_version']}.backup.json"
        if not backup.exists():
            atomic_json(backup, data)
    data['schema_version'] = 3
    for c in data['collections']:
        for n in c['notebooks']:
            n.setdefault('sources', [])
            n.setdefault('generations', [])
            n.setdefault('documents', {})
            for g in n['generations']:
                if g.get('source_id'):
                    sid = g['source_id']
                    if not unique(n['sources'], 'id', sid):
                        n['sources'].append({'id': sid, 'title': g.get('source'), 'sha256': None, 'status': 'unknown'})
    return data


def store(root, data):
    atomic_json(root / 'catalogo.json', data)


def register(data, c, n=None):
    entry = unique(data['collections'], 'id', c['id'])
    if entry is None:
        entry = {'id': c['id'], 'name': c['name'], 'notebooks': []}
        data['collections'].append(entry)
    entry['name'] = c['name']
    if n is None:
        return entry
    row = unique(entry['notebooks'], 'id', n['id'])
    if row is None:
        row = {'id': n['id'], 'title': n['title'], 'sources': [], 'generations': [], 'documents': {}}
        entry['notebooks'].append(row)
    row['title'] = n['title']
    return row


def refresh_sources(n):
    rows = api('source', 'list', '--notebook', n['id'])['sources']
    for s in n['sources']:
        s['available'] = False
    for s in rows:
        row = unique(n['sources'], 'id', s['id'])
        if row is None:
            row = {'id': s['id'], 'sha256': None}
            n['sources'].append(row)
        row.update(title=s.get('title') or s.get('name'), status=s.get('status', 'unknown'), available=True)
    return rows


def sha256(path):
    h = hashlib.sha256()
    with path.open('rb') as f:
        for chunk in iter(lambda: f.read(1024*1024), b''):
            h.update(chunk)
    return h.hexdigest()


def upload(root, data, n, pdf, allow_same_name=False):
    pdf = pdf.expanduser().resolve(strict=True)
    if not pdf.is_file() or pdf.suffix.lower() != '.pdf':
        raise ValueError('Informe um PDF existente.')
    digest = sha256(pdf)
    refresh_sources(n)
    store(root, data)
    active = [s for s in n['sources'] if s.get('available') and not s.get('deleted')]
    if any(s.get('sha256') == digest and s.get('archived') and not s.get('deleted') for s in n['sources']):
        raise RuntimeError('PDF arquivado. Restaure seu registro antes de reutilizá-lo.')
    known = [s for s in active if s.get('sha256') == digest]
    if len(known) > 1:
        raise RuntimeError('Mais de uma fonte tem o mesmo hash; resolva a duplicação antes de continuar.')
    if known:
        print('PDF já conhecido; reutilizando fonte sem novo upload.', flush=True)
        sid = known[0]['id']
    else:
        ambiguous = [s for s in active if s.get('title') == pdf.name and not s.get('sha256')]
        if ambiguous and not allow_same_name:
            raise RuntimeError('Fonte antiga com mesmo nome e hash desconhecido. Consulte fontes; não é possível confirmar identidade dos bytes. Use --permitir-homonimo apenas se desejar novo upload.')
        # Registro durável de tentativa: falha incerta não deve provocar novo envio automático.
        pending = n.setdefault('pending_uploads', {})
        if digest in pending:
            raise RuntimeError('Upload anterior não reconciliado para esse hash. Inspecione fontes e catálogo antes de novo envio.')
        pending[digest] = {'title': pdf.name, 'status': 'started'}
        store(root, data)
        response = api('source', 'add', str(pdf), '--notebook', n['id'], '--type', 'file', '--request-timeout', '120')
        sid = response['source']['id']
        row = unique(n['sources'], 'id', sid)
        if row is None:
            row = {'id': sid}
            n['sources'].append(row)
        row.update(title=pdf.name, sha256=digest, status='processing', available=True)
        del pending[digest]
        store(root, data)
    api('source', 'wait', sid, '--notebook', n['id'], '--timeout', '300', '--interval', '5', timeout=360)
    refresh_sources(n)
    store(root, data)
    row = unique(n['sources'], 'id', sid)
    if not row or not row.get('available') or row.get('status') != 'ready':
        raise RuntimeError('Fonte não confirmada como ready. Consulte a listagem.')
    print(f'Fonte pronta: {sid}. Nenhuma geração solicitada.', flush=True)
    return row



def preflight_notebook(root, data, n, pdf, digest, allow_same_name):
    """Não escreve na nuvem: detecta ambiguidades antes de iniciar o backup."""
    refresh_sources(n)
    store(root, data)
    active = [s for s in n['sources'] if s.get('available') and not s.get('deleted')]
    if any(s.get('sha256') == digest and s.get('archived') and not s.get('deleted') for s in n['sources']):
        raise RuntimeError('PDF arquivado. Restaure seu registro antes de reutilizá-lo.')
    known = [s for s in active if s.get('sha256') == digest]
    if len(known) > 1:
        raise RuntimeError('Mais de uma fonte NotebookLM tem esse hash; resolva a duplicação primeiro.')
    if not known:
        if digest in n.get('pending_uploads', {}):
            raise RuntimeError('Upload NotebookLM anterior não reconciliado; inspecione fontes antes de reenviar.')
        if not allow_same_name and any(s.get('title') == pdf.name and not s.get('sha256') for s in active):
            raise RuntimeError('Fonte legada com mesmo nome e hash desconhecido. Não é possível confirmar a igualdade dos bytes; use uma aula nova para o teste ou --permitir-homonimo somente se desejar uma nova fonte.')


def drive_metadata_verified(drive, service, metadata, sha, size):
    if not metadata.get('id') or metadata.get('mimeType', 'application/pdf') != 'application/pdf':
        raise RuntimeError('Drive não confirmou um arquivo PDF válido.')
    if metadata.get('trashed'):
        raise RuntimeError('O PDF registrado está na lixeira do Drive.')
    if metadata.get('size') is not None and int(metadata['size']) != size:
        raise RuntimeError('Tamanho do PDF no Drive diferente do original.')
    remote_hash = metadata.get('sha256Checksum')
    if remote_hash and remote_hash != sha:
        raise RuntimeError('Hash do PDF no Drive diferente do original.')
    if not remote_hash:
        with tempfile.TemporaryDirectory(prefix='central-drive-verificacao-') as folder:
            drive.download_verified(service, metadata['id'], Path(folder) / 'verificacao.pdf', sha)
        return 'download_sha256'
    return 'drive_sha256_checksum'


def backup_drive(root, data, c, n, pdf, digest, credentials, original_filename=None):
    """Escrita em etapas, com registro durável e sem nova criação em resposta ambígua."""
    try:
        import drive_estudos as drive
    except ImportError as exc:
        raise RuntimeError('Coloque o módulo drive_estudos.py validado na mesma pasta do gerador v0.4.') from exc
    docs = n.setdefault('documents', {})
    doc = docs.setdefault(digest, {'sha256': digest, 'filename': pdf.name, 'bytes': pdf.stat().st_size,
                                   'status': 'started', 'drive': None, 'notebooklm_source_id': None})
    doc.setdefault('original_filename', original_filename or pdf.name)
    store(root, data)
    service = drive.authenticate(credentials)
    registered = doc.get('drive')
    lookup_fields = drive.FIELDS + ',trashed,parents'
    if registered:
        # Não recriamos silenciosamente um arquivo conhecido que sumiu ou tornou-se inacessível.
        try:
            metadata = service.files().get(fileId=registered['id'], fields=lookup_fields).execute(num_retries=2)
        except Exception as exc:
            raise RuntimeError('O arquivo Drive registrado não pôde ser consultado. Verifique a conta, permissões e lixeira; não será recriado automaticamente.') from exc
        folder_id = registered['folder_id']
        if folder_id not in metadata.get('parents', []):
            raise RuntimeError('O PDF registrado foi movido para outra pasta no Drive; verifique a organização antes de continuar.')
        print('PDF vinculado ao catálogo do Drive; reutilizando ID confirmado.', flush=True)
    else:
        # IDs de pastas permanecem estáveis para este notebook e permitem detectar conta incorreta.
        folder_id = n.get('drive_folder_id')
        if folder_id:
            try:
                folder = service.files().get(fileId=folder_id, fields='id,mimeType,trashed').execute(num_retries=2)
            except Exception as exc:
                raise RuntimeError('Pasta Drive registrada não pôde ser consultada; confirme a conta de estudos.') from exc
            if folder.get('trashed') or folder.get('mimeType') != drive.FOLDER_MIME:
                raise RuntimeError('Pasta Drive registrada não está disponível.')
        else:
            # Criação/reutilização de pastas segue o módulo já validado.
            hub = drive.ensure_folder(service, 'Central de Estudos')
            subject = drive.ensure_folder(service, c['name'], hub)
            folder_id = drive.ensure_folder(service, n['title'], subject)
            n['drive_folder_id'] = folder_id
            register(data,c)['drive_folder_id'] = subject
            store(root, data)
        if doc.get('drive_upload_pending'):
            query = (f"trashed = false and mimeType = 'application/pdf' and {drive.qstr(folder_id)} in parents and "
                     f"appProperties has {{ key='sha256' and value={drive.qstr(digest)} }}")
            candidates = drive.search(service, query)
            if len(candidates) != 1:
                raise RuntimeError('Envio Drive anterior não reconciliado. Nenhuma nova escrita será tentada; inspecione a pasta e o catálogo.')
            metadata = candidates[0]
            print('Upload Drive anterior reconciliado pela busca do hash.', flush=True)
        else:
            doc['drive_upload_pending'] = True
            store(root, data)
            metadata = drive.ensure_pdf(service, pdf, folder_id, digest)
    verification = drive_metadata_verified(drive, service, metadata, digest, doc['bytes'])
    doc['drive'] = {'id': metadata['id'], 'folder_id': folder_id, 'web_view_link': metadata.get('webViewLink') or (registered or {}).get('web_view_link'),
                    'sha256': digest, 'name': metadata.get('name') or (registered or {}).get('name') or doc['filename'], 'verified_by': verification, 'verified_at': datetime.now(timezone.utc).isoformat()}
    doc.pop('drive_upload_pending', None)
    doc['status'] = 'drive_ready'
    store(root, data)
    print(f"Drive pronto: {doc['drive']['id']} (integridade verificada).", flush=True)
    return doc


def upload_both(root, data, c, n, pdf, credentials, allow_same_name=False, title=None):
    # Congela os bytes para que o Drive e o NotebookLM recebam o mesmo PDF.
    pdf = pdf.expanduser().resolve(strict=True)
    if not pdf.is_file() or pdf.suffix.lower() != '.pdf':
        raise ValueError('Informe um PDF existente.')
    with tempfile.TemporaryDirectory(prefix='central-estudos-upload-') as temporary:
        snapshot = Path(temporary) / (pdf_title(title) if title is not None else pdf.name)
        shutil.copyfile(pdf, snapshot)
        with snapshot.open('rb') as stream:
            if b'%PDF-' not in stream.read(1024):
                raise ValueError('O arquivo não contém o cabeçalho PDF esperado.')
        digest = sha256(snapshot)
        prior = n.get('documents',{}).get(digest)
        if prior and prior.get('status') == 'deleted':
            raise RuntimeError('Este PDF foi excluído. Reimportação precisa de ação explícita; não será feita automaticamente nesta versão.')
        preflight_notebook(root, data, n, snapshot, digest, allow_same_name)
        if title is not None:
            existing = n.get('documents',{}).get(digest)
            known = [row for row in n['sources'] if row.get('available') and row.get('sha256') == digest]
            if (existing and existing.get('filename') != snapshot.name) or (known and any(row.get('title') != snapshot.name for row in known)):
                raise RuntimeError('Este PDF já está registrado com outro título. Use renomear-pdf; não será criado outro arquivo.')
        doc = backup_drive(root, data, c, n, snapshot, digest, credentials, original_filename=pdf.name)
        try:
            row = upload(root, data, n, snapshot, allow_same_name)
        except (Exception, KeyboardInterrupt):
            # O backup permanece utilizável mesmo que a etapa NotebookLM esteja pendente.
            known = [s for s in n['sources'] if s.get('sha256') == digest and s.get('available')]
            if len(known) == 1:
                doc['notebooklm_source_id'] = known[0]['id']
            doc['status'] = 'notebooklm_pending'
            store(root, data)
            raise
        doc['notebooklm_source_id'] = row['id']
        doc['status'] = 'complete'
        row.setdefault('original_filename',doc.get('original_filename',pdf.name))
        row['drive_file_id'] = doc['drive']['id']
        row['drive_folder_id'] = doc['drive']['folder_id']
        row['drive_web_view_link'] = doc['drive'].get('web_view_link')
        store(root, data)
        print(json.dumps({'status': doc['status'], 'drive_file_id': doc['drive']['id'],
                          'notebooklm_source_id': row['id'], 'sha256': digest,
                          'drive_link': doc['drive'].get('web_view_link'), 'geracao_solicitada': False},
                         ensure_ascii=False, indent=2))


def generate_selected(root, data, c, n, types, source_ids):
    refresh_sources(n)
    store(root, data)
    ready = {s['id']: s for s in n['sources'] if s.get('available') and s.get('status') == 'ready' and not s.get('archived') and not s.get('deleted')}
    ids = list(dict.fromkeys(source_ids)) if source_ids else list(ready)
    if not ids or any(sid not in ready for sid in ids):
        raise ValueError('Selecione fontes existentes e ready; nenhuma geração foi iniciada.')
    if not all(re.fullmatch(UUID, x) for x in (c['id'], n['id'])):
        raise ValueError('IDs inválidos.')
    gid = datetime.now(timezone.utc).strftime('%Y%m%d-%H%M%S') + '-' + uuid4().hex[:8]
    out = root / c['id'] / n['id'] / gid
    out.mkdir(parents=True)
    g = {'id': gid, 'source_ids': ids, 'manifest': (out/'manifest.json').relative_to(root).as_posix(), 'outputs': {}, 'status': 'in_progress', 'scientific_validation': 'pending'}
    n['generations'].append(g)
    m = {'schema_version': 3, 'generation_id': gid, 'collection_id': c['id'], 'collection_name': c['name'], 'notebook_id': n['id'], 'notebook_title': n['title'], 'source_ids': ids, 'language': 'pt_BR', 'requested': types, 'outputs': {}, 'tasks': {}, 'status': 'in_progress', 'scientific_validation': 'pending'}
    def persist():
        save_manifest(out, m)
        store(root, data)
    persist()
    common = ['--notebook', n['id'], '--language', 'pt_BR', '--no-wait']
    for sid in ids:
        common += ['--source', sid]
    specs = {
        'quiz': (['Use exclusivamente as fontes selecionadas. Priorize conceitos importantes e explique as alternativas.', '--difficulty', 'medium', '--quantity', 'more', '--question-types', 'multiple-choice', '--text-only'], 'quiz.json', ['--format', 'json']),
        'flashcards': (['Priorize conceitos fundamentais, perguntas objetivas e respostas concisas, usando as fontes selecionadas.', '--quantity', 'more', '--difficulty', 'medium', '--text-only'], 'flashcards.json', []),
        'report': (['--format', 'study-guide', '--append', 'Organize em tópicos didáticos e use exclusivamente as fontes selecionadas.'], 'resumo.md', [])}
    try:
        for kind in types:
            options, filename, download_options = specs[kind]
            print(f'Gerando {kind}...', flush=True)
            m['tasks'][kind] = {'status': 'submitting'}
            persist()
            generated = api('generate', kind, *options, *common)
            aid = generated.get('task_id')
            if not isinstance(aid, str) or not aid:
                raise RuntimeError('Geração sem task_id; confira artefatos antes de repetir.')
            m['tasks'][kind] = {'artifact_id': aid, 'status': generated.get('status')}
            persist()
            if generated.get('notebook_id', n['id']) != n['id']:
                raise RuntimeError('Notebook retornado diferente do solicitado.')
            finished = api('artifact', 'wait', aid, '--notebook', n['id'], '--timeout', '600')
            m['tasks'][kind]['status'] = finished.get('status')
            persist()
            if finished.get('status') != 'completed':
                raise RuntimeError(f'Geração {kind} não concluída; consulte manifest.')
            target = out / filename
            run('download', kind, str(target), '--notebook', n['id'], '--artifact', aid, *download_options)
            if kind == 'quiz':
                counts = {'questions': validate_quiz(target)}
            elif kind == 'flashcards':
                counts = {'cards': validate_cards(target)}
            else:
                words = len(target.read_text(encoding='utf-8-sig').split())
                if not words:
                    raise ValueError('Resumo vazio.')
                counts = {'words': words}
            m['outputs'][kind] = {'file': filename, 'artifact_id': aid, **counts}
            g['outputs'][kind] = {**m['outputs'][kind], 'file': target.relative_to(root).as_posix()}
            persist()
        m['status'] = g['status'] = 'completed'
    except (Exception, KeyboardInterrupt) as exc:
        m['status'] = g['status'] = 'failed_or_interrupted'
        m['error_type'] = type(exc).__name__
        raise
    finally:
        persist()
    print(f'Concluído: {out}. Validação científica pendente.', flush=True)


# --- V0.5A: gestão de nomes por ID, com journal de operações retomáveis ---
FOOTER_FOLDER_MIME = 'application/vnd.google-apps.folder'


def full_id(value):
    if not isinstance(value, str) or not re.fullmatch(UUID, value):
        raise ValueError('Use o UUID completo do item, não um prefixo ou nome.')
    return value


def clean_title(value):
    value = value.strip()
    if not value or len(value) > 180 or any(ord(c) < 32 or ord(c) == 127 for c in value):
        raise ValueError('Nome inválido: informe de 1 a 180 caracteres sem caracteres de controle.')
    return value


def pdf_title(value):
    value = clean_title(value)
    if not value.lower().endswith('.pdf'):
        value += '.pdf'
    if any(c in value for c in '<>:"/\\|?*') or value.rstrip(' .') != value or value[:-4].rstrip(' .') != value[:-4] or not value[:-4]:
        raise ValueError('O nome do PDF deve ser um nome de arquivo simples, sem caracteres reservados.')
    if re.fullmatch(r'(?i)(CON|PRN|AUX|NUL|COM[1-9¹²³]|LPT[1-9¹²³])(?:\..*)?', value[:-4]):
        raise ValueError('Nome reservado do Windows.')
    return value


def get_drive(credentials):
    try:
        import drive_estudos as drive
    except ImportError as exc:
        raise RuntimeError('Coloque o módulo Drive corrigido na mesma pasta deste script.') from exc
    return drive, drive.authenticate(credentials)


def drive_item(service, file_id, extra=''):
    fields = 'id,name,mimeType,parents,trashed,sha256Checksum,size'
    if extra:
        fields += ',' + extra
    row = service.files().get(fileId=file_id, fields=fields).execute(num_retries=2)
    if row.get('id') != file_id or row.get('trashed'):
        raise RuntimeError('Item Drive não confirmado ou na lixeira.')
    return row


def drive_folder(drive, service, name, parent='root'):
    q = (f"trashed = false and mimeType = {drive.qstr(drive.FOLDER_MIME)} and "
         f"name = {drive.qstr(name)} and {drive.qstr(parent)} in parents")
    rows = drive.search(service, q)
    if len(rows) > 1:
        raise RuntimeError('Pastas Drive homônimas no mesmo local; não é seguro escolher uma automaticamente.')
    return drive_item(service, rows[0]['id']) if rows else None


def linked_notebook_folder(n):
    ids = {n['drive_folder_id']} if n.get('drive_folder_id') else set()
    for doc in n.get('documents', {}).values():
        link = doc.get('drive')
        if isinstance(link, dict) and link.get('folder_id'):
            ids.add(link['folder_id'])
    if len(ids) > 1:
        raise RuntimeError('Notebook associado a múltiplas pastas Drive no catálogo; reconcilie antes de editar.')
    return next(iter(ids), None)


def subject_folder(drive, service, c, old_title):
    candidates = set()
    if c.get('drive_folder_id'):
        candidates.add(c['drive_folder_id'])
    for n in c.get('notebooks', []):
        fid = linked_notebook_folder(n)
        if fid:
            folder = drive_item(service, fid)
            parents = folder.get('parents', [])
            if folder.get('mimeType') != drive.FOLDER_MIME or len(parents) != 1:
                raise RuntimeError('Estrutura de pastas Drive não confirmada.')
            candidates.add(parents[0])
    if len(candidates) > 1:
        raise RuntimeError('Disciplina ligada a múltiplas pastas no Drive; não será renomeada.')
    if candidates:
        folder = drive_item(service, next(iter(candidates)))
        hub = drive_folder(drive, service, 'Central de Estudos')
        if folder.get('mimeType') != drive.FOLDER_MIME or not hub or hub['id'] not in folder.get('parents', []):
            raise RuntimeError('Pasta de disciplina fora da hierarquia esperada no Drive.')
        if folder.get('name') != old_title:
            raise RuntimeError('O nome da pasta da disciplina diverge do nome NotebookLM. Reconcilie manualmente antes de editar.')
        return folder
    hub = drive_folder(drive, service, 'Central de Estudos')
    return drive_folder(drive, service, old_title, hub['id']) if hub else None


def notebook_folder(drive, service, c, n, old_title):
    fid = linked_notebook_folder(n)
    if fid:
        folder = drive_item(service, fid)
        subject = subject_folder(drive,service,c,c['name'])
        if folder.get('mimeType') != drive.FOLDER_MIME or not subject or subject['id'] not in folder.get('parents', []):
            raise RuntimeError('Pasta de notebook fora da disciplina esperada no Drive.')
        return folder
    subject = subject_folder(drive, service, c, c['name'])
    return drive_folder(drive, service, old_title, subject['id']) if subject else None


def exact_notebook_catalog(data, cid, nid):
    c = unique(data['collections'], 'id', cid)
    if not c:
        raise RuntimeError('Disciplina não registrada no catálogo. Execute o comando disciplina antes de editar.')
    if c.get('deleted'):
        raise RuntimeError('Disciplina excluída; o registro foi preservado apenas para histórico.')
    if nid is None:
        return c, None
    n = unique(c['notebooks'], 'id', nid)
    if not n:
        raise RuntimeError('Notebook não registrado nesse catálogo. Consulte-o com o comando notebook antes de editar.')
    if n.get('deleted'):
        raise RuntimeError('Notebook excluído; o registro foi preservado apenas para histórico.')
    others = [k['id'] for k in data['collections'] if k['id'] != cid and any(x.get('id') == nid for x in k['notebooks'])]
    if others:
        raise RuntimeError('Notebook registrado em múltiplas disciplinas. Edição bloqueada até reconciliar seus vínculos.')
    return c, n


def artifact_rows(nid):
    response = api('artifact', 'list', '--notebook', nid)
    rows = response.get('artifacts')
    if not isinstance(rows, list) or not all(isinstance(r, dict) for r in rows):
        raise RuntimeError('Formato da listagem de artefatos não reconhecido. Nenhuma alteração será tentada.')
    result = []
    for row in rows:
        aid = row.get('id') or row.get('artifact_id')
        title = row.get('title') or row.get('name')
        if not aid or not isinstance(title,str):
            raise RuntimeError('Listagem de artefatos incompleta; não é seguro editar/excluir.')
        result.append({'id': aid, 'title': title})
    return result


def remote_rows(kind, cid, nid):
    if kind == 'disciplina':
        return collections(), 'name'
    if kind == 'notebook':
        return members(cid), 'title'
    if kind == 'pdf':
        return api('source', 'list', '--notebook', nid)['sources'], 'title'
    if kind == 'artefato':
        return artifact_rows(nid), 'title'
    raise AssertionError(kind)


def confirmed_row(kind, cid, nid, item_id):
    rows, field = remote_rows(kind, cid, nid)
    row = unique(rows, 'id', item_id)
    if row is None or not isinstance(row.get(field), str):
        raise RuntimeError('ID ou nome do item não localizado na listagem NotebookLM. Nenhuma escrita será tentada.')
    return row, field, rows


def mutable_drive_row(drive, service, row, new_name):
    if not row:
        return None
    old = row['name']
    parents = row.get('parents', [])
    if len(parents) != 1:
        raise RuntimeError('Item Drive sem pai único; operação bloqueada.')
    q = (f"trashed = false and name = {drive.qstr(new_name)} and {drive.qstr(parents[0])} in parents")
    if any(x['id'] != row['id'] for x in drive.search(service, q)):
        raise RuntimeError('Já existe item com o novo nome nessa pasta do Drive. Nada foi alterado.')
    return {'id': row['id'], 'old_name': old, 'parent_id': parents[0], 'status': 'pending'}


def plan_rename(root, data, args, kind, cid, nid, item_id, title):
    c, n = exact_notebook_catalog(data, cid, nid)
    if c.get('archived') or (n and n.get('archived')):
        raise RuntimeError('Restaure o item ou a hierarquia arquivada antes de renomear.')
    if kind=='pdf':
        local=unique(n.get('sources',[]),'id',item_id)
        if local and (local.get('archived') or local.get('deleted')):raise RuntimeError('Fonte arquivada ou excluída; alteração bloqueada.')
    if kind=='artefato':
        local=n.get('artifact_states',{}).get(item_id,{})
        if local.get('archived') or local.get('deleted'):raise RuntimeError('Artefato arquivado ou excluído; alteração bloqueada.')
    row, field, rows = confirmed_row(kind, cid, nid, item_id)
    if any(x['id'] != item_id and x.get(field) == title for x in rows):
        raise RuntimeError('O novo nome já é usado por outro item no mesmo contexto.')
    plan = {'id': uuid4().hex, 'kind': kind, 'collection_id': cid, 'notebook_id': nid,
            'item_id': item_id, 'old_title': row[field], 'new_title': title, 'nlm_status': 'pending',
            'drive': None, 'created_at': datetime.now(timezone.utc).isoformat()}
    if kind != 'artefato':
        drive, service = get_drive(args.drive_credentials)
        if kind == 'disciplina':
            target = subject_folder(drive, service, c, row[field])
        elif kind == 'notebook':
            target = notebook_folder(drive, service, c, n, row[field])
        else:
            if not unique(n['sources'],'id',item_id):
                raise RuntimeError('Fonte não registrada localmente; consulte fontes antes de editar.')
            docs = [(sha, doc) for sha, doc in n.get('documents', {}).items() if doc.get('notebooklm_source_id') == item_id]
            if len(docs) != 1 or not isinstance(docs[0][1].get('drive'), dict) or docs[0][1].get('status') != 'complete':
                raise RuntimeError('Fonte sem vínculo único e completo com Drive; não é seguro renomear de forma sincronizada.')
            sha, doc = docs[0]
            target = drive_item(service, doc['drive']['id'])
            if doc['drive']['folder_id'] not in target.get('parents', []):
                raise RuntimeError('Arquivo Drive fora da sua pasta registrada.')
            drive_metadata_verified(drive, service, target, sha, doc['bytes'])
            plan['document_sha256'] = sha
            plan['document_bytes'] = doc['bytes']
        if target:
            plan['drive'] = mutable_drive_row(drive, service, target, title)
        else:
            # Discipline/notebook may have no Drive folder before the first upload.
            plan['drive_skipped_reason'] = 'no_drive_folder'
    return plan


def rename_nlm(plan):
    kind, cid, nid, item_id = (plan[k] for k in ('kind','collection_id','notebook_id','item_id'))
    new, old = plan['new_title'], plan['old_title']
    row, field, rows = confirmed_row(kind, cid, nid, item_id)
    if row[field] == new:
        return
    if row[field] != old:
        raise RuntimeError('O título NotebookLM mudou fora do plano; reconcilie antes de continuar.')
    if any(r['id'] != item_id and r.get(field) == new for r in rows):
        raise RuntimeError('O novo título já está em uso; renomeação interrompida.')
    commands = {
        'disciplina': ('collection','rename',item_id,new),
        'notebook': ('rename',new,'--notebook',nid),
        'pdf': ('source','rename',item_id,new,'--notebook',nid),
        'artefato': ('artifact','rename',item_id,new,'--notebook',nid),
    }
    try:
        api(*commands[kind])
    except CLIError:
        # O nome é uma operação de estado absoluto; confirme por leitura, sem repetir no mesmo turno.
        pass
    for attempt in range(4):
        row, field, _ = confirmed_row(kind, cid, nid, item_id)
        if row[field] == new:
            return
        if attempt < 3:
            time.sleep(1)
    raise RuntimeError('Renomeação NotebookLM não confirmada. Operação preservada no catálogo; repita com o mesmo ID/novo nome para reconciliar.')


def rename_drive(plan, credentials):
    d = plan.get('drive')
    if not d:
        return
    drive, service = get_drive(credentials)
    current = drive_item(service, d['id'])
    if d['parent_id'] not in current.get('parents', []):
        raise RuntimeError('O item Drive foi movido fora do plano; operação interrompida.')
    if current['name'] == plan['new_title']:
        if plan['kind'] == 'pdf':
            drive_metadata_verified(drive,service,current,plan['document_sha256'],plan['document_bytes'])
        return
    if current['name'] != d['old_name']:
        raise RuntimeError('O nome Drive mudou fora do plano; reconcilie antes de continuar.')
    mutable_drive_row(drive, service, current, plan['new_title'])
    try:
        service.files().update(fileId=d['id'], body={'name':plan['new_title']}, fields='id,name').execute(num_retries=0)
    except Exception:
        # Pode ter sido aplicada antes da falha; ler estado em vez de reenviar imediatamente.
        pass
    actual = drive_item(service, d['id'])
    if actual.get('name') != plan['new_title']:
        raise RuntimeError('Renomeação Drive não confirmada. Repita a mesma operação para reconciliar; não será criada nova cópia.')
    if plan['kind'] == 'pdf':
        drive_metadata_verified(drive,service,actual,plan['document_sha256'],plan['document_bytes'])


def finish_rename(root, data, plan):
    c,n = exact_notebook_catalog(data,plan['collection_id'],plan['notebook_id'])
    kind = plan['kind']; new = plan['new_title']; d = plan.get('drive')
    if kind == 'disciplina':
        c['name'] = new
        if d: c['drive_folder_id'] = d['id']
    elif kind == 'notebook':
        n['title'] = new
        if d: n['drive_folder_id'] = d['id']
    elif kind == 'pdf':
        row = unique(n['sources'],'id',plan['item_id'])
        if not row:
            raise RuntimeError('Fonte não registrada no catálogo; não foi possível finalizar o vínculo local.')
        doc = n['documents'][plan['document_sha256']]
        doc.setdefault('original_filename',doc.get('filename'))
        doc['filename'] = new
        doc['display_title'] = new
        doc['drive']['name'] = new
        row['title'] = new
    else:
        n.setdefault('artifact_titles',{})[plan['item_id']] = new
        for generation in n.get('generations',[]):
            for output in generation.get('outputs',{}).values():
                if output.get('artifact_id') == plan['item_id']:
                    output['display_title'] = new
    plan['completed_at'] = datetime.now(timezone.utc).isoformat()
    plan['status'] = 'complete'
    data.setdefault('admin_history',[]).append(plan)
    data.pop('pending_admin_operation',None)
    store(root,data)


def admin_rename(root,data,args):
    kind = args.action.removeprefix('renomear-')
    cid = full_id(args.collection_id)
    nid = full_id(args.notebook_id) if kind != 'disciplina' else None
    item_id = cid if kind == 'disciplina' else nid if kind == 'notebook' else full_id(args.item_id)
    title = pdf_title(args.novo_nome) if kind == 'pdf' else clean_title(args.novo_nome)
    p = data.get('pending_admin_operation')
    identity = (kind,cid,nid,item_id,title)
    if p:
        other = tuple(p.get(k) for k in ('kind','collection_id','notebook_id','item_id','new_title'))
        if other != identity:
            raise RuntimeError('Existe uma renomeação pendente. Execute operacoes e repita exatamente o comando original antes de novas alterações.')
        print('Retomando renomeação registrada.',flush=True)
    else:
        p = plan_rename(root,data,args,kind,cid,nid,item_id,title)
        p['status'] = 'pending'
        data['pending_admin_operation'] = p
        store(root,data)
    # Drive primeiro: preservar status mesmo se NotebookLM falhar depois.
    rename_drive(p,args.drive_credentials)
    if p.get('drive'): p['drive']['status'] = 'confirmed'
    store(root,data)
    rename_nlm(p)
    p['nlm_status'] = 'confirmed'
    store(root,data)
    finish_rename(root,data,p)
    print(json.dumps({'status':'complete','kind':kind,'id':item_id,'title':title,'drive_id':p['drive']['id'] if p.get('drive') else None,'drive_skipped_reason':p.get('drive_skipped_reason'),'new_upload':False},ensure_ascii=False,indent=2))


# --- V0.5B: movimentação de notebook entre disciplinas ---

def ensure_no_unfinished(n):
    if n.get('pending_uploads'):
        raise RuntimeError('Notebook com envios NotebookLM não reconciliados. Conclua antes de modificar sua disciplina.')
    if any(doc.get('drive_upload_pending') or doc.get('status') not in ('complete','deleted') for doc in n.get('documents',{}).values()):
        raise RuntimeError('Notebook contém documentos parcialmente enviados. Reconcile-os antes de mover.')
    if any(gen.get('status') in ('in_progress','submitting') for gen in n.get('generations',[])):
        raise RuntimeError('Notebook possui geração em andamento; aguarde antes de mover.')


def all_memberships(nid):
    return {c['id'] for c in collections() if unique(members(c['id']), 'id', nid)}


def verify_folder_documents(service, n, folder_id):
    for sha, doc in n.get('documents',{}).items():
        if doc.get('status')=='deleted':continue
        link = doc.get('drive')
        if not isinstance(link,dict) or link.get('folder_id') != folder_id:
            raise RuntimeError('Há documento sem vínculo único com a pasta do notebook. Reconcile antes de mover.')
        row = drive_item(service,link['id'])
        if row.get('parents') != [folder_id] or row.get('mimeType') != 'application/pdf':
            raise RuntimeError('Um PDF vinculado não se encontra na pasta do notebook.')
        if row.get('sha256Checksum') and row['sha256Checksum'] != sha:
            raise RuntimeError('Um PDF Drive foi alterado após o upload; reconcilie antes de mover.')
        if row.get('size') is not None and int(row['size']) != doc['bytes']:
            raise RuntimeError('Tamanho do PDF registrado diverge do Drive.')


def plan_move(root,data,args,origin,dest,nid):
    if origin == dest:
        raise ValueError('A disciplina de destino deve ser diferente da origem.')
    c,n = exact_notebook_catalog(data,origin,nid)
    target,_ = exact_notebook_catalog(data,dest,None)
    if c.get('archived') or target.get('archived') or n.get('archived'):
        raise RuntimeError('Restaure a disciplina e o notebook arquivados antes de mover.')
    ensure_no_unfinished(n)
    all_c = collections()
    source_remote = unique(all_c,'id',origin)
    dest_remote = unique(all_c,'id',dest)
    if not source_remote or not dest_remote:
        raise RuntimeError('Uma das disciplinas não existe no NotebookLM.')
    if source_remote['name'] != c['name'] or dest_remote['name'] != target['name']:
        raise RuntimeError('Nome de disciplina divergente do catálogo. Consulte a disciplina antes de mover.')
    row = unique(members(origin),'id',nid)
    if not row or row['title'] != n['title']:
        raise RuntimeError('Notebook ausente da origem ou com título divergente; consulte o catálogo.')
    if all_memberships(nid) != {origin}:
        raise RuntimeError('Notebook não está vinculado exclusivamente à origem. Reconcile vínculos múltiplos antes de mover.')
    if any(x.get('title') == n['title'] or x.get('id') == nid for x in members(dest)) or any((x.get('title')==n['title'] and not x.get('deleted')) or x.get('id')==nid for x in target.get('notebooks',[])):
        raise RuntimeError('Já existe notebook homônimo ou com esse ID na disciplina de destino.')
    drive,service = get_drive(args.drive_credentials)
    folder = notebook_folder(drive,service,c,n,n['title'])
    drive_plan = None
    if folder:
        if folder.get('name') != n['title'] or len(folder.get('parents',[])) != 1:
            raise RuntimeError('Pasta Drive do notebook não corresponde ao título/estrutura esperada.')
        old_id = folder['parents'][0]
        old_folder = drive_item(service,old_id)
        if old_folder.get('name') != c['name'] or len(old_folder.get('parents',[])) != 1:
            raise RuntimeError('Pasta de origem não corresponde à disciplina.')
        hub_id = old_folder['parents'][0]
        hub = drive_item(service,hub_id)
        if hub.get('mimeType') != drive.FOLDER_MIME or hub.get('name') != 'Central de Estudos':
            raise RuntimeError('Pasta raiz Central de Estudos não confirmada.')
        verify_folder_documents(service,n,folder['id'])
        target_folder = subject_folder(drive,service,target,target['name'])
        if target_folder and target_folder['id'] == old_id:
            raise RuntimeError('As disciplinas apontam para a mesma pasta Drive; não é seguro mover.')
        if target_folder and target_folder.get('parents') != [hub_id]:
            raise RuntimeError('Pasta de destino fora da raiz Central de Estudos.')
        if target_folder and drive_folder(drive,service,n['title'],target_folder['id']):
            raise RuntimeError('Pasta de notebook homônima já existe na disciplina de destino.')
        drive_plan = {'folder_id':folder['id'], 'title':folder['name'], 'old_parent_id':old_id,
                      'new_parent_id':target_folder['id'] if target_folder else None, 'hub_id':hub_id,
                      'destination_create_started':False, 'status':'pending'}
    elif n.get('documents'):
        raise RuntimeError('Notebook possui documentos mas nenhuma pasta Drive encontrada.')
    return {'id':uuid4().hex,'kind':'move_notebook','collection_id':origin,'destination_collection_id':dest,
            'notebook_id':nid,'item_id':nid,'notebook_title':n['title'], 'origin_name':c['name'],'destination_name':target['name'],
            'nlm_destination_status':'pending','nlm_origin_status':'pending','drive':drive_plan,'status':'pending',
            'created_at':datetime.now(timezone.utc).isoformat()}


def verify_membership(cid,nid,expected):
    for attempt in range(4):
        if bool(unique(members(cid),'id',nid)) == expected:
            return
        if attempt < 3:
            time.sleep(1)
    raise RuntimeError('Associação NotebookLM não confirmada. Repita o mesmo comando para reconciliar, sem criar outro notebook.')


def add_move_destination(p):
    nid,origin,dest=(p[k] for k in ('notebook_id','collection_id','destination_collection_id'))
    memberships=all_memberships(nid)
    if not memberships or memberships - {origin,dest}:
        raise RuntimeError('Vínculos NotebookLM mudaram fora do plano; operação interrompida.')
    if dest in memberships:
        return
    if origin not in memberships:
        raise RuntimeError('Notebook não está na origem; não é seguro prosseguir.')
    if any(x.get('title')==p['notebook_title'] and x.get('id')!=nid for x in members(dest)):
        raise RuntimeError('Homônimo no destino; movimentação bloqueada.')
    try:
        api('collection','add',dest,nid)
    except CLIError:
        pass
    verify_membership(dest,nid,True)


def move_drive(root,data,p,credentials,n):
    q=p.get('drive')
    if not q:
        return
    drive,service=get_drive(credentials)
    current=drive_item(service,q['folder_id'])
    if current.get('name')!=q['title'] or current.get('mimeType')!=drive.FOLDER_MIME:
        raise RuntimeError('A pasta do notebook mudou de título ou tipo fora do plano.')
    verify_folder_documents(service,n,q['folder_id'])
    if not q.get('new_parent_id'):
        # Primeiro procura resultado de eventual criação já iniciada, antes de qualquer nova escrita.
        existing=drive_folder(drive,service,p['destination_name'],q['hub_id'])
        if existing:
            q['new_parent_id']=existing['id']
        else:
            if q.get('destination_create_started'):
                raise RuntimeError('Criação de pasta destino anterior não reconciliada. Inspecione o Drive; nenhuma nova criação será tentada.')
            if current.get('parents')!=[q['old_parent_id']]:
                raise RuntimeError('O notebook mudou de pasta fora do plano.')
            q['destination_create_started']=True
            store(root,data)
            try:
                service.files().create(body={'name':p['destination_name'],'mimeType':drive.FOLDER_MIME,'parents':[q['hub_id']]},fields='id,name').execute(num_retries=0)
            except Exception:
                pass
            existing=drive_folder(drive,service,p['destination_name'],q['hub_id'])
            if not existing:
                raise RuntimeError('Pasta destino não confirmada. Operação pendente; não crie automaticamente outro item.')
            q['new_parent_id']=existing['id']
        store(root,data)
    target=drive_item(service,q['new_parent_id'])
    if target.get('mimeType')!=drive.FOLDER_MIME or target.get('name')!=p['destination_name'] or target.get('parents')!=[q['hub_id']]:
        raise RuntimeError('Pasta Drive de destino não corresponde à disciplina de destino.')
    if q['new_parent_id']==q['old_parent_id']:
        raise RuntimeError('Pastas de origem e destino são idênticas.')
    if current.get('parents')==[q['new_parent_id']]:
        q['status']='confirmed'
        store(root,data)
        return
    if current.get('parents')!=[q['old_parent_id']]:
        raise RuntimeError('Pasta notebook foi movida fora do plano; não será movida automaticamente.')
    clash=drive_folder(drive,service,q['title'],q['new_parent_id'])
    if clash and clash['id']!=q['folder_id']:
        raise RuntimeError('Pasta homônima detectada no destino; nenhuma pasta será substituída.')
    try:
        service.files().update(fileId=q['folder_id'],addParents=q['new_parent_id'],removeParents=q['old_parent_id'],fields='id,parents').execute(num_retries=0)
    except Exception:
        pass
    actual=drive_item(service,q['folder_id'])
    if actual.get('parents')!=[q['new_parent_id']]:
        raise RuntimeError('Movimentação Drive não confirmada. Repita o mesmo comando para reconciliar.')
    verify_folder_documents(service,n,q['folder_id'])
    q['status']='confirmed'
    store(root,data)


def remove_move_origin(p):
    origin,dest,nid=(p[k] for k in ('collection_id','destination_collection_id','notebook_id'))
    memberships=all_memberships(nid)
    if dest not in memberships or memberships - {origin,dest}:
        raise RuntimeError('Vínculo de destino não confirmado ou houve alteração externa. A origem não será removida.')
    if origin not in memberships:
        return
    try:
        api('collection','remove',origin,nid)
    except CLIError:
        pass
    verify_membership(origin,nid,False)
    verify_membership(dest,nid,True)


def admin_move(root,data,args):
    origin=full_id(args.collection_id);dest=full_id(args.destino_collection_id);nid=full_id(args.notebook_id)
    p=data.get('pending_admin_operation')
    if p:
        identity=(p.get('kind'),p.get('collection_id'),p.get('destination_collection_id'),p.get('notebook_id'))
        if identity!=('move_notebook',origin,dest,nid):
            raise RuntimeError('Outra operação administrativa está pendente. Consulte operacoes e conclua primeiro.')
        print('Retomando movimentação registrada.',flush=True)
    else:
        origin_row=unique(data['collections'],'id',origin)
        dest_row=unique(data['collections'],'id',dest)
        already = (origin != dest and origin_row and dest_row and
                   not unique(origin_row.get('notebooks',[]),'id',nid) and
                   unique(dest_row.get('notebooks',[]),'id',nid))
        if already:
            previous=next((x for x in reversed(data.get('admin_history',[])) if x.get('kind')=='move_notebook' and x.get('status')=='complete' and x.get('collection_id')==origin and x.get('destination_collection_id')==dest and x.get('notebook_id')==nid),None)
            if not previous or all_memberships(nid)!={dest}:
                raise RuntimeError('Notebook não confirmado como previamente movido da origem solicitada. Inspecione a associação.')
            pdrive=previous.get('drive')
            if pdrive:
                _,service=get_drive(args.drive_credentials)
                row=drive_item(service,pdrive['folder_id'])
                if row.get('parents')!=[pdrive['new_parent_id']]:
                    raise RuntimeError('A pasta do notebook foi movida após a conclusão; reconcilie antes de repetir.')
                verify_folder_documents(service,already,pdrive['folder_id'])
            print(json.dumps({'status':'complete','kind':'move_notebook','notebook_id':nid,'from_collection_id':origin,'to_collection_id':dest,'drive_folder_id':already.get('drive_folder_id'),'already_moved':True,'new_upload':False},ensure_ascii=False,indent=2))
            return
        p=plan_move(root,data,args,origin,dest,nid)
        data['pending_admin_operation']=p
        store(root,data)
    c,n=exact_notebook_catalog(data,origin,nid)
    target,_=exact_notebook_catalog(data,dest,None)
    # Não remover a referência original se associação ou mudança Drive não foi confirmada.
    add_move_destination(p)
    p['nlm_destination_status']='confirmed'
    store(root,data)
    move_drive(root,data,p,args.drive_credentials,n)
    remove_move_origin(p)
    if all_memberships(nid)!={dest}:
        raise RuntimeError('Não foi possível confirmar vínculo exclusivo no destino. Catálogo anterior preservado.')
    p['nlm_origin_status']='removed'
    store(root,data)
    if any(x.get('id')==nid or (x.get('title')==n['title'] and not x.get('deleted')) for x in target['notebooks']):
        raise RuntimeError('Destino do catálogo tornou-se ambíguo. Nenhum registro local será sobrescrito.')
    if p.get('drive'):
        n['drive_folder_id']=p['drive']['folder_id']
        target['drive_folder_id']=p['drive']['new_parent_id']
        c['drive_folder_id']=p['drive']['old_parent_id']
    c['notebooks'].remove(n)
    target['notebooks'].append(n)
    p['status']='complete';p['completed_at']=datetime.now(timezone.utc).isoformat()
    data.setdefault('admin_history',[]).append(p)
    data.pop('pending_admin_operation',None)
    store(root,data)
    print(json.dumps({'status':'complete','kind':'move_notebook','notebook_id':nid,'title':n['title'],
                      'from_collection_id':origin,'to_collection_id':dest,'drive_folder_id':n.get('drive_folder_id'),
                      'sources_preserved':len(n.get('sources',[])),'documents_preserved':len(n.get('documents',{})),
                      'generations_preserved':len(n.get('generations',[])),'new_upload':False},ensure_ascii=False,indent=2))


# --- V0.5C: arquivamento local e exclusão em duas etapas ---

def manage_identity(args):
    kind=args.tipo;cid=full_id(args.collection_id)
    if kind=='disciplina':
        if args.notebook_id or args.item_id: raise ValueError('Não informe notebook/item para disciplina.')
        return kind,cid,None,cid
    nid=full_id(args.notebook_id)
    if kind=='notebook':
        if args.item_id: raise ValueError('Não informe item para notebook.')
        return kind,cid,nid,nid
    return kind,cid,nid,full_id(args.item_id)


def catalog_item(data,kind,cid,nid,item_id,allow_absent_artifact=False):
    c,n=exact_notebook_catalog(data,cid,nid)
    if kind=='disciplina': return c,c,n
    if kind=='notebook': return n,c,n
    if kind=='pdf':
        row=unique(n.get('sources',[]),'id',item_id)
        if not row: raise RuntimeError('Fonte não registrada no catálogo. Consulte fontes antes de operar.')
        return row,c,n
    states=n.get('artifact_states',{})
    row=states.get(item_id)
    if row is None and allow_absent_artifact:
        row={'id':item_id}
    if row is None: raise RuntimeError('Artefato não registrado.')
    return row,c,n


def stamp():return datetime.now(timezone.utc).isoformat()


def archive_item(root,data,args):
    if data.get('pending_admin_operation'):
        raise RuntimeError('Operação administrativa pendente. Conclua antes de arquivar ou restaurar.')
    kind,cid,nid,item_id=manage_identity(args)
    row,c,n=catalog_item(data,kind,cid,nid,item_id,True)
    archived=args.action=='arquivar'
    if row.get('deleted') or c.get('deleted') or (n and n.get('deleted')):
        raise RuntimeError('Item excluído não é restaurável por este comando. Restaurar apenas desfaz arquivamento.')
    if kind=='artefato':
        remote=unique(artifact_rows(nid),'id',item_id)
        if not remote: raise RuntimeError('Artefato não encontrado no NotebookLM.')
        row=n.setdefault('artifact_states',{}).setdefault(item_id,row)
        row['title']=remote['title']
    if kind=='pdf' and not row.get('available'):
        raise RuntimeError('Fonte não está disponível; verifique o NotebookLM.')
    if archived and (kind!='disciplina' and c.get('archived') or kind in ('pdf','artefato') and n.get('archived')):
        raise RuntimeError('Item já está oculto por uma hierarquia arquivada. Restaure o pai para arquivá-lo individualmente.')
    if archived and not row.get('archived'):
        row['archived']=True;row['archived_at']=stamp()
    elif not archived and row.get('archived'):
        row['archived']=False;row['restored_at']=stamp()
    store(root,data)
    print(json.dumps({'status':'complete','tipo':kind,'id':item_id,'archived':bool(row.get('archived')),
                      'hidden_by_parent':bool(kind!='disciplina' and c.get('archived') or kind in ('pdf','artefato') and n.get('archived')),'remote_modified':False,'files_removed':False},ensure_ascii=False,indent=2))


def stable_rows(rows):
    if not isinstance(rows,list) or any(not isinstance(r,dict) or not r.get('id') or not isinstance(r.get('title'),str) for r in rows):
        raise RuntimeError('Listagem remota incompleta; prévia de exclusão não pode ser confiável.')
    values=[{'id':full_id(r['id']),'title':r['title']} for r in rows]
    if len({r['id'] for r in values})!=len(values):raise RuntimeError('Listagem contém IDs duplicados.')
    return sorted(values,key=lambda r:r['id'])


def source_rows(nid):return stable_rows(api('source','list','--notebook',nid)['sources'])


def drive_raw(service,fid):
    row=service.files().get(fileId=fid,fields='id,name,mimeType,parents,trashed,sha256Checksum,size').execute(num_retries=2)
    if row.get('id')!=fid:raise RuntimeError('Drive retornou ID diferente do solicitado.')
    return row


def other_drive_refs(data,fid,cid,nid,allowed_sha):
    refs=[]
    for c in data['collections']:
        for n in c.get('notebooks',[]):
            for sha,doc in n.get('documents',{}).items():
                link=doc.get('drive')
                if doc.get('status')=='deleted' or not isinstance(link,dict) or link.get('id')!=fid:continue
                if (c['id'],n['id'],sha)!=(cid,nid,allowed_sha):refs.append((c['id'],n['id'],sha))
    return refs


def assert_drive_delete_match(row,info):
    if row.get('mimeType')!='application/pdf' or row.get('parents')!=[info['folder_id']]:
        raise RuntimeError('Arquivo Drive mudou de pasta ou tipo. Exclusão interrompida.')
    if row.get('name')!=info['name']:
        raise RuntimeError('Nome do arquivo Drive mudou após a prévia. Exclusão interrompida.')
    if row.get('sha256Checksum') and row['sha256Checksum']!=info['sha256']:
        raise RuntimeError('Conteúdo do PDF Drive mudou após a prévia.')
    if row.get('size') is not None and int(row['size'])!=info['bytes']:
        raise RuntimeError('Tamanho do PDF Drive diverge do registro.')


def delete_drive_plan(data,cid,n,docs,credentials):
    if not docs:return []
    drive,service=get_drive(credentials)
    result=[]
    for sha,doc in sorted(docs,key=lambda pair:pair[0]):
        link=doc.get('drive')
        if doc.get('status')!='complete' or not isinstance(link,dict) or not link.get('id') or not link.get('folder_id'):
            raise RuntimeError('Documento integrado não está completo. Reconcile antes de excluir.')
        if other_drive_refs(data,link['id'],cid,n['id'],sha):
            raise RuntimeError('Um PDF está vinculado também a outro registro ativo. Não será excluído automaticamente.')
        row=drive_raw(service,link['id'])
        info={'id':link['id'],'name':row.get('name'),'folder_id':link['folder_id'],'sha256':sha,'bytes':doc['bytes']}
        assert_drive_delete_match(row,info)
        # Para arquivos já na lixeira, confirma o estado e nunca reconstrói bytes pelo nome.
        if not row.get('trashed'):
            drive_metadata_verified(drive,service,row,sha,doc['bytes'])
        info['already_trashed']=bool(row.get('trashed'))
        result.append(info)
    if len({r['id'] for r in result})!=len(result):raise RuntimeError('PDF Drive duplicado no plano; reconcilie referências.')
    return result


def plan_delete(data,args,kind,cid,nid,item_id):
    row,c,n=catalog_item(data,kind,cid,nid,item_id,True)
    if row.get('deleted') or c.get('deleted') or (n and n.get('deleted')):
        raise RuntimeError('Item já excluído do catálogo. Não haverá nova exclusão.')
    if n:ensure_no_unfinished(n)
    plan={'kind':'delete_item','item_kind':kind,'collection_id':cid,'notebook_id':nid,'item_id':item_id,
          'title':None,'sources':[],'artifacts':[],'drive_files':[],'retained_drive_folders':[],
          'retained_local_generations':[],'notes':[]}
    if kind=='disciplina':
        remote=unique(collections(),'id',cid)
        if not remote:raise RuntimeError('Disciplina não encontrada no NotebookLM.')
        if members(cid) or any(not x.get('deleted') for x in c['notebooks']):
            raise RuntimeError('Disciplina não está vazia. Mova ou exclua explicitamente cada notebook primeiro; não há cascata automática de disciplinas.')
        plan['title']=remote['name']
        if c.get('drive_folder_id'):plan['retained_drive_folders'].append(c['drive_folder_id'])
    elif kind=='notebook':
        remote=unique(members(cid),'id',nid)
        if not remote or all_memberships(nid)!={cid}:
            raise RuntimeError('Notebook precisa estar vinculado exclusivamente à disciplina informada. Nenhuma exclusão em notebooks compartilhados.')
        plan['title']=remote['title'];plan['sources']=source_rows(nid);plan['artifacts']=stable_rows(artifact_rows(nid))
        docs=[(sha,doc) for sha,doc in n.get('documents',{}).items() if doc.get('status')!='deleted']
        source_ids={x['id'] for x in plan['sources']}
        if any(doc.get('notebooklm_source_id') not in source_ids for _,doc in docs):
            raise RuntimeError('Documento ativo do catálogo não está entre as fontes remotas. Reconcile antes de excluir o notebook.')
        plan['drive_files']=delete_drive_plan(data,cid,n,docs,args.drive_credentials)
        folder=linked_notebook_folder(n)
        if folder:plan['retained_drive_folders'].append(folder)
        plan['retained_local_generations']=sorted(g['id'] for g in n.get('generations',[]))
        plan['notes'].append('Excluir notebook remove suas fontes e artefatos no NotebookLM. Exportações locais ficam como histórico inativo.')
    elif kind=='pdf':
        if not unique(members(cid),'id',nid) or all_memberships(nid)!={cid}:
            raise RuntimeError('Notebook não está vinculado exclusivamente à disciplina indicada; exclusão bloqueada.')
        remote=unique(source_rows(nid),'id',item_id)
        if not remote:raise RuntimeError('Fonte não encontrada no NotebookLM.')
        plan['title']=remote['title'];plan['sources']=[remote]
        docs=[(sha,doc) for sha,doc in n.get('documents',{}).items() if doc.get('notebooklm_source_id')==item_id and doc.get('status')!='deleted']
        if len(docs)>1:raise RuntimeError('Mais de um documento corresponde à fonte; reconcilie primeiro.')
        if docs:
            if row.get('drive_file_id') and row['drive_file_id']!=docs[0][1].get('drive',{}).get('id'):
                raise RuntimeError('Vínculo fonte/Drive diverge do catálogo.')
            plan['drive_files']=delete_drive_plan(data,cid,n,docs,args.drive_credentials)
        elif row.get('drive_file_id'):
            raise RuntimeError('Fonte com ID Drive mas sem documento vinculado. Reconcile antes de excluir.')
        else:plan['notes'].append('Fonte legada sem vínculo Drive comprovado; somente o NotebookLM será alterado.')
        plan['retained_local_generations']=sorted(g['id'] for g in n.get('generations',[]) if item_id in (g.get('source_ids') or [g.get('source_id')]))
        plan['notes'].append('Materiais e histórico já gerados não são excluídos por esta operação; podem perder referência ao PDF removido.')
    else:
        if not unique(members(cid),'id',nid) or all_memberships(nid)!={cid}:
            raise RuntimeError('Notebook não está vinculado exclusivamente à disciplina indicada.')
        remote=unique(artifact_rows(nid),'id',item_id)
        if not remote:raise RuntimeError('Artefato não encontrado no NotebookLM.')
        plan['title']=remote['title'];plan['artifacts']=[remote]
        plan['retained_local_generations']=sorted(g['id'] for g in n.get('generations',[]) if any(o.get('artifact_id')==item_id for o in g.get('outputs',{}).values()))
        plan['notes'].append('Artefato será removido do NotebookLM e ocultado do catálogo ativo. Exportações locais e progresso histórico não são apagados automaticamente.')
    if plan['retained_drive_folders']:
        plan['notes'].append('As pastas Drive são mantidas; somente PDFs vinculados a este catálogo vão para a lixeira. O escopo drive.file não garante visibilidade de todos os arquivos internos.')
    plan['notes'].append('A exclusão do NotebookLM pode ser irreversível. Não há exclusão definitiva de arquivos Drive, nem remoção de arquivos físicos locais neste comando.')
    return plan


def delete_token(plan):
    return hashlib.sha256(json.dumps(plan,sort_keys=True,ensure_ascii=False,separators=(',',':')).encode('utf-8')).hexdigest()[:20]


def native_delete_state(p):
    kind,cid,nid,item_id=(p[k] for k in ('item_kind','collection_id','notebook_id','item_id'))
    if kind=='disciplina':
        return unique(collections(),'id',item_id)
    if kind=='notebook':
        return unique(api('list')['notebooks'],'id',item_id)
    if kind=='pdf': return unique(source_rows(nid),'id',item_id)
    return unique(artifact_rows(nid),'id',item_id)


def delete_native(p):
    kind,cid,nid,item_id=(p[k] for k in ('item_kind','collection_id','notebook_id','item_id'))
    row=native_delete_state(p)
    if row is None:
        if kind=='notebook' and all_memberships(nid):raise RuntimeError('Notebook não listado, porém ainda associado; exclusão não confirmada.')
        return
    current=row.get('name' if kind=='disciplina' else 'title')
    if current!=p['title']:raise RuntimeError('O nome mudou após a prévia; exclusão bloqueada.')
    if kind=='disciplina' and members(cid):raise RuntimeError('Disciplina recebeu notebooks após a prévia; exclusão bloqueada.')
    if kind!='disciplina' and all_memberships(nid)!={cid}:
        raise RuntimeError('Vínculo NotebookLM mudou após a prévia; exclusão bloqueada.')
    if kind=='notebook' and (source_rows(nid)!=p['sources'] or stable_rows(artifact_rows(nid))!=p['artifacts']):
        raise RuntimeError('Notebook recebeu alterações nas fontes ou artefatos após a prévia. Nenhum notebook será excluído.')
    cmds={'disciplina':('collection','delete',cid,'--yes'), 'notebook':('delete','--notebook',nid,'--yes'),
          'pdf':('source','delete',item_id,'--notebook',nid,'--yes'), 'artefato':('artifact','delete',item_id,'--notebook',nid,'--yes')}
    try:api(*cmds[kind])
    except CLIError:pass
    for attempt in range(4):
        if native_delete_state(p) is None and (kind!='notebook' or not all_memberships(nid)):
            return
        if attempt<3:time.sleep(1)
    raise RuntimeError('Exclusão NotebookLM não confirmada. Repita somente a mesma operação com seu código de confirmação.')


def validate_before_trash(root,data,p,credentials):
    if not p['drive_files']:return
    drive,service=get_drive(credentials)
    for info in p['drive_files']:
        if other_drive_refs(data,info['id'],p['collection_id'],p['notebook_id'],info['sha256']):
            raise RuntimeError('Arquivo Drive recebeu um vínculo adicional. Exclusão interrompida.')
        row=drive_raw(service,info['id']);assert_drive_delete_match(row,info)
        if not row.get('trashed'):drive_metadata_verified(drive,service,row,info['sha256'],info['bytes'])


def trash_files(root,data,p,credentials):
    if not p['drive_files']:return
    _,service=get_drive(credentials)
    for info in p['drive_files']:
        row=drive_raw(service,info['id']);assert_drive_delete_match(row,info)
        if not row.get('trashed'):
            try:service.files().update(fileId=info['id'],body={'trashed':True},fields='id,trashed').execute(num_retries=0)
            except Exception:pass
            row=drive_raw(service,info['id']);assert_drive_delete_match(row,info)
        if not row.get('trashed'):
            raise RuntimeError('Arquivo Drive não confirmado na lixeira. Retome com o mesmo código de confirmação.')
        info['trash_status']='confirmed';store(root,data)


def deleted_stamp(row):
    row['deleted']=True;row['deleted_at']=stamp();row['archived']=True;row['available']=False


def mark_deleted_source(n,item):
    sid=item['id'];row=unique(n['sources'],'id',sid)
    if row is None:
        row={'id':sid,'title':item['title']};n['sources'].append(row)
    deleted_stamp(row);row['status']='deleted'
    for doc in n.get('documents',{}).values():
        if doc.get('notebooklm_source_id')==sid:
            deleted_stamp(doc);doc['status']='deleted'
    for generation in n.get('generations',[]):
        ids=generation.get('source_ids') or [generation.get('source_id')]
        if sid in ids:
            missing=generation.setdefault('deleted_source_ids',[])
            if sid not in missing:missing.append(sid)


def mark_deleted_artifact(n,item):
    aid=item['id'];state=n.setdefault('artifact_states',{}).setdefault(aid,{'id':aid,'title':item['title']});deleted_stamp(state)
    for generation in n.get('generations',[]):
        for output in generation.get('outputs',{}).values():
            if output.get('artifact_id')==aid:deleted_stamp(output)


def finish_delete(root,data,p):
    kind,cid,nid,item_id=(p[k] for k in ('item_kind','collection_id','notebook_id','item_id'))
    row,c,n=catalog_item(data,kind,cid,nid,item_id,True)
    if kind=='disciplina':deleted_stamp(c)
    elif kind=='notebook':
        deleted_stamp(n)
        for s in p['sources']:mark_deleted_source(n,s)
        for a in p['artifacts']:mark_deleted_artifact(n,a)
        # Preserve all prior locally-exported artifacts, but hide them from the active view.
        for g in n.get('generations',[]):
            for out in g.get('outputs',{}).values():deleted_stamp(out)
    elif kind=='pdf':mark_deleted_source(n,p['sources'][0])
    else:mark_deleted_artifact(n,p['artifacts'][0])
    p['status']='complete';p['completed_at']=stamp();data.setdefault('admin_history',[]).append(p);data.pop('pending_admin_operation',None);store(root,data)
    print(json.dumps({'status':'complete','tipo':kind,'id':item_id,'notebooklm_deleted':True,
                      'drive_files_trashed':[x['id'] for x in p['drive_files']],'retained_drive_folders':p['retained_drive_folders'],
                      'local_history_preserved':True,'local_files_removed':False},ensure_ascii=False,indent=2))


def admin_delete(root,data,args):
    kind,cid,nid,item_id=manage_identity(args)
    p=data.get('pending_admin_operation')
    identity=(kind,cid,nid,item_id)
    if p:
        if p.get('kind')!='delete_item' or tuple(p.get(k) for k in ('item_kind','collection_id','notebook_id','item_id'))!=identity:
            raise RuntimeError('Outra operação administrativa está pendente. Conclua antes de excluir.')
        if args.confirmar!=p.get('confirmation_token'):
            print(json.dumps({'status':'pending','impact':p,'codigo_confirmacao':p.get('confirmation_token'),'message':'A operação já foi iniciada. Para retomar, use o mesmo código.'},ensure_ascii=False,indent=2));return
        print('Retomando exclusão confirmada.',flush=True)
    else:
        previous=next((x for x in reversed(data.get('admin_history',[])) if x.get('kind')=='delete_item' and x.get('status')=='complete' and tuple(x.get(k) for k in ('item_kind','collection_id','notebook_id','item_id'))==identity),None)
        if previous and args.confirmar==previous.get('confirmation_token'):
            print(json.dumps({'status':'complete','tipo':kind,'id':item_id,'already_deleted':True,'new_mutation':False},ensure_ascii=False,indent=2));return
        p=plan_delete(data,args,kind,cid,nid,item_id)
        token=delete_token(p)
        if not args.confirmar:
            print(json.dumps({'status':'preview_only','impact':p,'codigo_confirmacao':token,'message':'Nenhuma exclusão realizada. Revise a prévia e repita o comando com --confirmar seguido do código.'},ensure_ascii=False,indent=2));return
        if args.confirmar!=token:
            raise RuntimeError('Código de confirmação inválido ou o impacto mudou. Gere nova prévia antes de excluir.')
        p['confirmation_token']=token;p['status']='pending';p['nlm_status']='pending';p['created_at']=stamp();data['pending_admin_operation']=p;store(root,data)
    # Confirma a disponibilidade de cada arquivo antes de remover a fonte no NotebookLM.
    validate_before_trash(root,data,p,args.drive_credentials)
    delete_native(p);p['nlm_status']='confirmed';store(root,data)
    trash_files(root,data,p,args.drive_credentials)
    finish_delete(root,data,p)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    sub = parser.add_subparsers(dest='action', required=True)
    def command(name, notebook=True):
        p = sub.add_parser(name)
        p.add_argument('--out', type=Path, default=Path('materiais'))
        c = p.add_mutually_exclusive_group(required=True)
        c.add_argument('--disciplina')
        c.add_argument('--collection-id')
        if notebook:
            n = p.add_mutually_exclusive_group(required=True)
            n.add_argument('--aula')
            n.add_argument('--notebook-id')
        return p
    command('disciplina', False)
    command('notebook')
    up = command('upload')
    up.add_argument('pdf', type=Path)
    up.add_argument('--permitir-homonimo', action='store_true')
    up.add_argument('--titulo', help='Nome opcional do PDF nos dois serviços. O arquivo local não é renomeado.')
    up.add_argument('--drive-credentials', type=Path, default=Path(__file__).resolve().parent / 'credentials.json', help='JSON OAuth Desktop local, nunca publicar.')
    command('fontes')
    gen = command('gerar')
    gen.add_argument('--tipos', nargs='+', choices=['quiz', 'flashcards', 'report'], required=True)
    gen.add_argument('--fonte', action='append', default=[], help='ID da fonte; repetir para selecionar várias. Sem opção usa todas as ready.')
    # As alterações administrativas exigem UUIDs completos para permitir retomada após mudança de nome.
    for kind in ('disciplina','notebook','pdf','artefato'):
        edit = sub.add_parser('renomear-'+kind)
        edit.add_argument('--out',type=Path,default=Path('materiais'))
        edit.add_argument('--collection-id',required=True)
        if kind != 'disciplina': edit.add_argument('--notebook-id',required=True)
        if kind in ('pdf','artefato'): edit.add_argument('--item-id',required=True,help='UUID completo da fonte ou do artefato.')
        edit.add_argument('--novo-nome',required=True)
        edit.add_argument('--drive-credentials',type=Path,default=Path(__file__).resolve().parent/'credentials.json')
    mv = sub.add_parser('mover-notebook',help='Mover notebook existente entre disciplinas, preservando IDs e histórico.')
    mv.add_argument('--out',type=Path,default=Path('materiais'))
    mv.add_argument('--collection-id',required=True,help='UUID completo da disciplina de origem.')
    mv.add_argument('--destino-collection-id',required=True,help='UUID completo da disciplina de destino.')
    mv.add_argument('--notebook-id',required=True)
    mv.add_argument('--drive-credentials',type=Path,default=Path(__file__).resolve().parent/'credentials.json')
    for action in ('arquivar','restaurar','excluir'):
        manage=sub.add_parser(action)
        manage.add_argument('--out',type=Path,default=Path('materiais'))
        manage.add_argument('--tipo',choices=['disciplina','notebook','pdf','artefato'],required=True)
        manage.add_argument('--collection-id',required=True)
        manage.add_argument('--notebook-id')
        manage.add_argument('--item-id')
        if action=='excluir':
            manage.add_argument('--confirmar',help='Código gerado pela prévia sem --confirmar; nunca use um código de outro item.')
            manage.add_argument('--drive-credentials',type=Path,default=Path(__file__).resolve().parent/'credentials.json')
    local_catalog=sub.add_parser('catalogo',help='Inspecionar catálogo local com arquivados e excluídos.')
    local_catalog.add_argument('--out',type=Path,default=Path('materiais'))
    ops = sub.add_parser('operacoes')
    ops.add_argument('--out',type=Path,default=Path('materiais'))
    artifacts = command('artefatos')
    args = parser.parse_args()
    try:
        root = args.out.expanduser().resolve()
        data = load_catalog(root)
        if args.action == 'operacoes':
            print(json.dumps({'pendente': data.get('pending_admin_operation'), 'historico':data.get('admin_history',[])},ensure_ascii=False,indent=2))
            return 0
        if args.action=='catalogo':
            print(json.dumps(data,ensure_ascii=False,indent=2));return 0
        if args.action in ('arquivar','restaurar'):
            archive_item(root,data,args);return 0
        if args.action=='excluir':
            admin_delete(root,data,args);return 0
        if args.action == 'mover-notebook':
            admin_move(root,data,args)
            return 0
        if args.action.startswith('renomear-'):
            admin_rename(root,data,args)
            return 0
        if data.get('pending_admin_operation'):
            raise RuntimeError('Existe operação administrativa pendente. Execute operacoes e conclua a mesma operação antes de mudar outros dados.')
        if args.action in ('disciplina', 'notebook'):
            c = ensure_collection(args.disciplina, args.collection_id)
        else:
            c = unique(collections(), 'id' if args.collection_id else 'name', args.collection_id or args.disciplina)
            if not c:
                raise RuntimeError('Coleção não encontrada; crie-a primeiro com disciplina.')
        c_local=register(data, c)
        if c_local.get('deleted') or (c_local.get('archived') and args.action not in ('fontes','artefatos')):
            raise RuntimeError('Disciplina arquivada ou excluída. Restaure o item arquivado para operações ativas.')
        store(root, data)
        if args.action == 'disciplina':
            print(f"Coleção: {c['name']} ({c['id']})")
            return 0
        if args.action == 'notebook':
            remote = ensure_notebook(c['id'], args.aula, args.notebook_id)
        else:
            remote = unique(members(c['id']), 'id' if args.notebook_id else 'title', args.notebook_id or args.aula)
            if not remote:
                raise RuntimeError('Notebook não encontrado nessa coleção; use notebook primeiro.')
        n = register(data, c, remote)
        if n.get('deleted') or (n.get('archived') and args.action not in ('fontes','artefatos')):
            raise RuntimeError('Notebook arquivado ou excluído. Restaure o item arquivado para operações ativas.')
        store(root, data)
        if args.action == 'upload':
            upload_both(root, data, c, n, args.pdf, args.drive_credentials, args.permitir_homonimo, args.titulo)
        elif args.action == 'artefatos':
            rows=artifact_rows(n['id'])
            for row in rows:
                state=n.get('artifact_states',{}).get(row['id'],{})
                row.update(archived=bool(state.get('archived')),deleted=bool(state.get('deleted')))
            print(json.dumps(rows,ensure_ascii=False,indent=2))
        elif args.action == 'gerar':
            generate_selected(root, data, c, n, list(dict.fromkeys(args.tipos)), args.fonte)
        else:
            refresh_sources(n)
            store(root, data)
            print(json.dumps(n if args.action == 'notebook' else n['sources'], ensure_ascii=False, indent=2))
    except (Exception, KeyboardInterrupt) as exc:
        if type(exc).__name__ in ('HttpError', 'RefreshError', 'OAuth2Error', 'AccessDeniedError'):
            status = getattr(getattr(exc, 'resp', None), 'status', '?')
            print(f'Interrompido: falha Google Drive/OAuth ({type(exc).__name__}, HTTP {status}). Verifique acesso e catálogo antes de repetir.', file=sys.stderr)
        else:
            print(f'Interrompido: {exc}', file=sys.stderr)
        return 1
    return 0


if __name__ == '__main__':
    sys.exit(main())

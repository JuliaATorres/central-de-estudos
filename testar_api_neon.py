"""Homologação HTTP de leitura da API v0.2 com Neon real, sem gerar conteúdo.

Usa TestClient ASGI, banco em modo read-only, credencial oculta e token efêmero.
Nenhuma chamada ao Drive ou NotebookLM; não inicia servidor público.
"""
import argparse
import getpass
import json
import secrets
import tempfile
import warnings
from pathlib import Path

from backend_estudos_v02 import Settings, create_app
from fila_neon import QueueStorage
from importar_neon import validate_destination
from persistencia_neon import StorageError, catalog_paths
from fastapi.testclient import TestClient


class ReadOnlyStorage(QueueStorage):
    def _connect(self):
        conn = super()._connect()
        conn.read_only = True
        return conn


def require(condition, message):
    if not condition:
        raise StorageError(message)


def no_remote_mutation(*args, **kwargs):
    raise StorageError('Teste somente leitura: motor externo desabilitado.')


def run(storage):
    before = storage.catalog()
    require(before is not None, 'Banco ainda não inicializado.')
    revision, catalog = before
    paths = catalog_paths(catalog)
    jobs_before = storage.jobs(100)
    with tempfile.TemporaryDirectory(prefix='central-api-readonly-') as folder:
        settings = Settings(Path(__file__).resolve().parent/'motor_estudos_neon.py',
                            Path(folder), secrets.token_urlsafe(32))
        headers = {'Authorization': 'Bearer '+settings.token}
        app = create_app(settings, storage, no_remote_mutation)
        with TestClient(app) as client:
            health = client.get('/health')
            require(health.status_code == 200 and health.json()['mode'] == 'neon', 'Health falhou.')
            require(client.get('/catalogo').status_code == 401, 'Acesso sem token não bloqueado.')
            require(client.get('/catalogo', headers={'Authorization':'Bearer invalido'}).status_code == 401,
                    'Acesso com token inválido não bloqueado.')
            all_response = client.get('/catalogo?incluir_inativos=true', headers=headers)
            active_response = client.get('/catalogo', headers=headers)
            jobs_response = client.get('/jobs', headers=headers)
            operations = client.get('/operacoes', headers=headers)
            require(all(x.status_code == 200 for x in (all_response,active_response,jobs_response,operations)),
                    'Falha ao consultar catálogo/jobs/operações.')
            collections = all_response.json()['collections']
            active = active_response.json()['collections']
            require(len(collections) == len(catalog['collections']), 'Contagem de disciplinas divergente.')
            total_notebooks = sum(len(c['notebooks']) for c in collections)
            require(total_notebooks == sum(len(c['notebooks']) for c in catalog['collections']),
                    'Contagem de notebooks divergente.')
            require(len(jobs_response.json()) == len(jobs_before), 'Contagem de jobs divergente.')
            require(operations.json()['pendente'] == catalog.get('pending_admin_operation'),
                    'Operações administrativas divergentes.')
            verified_paths = {}
            for path in sorted(paths):
                payload = storage.file(path)
                require(payload is not None, 'Arquivo referenciado ausente.')
                verified_paths[path] = payload
            active_exports = set()
            for c in active:
                for n in c['notebooks']:
                    for g in n['generations']:
                        for kind, out in g['outputs'].items():
                            endpoint = f"/conteudo/{c['id']}/{n['id']}/{g['id']}/{kind}"
                            result = client.get(endpoint, headers=headers)
                            require(result.status_code == 200 and result.content == verified_paths[out['file']],
                                    'Conteúdo HTTP diferente do arquivo confirmado no Neon.')
                            require('no-store' in result.headers.get('cache-control',''),
                                    'Arquivo sem proteção de cache.')
                            require(client.get(endpoint).status_code == 401, 'Conteúdo sem token acessível.')
                            active_exports.add(endpoint)
            inactive_checked = 0
            for c in collections:
                for n in c['notebooks']:
                    for g in n['generations']:
                        for kind in g['outputs']:
                            endpoint = f"/conteudo/{c['id']}/{n['id']}/{g['id']}/{kind}"
                            if endpoint not in active_exports:
                                require(client.get(endpoint, headers=headers).status_code == 404,
                                        'Conteúdo inativo deveria estar oculto.')
                                inactive_checked += 1
        # Novo app, nova fila e nova conexão; catálogo permanece no Neon.
        with TestClient(create_app(settings, storage, no_remote_mutation)) as client:
            restored = client.get('/catalogo?incluir_inativos=true', headers=headers)
            require(restored.status_code == 200 and restored.json() == all_response.json(),
                    'Catálogo divergente após reiniciar a API.')
    require(storage.catalog() == before and storage.jobs(100) == jobs_before,
            'Estado alterado durante o teste; confira concorrência e não repita mutações.')
    return {'status':'ok', 'api_version':health.json()['api_version'], 'revision':revision,
            'disciplines':len(collections), 'notebooks':total_notebooks,
            'jobs':len(jobs_before), 'files_hash_verified':len(verified_paths),
            'active_contents_http_ok':len(active_exports), 'inactive_contents_blocked':inactive_checked,
            'auth_ok':True, 'restart_ok':True, 'read_only':True, 'remote_calls':False}


def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument('--expected-host', required=True, help='hostname direto sem credenciais')
    args = p.parse_args()
    try:
        with warnings.catch_warnings():
            warnings.simplefilter('error', getpass.GetPassWarning)
            dsn = getpass.getpass('Cole a URL direta do Neon (entrada oculta): ').strip()
        from psycopg.conninfo import conninfo_to_dict
        validate_destination(conninfo_to_dict(dsn), args.expected_host)
        result = run(ReadOnlyStorage(dsn))
        print(json.dumps(result, ensure_ascii=False, indent=2))
        return 0
    except StorageError as exc:
        print(f'Interrompido: {exc}')
    except Exception as exc:
        print(f'Interrompido ({type(exc).__name__}). Nenhuma credencial ou conteúdo exibido.')
    return 1


if __name__ == '__main__':
    raise SystemExit(main())

"""Inspecionar/importar backup schema 3. Padrão: somente dry-run local."""
import argparse
import json
from pathlib import Path
from persistencia_neon import NeonStorage, StorageError, read_snapshot


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--materiais', type=Path, required=True)
    parser.add_argument('--jobs', type=Path, required=True)
    parser.add_argument('--apply', action='store_true', help='Importa uma única vez para o banco vazio indicado por DATABASE_URL.')
    parser.add_argument('--servidor-parado', action='store_true', help='Confirma que todos os motores e servidores foram encerrados antes da leitura.')
    args = parser.parse_args()
    if not args.servidor_parado:
        parser.error('Encerre o servidor e o motor e informe --servidor-parado após confirmar.')
    try:
        catalog, files, jobs = read_snapshot(args.materiais, args.jobs)
        summary = {
            'disciplinas_incluindo_inativas': len(catalog['collections']),
            'notebooks_incluindo_inativos': sum(len(c['notebooks']) for c in catalog['collections']),
            'materiais': len(files),
            'bytes': sum(map(len, files.values())),
            'jobs': len(jobs),
            'operacao_administrativa_pendente': bool(catalog.get('pending_admin_operation')),
        }
        if not args.apply:
            print(json.dumps({'status': 'dry_run', **summary}, ensure_ascii=False, indent=2))
            return 0
        storage = NeonStorage()
        result = storage.import_snapshot(catalog, files, jobs)
        print(json.dumps({'status': 'importado', **summary, **result}, ensure_ascii=False, indent=2))
        return 0
    except StorageError as exc:
        print(f'Interrompido: {exc}')
    except Exception as exc:
        # Um erro de rede/driver pode conter DATABASE_URL. Nunca mostrá-lo.
        print(f'Interrompido ({type(exc).__name__}). Confira o estado do banco antes de repetir. Nenhum segredo foi exibido.')
    return 1


if __name__ == '__main__':
    raise SystemExit(main())

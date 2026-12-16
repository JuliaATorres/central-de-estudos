"""Inspecionar/importar backup schema 3. Padrão: somente dry-run local."""
import argparse
import getpass
import json
import warnings
from pathlib import Path
from persistencia_neon import StorageError, read_snapshot
from fila_neon import QueueStorage


def validate_destination(info, expected_host):
    """A conexão deve apontar para o host direto e banco escolhidos."""
    if (info.get('host', '').lower() != expected_host.lower()
            or info.get('dbname') != 'neondb'
            or info.get('hostaddr') or info.get('service')
            or info.get('sslmode') not in {'require', 'verify-ca', 'verify-full'}
            or '-pooler.' in info.get('host', '')):
        raise StorageError('Destino diferente do host direto esperado, banco incorreto ou TLS ausente. Nenhuma escrita efetuada.')


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--materiais', type=Path, required=True)
    parser.add_argument('--jobs', type=Path, required=True)
    parser.add_argument('--apply', action='store_true', help='Importa uma única vez; solicita credencial em entrada oculta.')
    parser.add_argument('--expected-host', help='Hostname direto do endpoint de destino, sem senha. Obrigatório com --apply.')
    parser.add_argument('--servidor-parado', action='store_true', help='Confirma que todos os motores e servidores foram encerrados antes da leitura.')
    args = parser.parse_args()
    if not args.servidor_parado:
        parser.error('Encerre o servidor e o motor e informe --servidor-parado após confirmar.')
    if args.apply and not args.expected_host:
        parser.error('--apply requer --expected-host (hostname direto sem credenciais).')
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
        if summary['operacao_administrativa_pendente']:
            raise StorageError('Reconcilie a operação administrativa antes da importação.')
        print(json.dumps({'status': 'preview', **summary}, ensure_ascii=False, indent=2))
        print('Destino esperado:', args.expected_host, '/ neondb')
        if input('Para confirmar a importação deste backup, digite IMPORTAR: ').strip() != 'IMPORTAR':
            print('Cancelado. Nenhuma escrita efetuada.')
            return 1
        with warnings.catch_warnings():
            warnings.simplefilter('error', getpass.GetPassWarning)
            dsn = getpass.getpass('Cole a URL de conexão direta do destino (entrada oculta): ').strip()
        from psycopg.conninfo import conninfo_to_dict
        validate_destination(conninfo_to_dict(dsn), args.expected_host)
        storage = QueueStorage(dsn)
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

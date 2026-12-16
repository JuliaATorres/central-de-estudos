"""Manutenção administrativa: marcar job abandonado, SEM repetir ou reconhecer.
O operador deve primeiro encerrar todas as instâncias e seus subprocessos.
"""
import argparse
import json
from uuid import UUID

from fila_neon import QueueStorage, public


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('job_id', type=UUID)
    parser.add_argument('--confirmar-executor-encerrado', action='store_true', required=True)
    args = parser.parse_args()
    try:
        job = QueueStorage().recover_abandoned(str(args.job_id), confirm_executor_stopped=args.confirmar_executor_encerrado)
        print(json.dumps(public(job), ensure_ascii=False, indent=2))
        print('Reconcilie NotebookLM/Drive/journal antes de reconhecer a interrupção pela API.')
        return 0
    except Exception:
        print('Não foi possível confirmar a recuperação. Consulte o estado antes de repetir, sem expor credenciais.')
        return 1


if __name__ == '__main__':
    raise SystemExit(main())

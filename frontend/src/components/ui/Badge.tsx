import { HTMLAttributes } from 'react';
import { cn } from '../../utils/helpers';

export interface BadgeProps extends HTMLAttributes<HTMLSpanElement> {
  variant?: 'primary' | 'success' | 'warning' | 'danger' | 'info' | 'default';
  size?: 'sm' | 'md';
}

export const Badge = ({ className, variant = 'default', size = 'md', children, ...props }: BadgeProps) => {
  const baseStyles = 'inline-flex items-center rounded-full font-medium';
  
  const variants = {
    primary: 'bg-rosa-suave text-primary',
    success: 'bg-green-100 text-green-700',
    warning: 'bg-yellow-100 text-yellow-700',
    danger: 'bg-red-100 text-red-700',
    info: 'bg-blue-100 text-blue-700',
    default: 'bg-gray-100 text-gray-700',
  };
  
  const sizes = {
    sm: 'px-2 py-0.5 text-xs',
    md: 'px-2.5 py-0.5 text-xs',
  };

  return (
    <span className={cn(baseStyles, variants[variant], sizes[size], className)} {...props}>
      {children}
    </span>
  );
};

export interface StatusBadgeProps {
  status: string;
  type: 'job' | 'source' | 'operation';
}

export const StatusBadge = ({ status, type }: StatusBadgeProps) => {
  const getVariant = (status: string, type: string) => {
    if (type === 'job') {
      switch (status) {
        case 'completed': return 'success';
        case 'running': return 'info';
        case 'queued': return 'warning';
        case 'failed': return 'danger';
        case 'interrupted': return 'default';
        default: return 'default';
      }
    }
    if (type === 'source') {
      switch (status) {
        case 'ready': return 'success';
        case 'processing': return 'info';
        case 'failed': return 'danger';
        case 'deleted': return 'danger';
        case 'archived': return 'default';
        default: return 'default';
      }
    }
    if (type === 'operation') {
      switch (status) {
        case 'complete': return 'success';
        case 'nlm_confirmed': return 'info';
        case 'drive_confirmed': return 'warning';
        case 'pending': return 'warning';
        case 'failed': return 'danger';
        default: return 'default';
      }
    }
    return 'default';
  };

  const getLabel = (status: string) => {
    const labels: Record<string, string> = {
      queued: 'Na fila',
      running: 'Executando',
      completed: 'Concluído',
      failed: 'Falhou',
      interrupted: 'Interrompido',
      ready: 'Pronto',
      processing: 'Processando',
      unknown: 'Desconhecido',
      deleted: 'Excluído',
      archived: 'Arquivado',
      pending: 'Pendente',
      drive_confirmed: 'Drive confirmado',
      nlm_confirmed: 'NLM confirmado',
      complete: 'Concluído',
    };
    return labels[status] || status;
  };

  return <Badge variant={getVariant(status, type)}>{getLabel(status)}</Badge>;
};
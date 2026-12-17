import { useEffect, useState } from 'react';
import { RefreshCw, AlertCircle, CheckCircle, XCircle, Loader2, ChevronRight } from 'lucide-react';
import { useStore } from '@/store';
import { api } from '@/utils/api';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Modal } from '@/components/ui/Modal';
import { Badge } from '@/components/ui/Badge';
import { formatRelativeTime, getJobStatusLabel, generateIdempotencyKey } from '@/utils/helpers';
import { cn } from '@/utils/helpers';
import { JobResponse } from '@/types';
import toast from 'react-hot-toast';

const operationLabels: Record<string, string> = {
  criar_disciplina: 'Criar disciplina',
  criar_notebook: 'Criar notebook',
  consultar_fontes: 'Consultar fontes',
  consultar_artefatos: 'Consultar artefatos',
  upload: 'Upload PDF',
  gerar: 'Gerar materiais',
  renomear: 'Renomear',
  mover: 'Mover notebook',
  arquivar: 'Arquivar',
  restaurar: 'Restaurar',
  exclusao_previa: 'Prévia de exclusão',
  exclusao_confirmada: 'Confirmar exclusão',
};

export function Operacoes() {
  const { jobs, isLoadingJobs, fetchJobs, pollJob } = useStore();
  const [selectedJob, setSelectedJob] = useState<JobResponse | null>(null);
  const [showDetail, setShowDetail] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  useEffect(() => {
    fetchJobs();
  }, [fetchJobs]);

  const handleRefresh = async () => {
    setRefreshing(true);
    await fetchJobs();
    setRefreshing(false);
  };

  const handleAcknowledge = async (jobId: string) => {
    try {
      const key = generateIdempotencyKey('reconhecer_interrupcao', { job_id: jobId });
      await api.acknowledgeJob(jobId);
      toast.success('Interrupção reconhecida');
      fetchJobs();
    } catch (error) {
      toast.error('Erro ao reconhecer');
      console.error(error);
    }
  };

  const handlePoll = async (job: JobResponse) => {
    const result = await pollJob(job.id);
    if (result) {
      setSelectedJob(result);
    }
  };

  const statusConfig = {
    queued: { icon: Loader2, color: 'text-yellow-600', bg: 'bg-yellow-100' },
    running: { icon: Loader2, color: 'text-blue-600 animate-spin', bg: 'bg-blue-100' },
    completed: { icon: CheckCircle, color: 'text-green-600', bg: 'bg-green-100' },
    failed: { icon: XCircle, color: 'text-red-600', bg: 'bg-red-100' },
    interrupted: { icon: AlertCircle, color: 'text-gray-600', bg: 'bg-gray-100' },
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-text">Operações</h1>
          <p className="text-gray-500 mt-1">Acompanhe o status das suas tarefas</p>
        </div>
        <Button variant="outline" onClick={handleRefresh} loading={refreshing}>
          <RefreshCw size={20} />
          Atualizar
        </Button>
      </div>

      {/* Jobs List */}
      {isLoadingJobs ? (
        <div className="space-y-3">
          {[1, 2, 3, 4, 5].map(i => (
            <Card key={i} padding="md" className="animate-pulse">
              <div className="h-6 bg-rosa-suave rounded w-1/3 mb-2" />
              <div className="h-4 bg-rosa-suave rounded w-1/2" />
            </Card>
          ))}
        </div>
      ) : jobs.length > 0 ? (
        <div className="space-y-3">
          {jobs.map((job) => {
            const config = statusConfig[job.status as keyof typeof statusConfig] || statusConfig.queued;
            const Icon = config.icon;
            
            return (
              <Card key={job.id} variant="hover" padding="md" onClick={() => { setSelectedJob(job); setShowDetail(true); }}>
                <div className="flex items-center gap-4">
                  <div className={cn('w-10 h-10 rounded-xl flex items-center justify-center', config.bg)}>
                    <Icon size={20} className={config.color} />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 mb-1">
                      <span className="font-medium text-text truncate">
                        {operationLabels[job.operation] || job.operation}
                      </span>
                      <Badge 
                        variant={job.status === 'completed' ? 'success' : job.status === 'running' ? 'info' : job.status === 'queued' ? 'warning' : job.status === 'failed' ? 'danger' : 'default'}
                        size="sm"
                      >
                        {getJobStatusLabel(job.status)}
                      </Badge>
                    </div>
                    <p className="text-sm text-gray-500 truncate">
                      {job.result && typeof job.result === 'object' && 'name' in job.result 
                        ? (job.result as any).name 
                        : job.error?.message || 'Processando...'}
                    </p>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="text-xs text-gray-400 whitespace-nowrap">{formatRelativeTime(job.created_at)}</span>
                    {job.status === 'running' || job.status === 'queued' ? (
                      <Button variant="ghost" size="sm" onClick={(e) => { e.stopPropagation(); handlePoll(job); }}>
                        <Loader2 size={16} className="animate-spin" />
                      </Button>
                    ) : job.status === 'interrupted' ? (
                      <Button variant="ghost" size="sm" onClick={(e) => { e.stopPropagation(); handleAcknowledge(job.id); }}>
                        Reconhecer
                      </Button>
                    ) : (
                      <ChevronRight size={20} className="text-gray-400" />
                    )}
                  </div>
                </div>
              </Card>
            );
          })}
        </div>
      ) : (
        <Card variant="default" padding="lg" className="text-center">
          <RefreshCw size={48} className="mx-auto text-gray-300 mb-4" />
          <h3 className="text-lg font-medium text-text mb-2">Nenhuma operação</h3>
          <p className="text-gray-500">As operações aparecerão aqui conforme você criar disciplinas, enviar PDFs ou gerar materiais</p>
        </Card>
      )}

      {/* Job Detail Modal */}
      <Modal
        isOpen={showDetail}
        onClose={() => { setShowDetail(false); setSelectedJob(null); }}
        title="Detalhes da operação"
        size="md"
      >
        {selectedJob && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-4">
              <div>
                <p className="text-sm text-gray-500">ID</p>
                <p className="font-mono text-sm text-text break-all">{selectedJob.id}</p>
              </div>
              <div>
                <p className="text-sm text-gray-500">Operação</p>
                <p className="font-medium text-text">{operationLabels[selectedJob.operation] || selectedJob.operation}</p>
              </div>
              <div>
                <p className="text-sm text-gray-500">Status</p>
                <Badge variant={selectedJob.status === 'completed' ? 'success' : selectedJob.status === 'running' ? 'info' : selectedJob.status === 'queued' ? 'warning' : selectedJob.status === 'failed' ? 'danger' : 'default'}>
                  {getJobStatusLabel(selectedJob.status)}
                </Badge>
              </div>
              <div>
                <p className="text-sm text-gray-500">Criado em</p>
                <p className="text-text">{new Date(selectedJob.created_at).toLocaleString('pt-BR')}</p>
              </div>
              {selectedJob.started_at && (
                <div>
                  <p className="text-sm text-gray-500">Iniciado em</p>
                  <p className="text-text">{new Date(selectedJob.started_at).toLocaleString('pt-BR')}</p>
                </div>
              )}
              {selectedJob.finished_at && (
                <div>
                  <p className="text-sm text-gray-500">Finalizado em</p>
                  <p className="text-text">{new Date(selectedJob.finished_at).toLocaleString('pt-BR')}</p>
                </div>
              )}
            </div>

            {selectedJob.error && (
              <div className="p-4 rounded-xl bg-red-50 border border-red-200">
                <div className="flex items-center gap-2 mb-2">
                  <AlertCircle size={20} className="text-red-600" />
                  <span className="font-medium text-red-700">Erro</span>
                </div>
                <p className="text-red-700">{selectedJob.error.message}</p>
                {selectedJob.error.exit_code !== undefined && (
                  <p className="text-sm text-red-600 mt-1">Código de saída: {selectedJob.error.exit_code}</p>
                )}
                {selectedJob.error.code && (
                  <p className="text-sm text-red-600 mt-1">Código: {selectedJob.error.code}</p>
                )}
              </div>
            )}

            {selectedJob.result && (
              <div className="p-4 rounded-xl bg-green-50 border border-green-200">
                <div className="flex items-center gap-2 mb-2">
                  <CheckCircle size={20} className="text-green-600" />
                  <span className="font-medium text-green-700">Resultado</span>
                </div>
                <pre className="text-sm text-green-800 bg-green-100 p-3 rounded-lg overflow-auto max-h-40">
                  {JSON.stringify(selectedJob.result, null, 2)}
                </pre>
              </div>
            )}

            <div className="flex justify-end gap-3 pt-4 border-t border-rosa-suave">
              <Button variant="secondary" onClick={() => { setShowDetail(false); setSelectedJob(null); }}>
                Fechar
              </Button>
              {selectedJob.status === 'running' || selectedJob.status === 'queued' ? (
                <Button onClick={() => handlePoll(selectedJob!)}>
                  <Loader2 size={16} /> Atualizar
                </Button>
              ) : selectedJob.status === 'interrupted' ? (
                <Button variant="danger" onClick={() => handleAcknowledge(selectedJob!.id)}>
                  Reconhecer interrupção
                </Button>
              ) : null}
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
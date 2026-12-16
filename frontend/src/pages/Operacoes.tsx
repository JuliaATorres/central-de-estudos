import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { RefreshCw, AlertTriangle, CheckCircle, XCircle, Clock, Loader2, RotateCcw, Eye, Trash2, Archive, Undo2, Edit } from 'lucide-react';
import { Card, CardHeader, CardTitle, CardContent, CardFooter } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { Badge } from '../components/ui/Badge';
import { Modal } from '../components/ui/Modal';
import { Input } from '../components/ui/Input';
import { useStore } from '../store';
import { api } from '../utils/api';
import type { JobResponse, AdminOperation, AdminOperationStatus } from '../types';
import { formatShortDate, formatRelativeTime } from '../types';
import toast from 'react-hot-toast';

export function Operacoes() {
  const { fetchJobs, fetchOperations, jobs, operations } = useStore();
  const navigate = useNavigate();
  const [selectedJob, setSelectedJob] = useState<JobResponse | null>(null);
  const [showAcknowledge, setShowAcknowledge] = useState(false);
  const [acknowledgeCode, setAcknowledgeCode] = useState('');
  const [refreshing, setRefreshing] = useState(false);

  useEffect(() => {
    fetchJobs();
    fetchOperations();
  }, [fetchJobs, fetchOperations]);

  const handleRefresh = async () => {
    setRefreshing(true);
    try {
      await fetchJobs();
      await fetchOperations();
      toast.success('Atualizado');
    } catch {
      toast.error('Erro ao atualizar');
    } finally {
      setRefreshing(false);
    }
  };

  const handleAcknowledge = async (jobId: string) => {
    try {
      await api.acknowledgeJob(jobId);
      toast.success('Interrupção reconhecida');
      setShowAcknowledge(false);
      fetchJobs();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Erro ao reconhecer');
    }
  };

  const handleRetry = async () => {
    // In a real app, we'd resubmit with the same idempotency key
    toast('Funcionalidade de repetição em desenvolvimento');
  };

  const pendingJob = jobs.find((j) => j.status === 'queued' || j.status === 'running');
  const interruptedJobs = jobs.filter((j) => j.status === 'interrupted');
  const completedJobs = jobs.filter((j) => j.status === 'completed').slice(0, 10);
  const failedJobs = jobs.filter((j) => j.status === 'failed').slice(0, 10);

  return (
    <div className="space-y-6 animate-in">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-text">Operações</h1>
          <p className="text-gray-500">Acompanhe o status de uploads, gerações e operações administrativas</p>
        </div>
        <Button variant="outline" onClick={handleRefresh} loading={refreshing}>
          <RefreshCw className={`h-4 w-4 ${refreshing && 'animate-spin'}`} />
          Atualizar
        </Button>
      </div>

      {/* Pending Operation Alert */}
      {operations.pending && (
        <Card className="border-primary/50 bg-primary/5">
          <CardContent className="p-4">
            <div className="flex items-center gap-4">
              <div className="w-10 h-10 rounded-xl bg-primary/10 flex items-center justify-center flex-shrink-0">
                <Clock className="h-5 w-5 text-primary" />
              </div>
              <div className="flex-1">
                <p className="font-medium text-text">Operação administrativa pendente</p>
                <p className="text-sm text-gray-500">
                  {operations.pending.kind.replace('_', ' ')} - {operations.pending.new_title || operations.pending.item_id}
                </p>
              </div>
              <Badge variant="warning">{operations.pending.status}</Badge>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Interrupted Jobs Alert */}
      {interruptedJobs.length > 0 && (
        <Card className="border-red-200 bg-red-50">
          <CardContent className="p-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-4">
                <div className="w-10 h-10 rounded-xl bg-red-100 flex items-center justify-center flex-shrink-0">
                  <AlertTriangle className="h-5 w-5 text-red-600" />
                </div>
                <div>
                  <p className="font-medium text-text">{interruptedJobs.length} operação{interruptedJobs.length !== 1 ? 's' : ''} interrompida{interruptedJobs.length !== 1 ? 's' : ''}</p>
                  <p className="text-sm text-gray-500">Reconheça para liberar a fila</p>
                </div>
              </div>
              {interruptedJobs.length === 1 && (
                <Button variant="outline" size="sm" onClick={() => { setSelectedJob(interruptedJobs[0]); setShowAcknowledge(true); }}>
                  Reconhecer
                </Button>
              )}
            </div>
          </CardContent>
        </Card>
      )}

      {/* Active Job */}
      {pendingJob && (
        <Card className="border-primary/50 bg-primary/5">
          <CardHeader>
            <div className="flex items-center justify-between">
              <CardTitle>Processando agora</CardTitle>
              <Badge variant="warning">{pendingJob.status === 'running' ? 'Executando' : 'Na fila'}</Badge>
            </div>
          </CardHeader>
          <CardContent>
            <div className="flex items-center justify-between">
              <div>
                <p className="font-medium text-text">{pendingJob.operation}</p>
                <p className="text-sm text-gray-500">Iniciado em {formatShortDate(pendingJob.started_at || pendingJob.created_at)}</p>
              </div>
              <div className="w-48 h-2 bg-rosa-suave rounded-full overflow-hidden">
                <div
                  className="h-full bg-primary animate-pulse"
                  style={{ width: pendingJob.status === 'running' ? '60%' : '10%' }}
                />
              </div>
            </div>
          </CardContent>
          <CardFooter>
            <Button variant="outline" size="sm" onClick={() => navigate('/operacoes')}>
              Ver detalhes
            </Button>
          </CardFooter>
        </Card>
      )}

      {/* Tabs */}
      <div className="space-y-6">
        <JobSection
          title="Concluídas"
          count={completedJobs.length}
          jobs={completedJobs}
          emptyMessage="Nenhuma operação concluída recentemente"
          showStatus={false}
        />
        <JobSection
          title="Falhas"
          count={failedJobs.length}
          jobs={failedJobs}
          emptyMessage="Nenhuma falha recente"
          showRetry={true}
          onRetry={handleRetry}
        />
        <JobSection
          title="Todas as Operações"
          count={jobs.length}
          jobs={jobs.slice(0, 20)}
          emptyMessage="Nenhuma operação registrada"
          showStatus={true}
        />
      </div>

      {/* Admin Operations History */}
      {operations.history.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>Histórico de Operações Administrativas</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-3">
              {operations.history.slice(0, 10).map((op) => (
                <AdminOperationItem key={op.id} operation={op} />
              ))}
            </div>
          </CardContent>
        </Card>
      )}

      {/* Acknowledge Modal */}
      {showAcknowledge && selectedJob && (
        <Modal
          isOpen={true}
          onClose={() => { setShowAcknowledge(false); setSelectedJob(null); }}
          title="Reconhecer Interrupção"
          description="Confirme que você verificou o estado do catálogo e do journal antes de continuar."
        >
          <div className="space-y-4">
            <div className="p-3 rounded-lg bg-red-50 border border-red-200">
              <p className="text-sm text-red-700">
                <strong>Operação:</strong> {selectedJob.operation}<br />
                <strong>Erro:</strong> {selectedJob.error?.message || 'Desconhecido'}
              </p>
            </div>
            <label className="block text-sm font-medium text-text mb-1">
              Digite "CONFIRMO" para reconhecer
            </label>
            <Input
              value={acknowledgeCode}
              onChange={(e) => setAcknowledgeCode(e.target.value)}
              placeholder="CONFIRMO"
              autoFocus
            />
            <div className="flex justify-end gap-3">
              <Button variant="ghost" onClick={() => { setShowAcknowledge(false); setSelectedJob(null); }}>
                Cancelar
              </Button>
              <Button
                variant="danger"
                onClick={() => acknowledgeCode === 'CONFIRMO' && handleAcknowledge(selectedJob.id)}
                disabled={acknowledgeCode !== 'CONFIRMO'}
              >
                Reconhecer
              </Button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}

// --- Sub Components ---

interface JobSectionProps {
  title: string;
  count: number;
  jobs: JobResponse[];
  emptyMessage: string;
  showStatus?: boolean;
  showRetry?: boolean;
  onRetry?: (job: JobResponse) => void;
}

function JobSection({ title, count, jobs, emptyMessage, showStatus, showRetry, onRetry }: JobSectionProps) {
  return (
    <Card>
      <CardHeader>
        <div className="flex items-center justify-between">
          <CardTitle>{title} <Badge variant="default">{count}</Badge></CardTitle>
        </div>
      </CardHeader>
      <CardContent>
        {jobs.length > 0 ? (
          <div className="space-y-2">
            {jobs.map((job) => (
              <JobRow
                key={job.id}
                job={job}
                showStatus={showStatus}
                showRetry={showRetry}
                onRetry={onRetry}
              />
            ))}
          </div>
        ) : (
          <EmptyState message={emptyMessage} />
        )}
      </CardContent>
    </Card>
  );
}

function JobRow({ job, showStatus, showRetry, onRetry }: {
  job: JobResponse;
  showStatus?: boolean;
  showRetry?: boolean;
  onRetry?: (job: JobResponse) => void;
}) {
  const statusColors: Record<string, 'success' | 'warning' | 'danger' | 'info'> = {
    completed: 'success',
    running: 'warning',
    queued: 'info',
    failed: 'danger',
    interrupted: 'danger',
  };

  const statusLabels: Record<string, string> = {
    completed: 'Concluído',
    running: 'Executando',
    queued: 'Na fila',
    failed: 'Falhou',
    interrupted: 'Interrompido',
  };

  const result = job.result as { sha256?: string; filename?: string; generation_id?: string; drive_link?: string } | null;

  return (
    <div className="flex items-center justify-between p-3 rounded-lg hover:bg-rosa-suave/50 transition-colors">
      <div className="flex items-center gap-3 min-w-0 flex-1">
        <div className={`w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0 bg-${statusColors[job.status]}/10 text-${statusColors[job.status]}`}>
          {job.status === 'completed' && <CheckCircle className="h-5 w-5" />}
          {job.status === 'running' && <Loader2 className="h-5 w-5 animate-spin" />}
          {job.status === 'queued' && <Clock className="h-5 w-5" />}
          {job.status === 'failed' && <XCircle className="h-5 w-5" />}
          {job.status === 'interrupted' && <AlertTriangle className="h-5 w-5" />}
        </div>
        <div className="min-w-0">
          <p className="font-medium text-text truncate">{job.operation}</p>
          <div className="flex items-center gap-3 text-xs text-gray-500">
            <span>{formatRelativeTime(job.created_at)}</span>
            {job.started_at && <span>Iniciado: {formatShortDate(job.started_at)}</span>}
            {job.finished_at && <span>Finalizado: {formatShortDate(job.finished_at)}</span>}
            {result?.filename && <span className="truncate max-w-xs">{result.filename}</span>}
            {result?.generation_id && <span className="font-mono text-xs">{result.generation_id.slice(0, 12)}...</span>}
          </div>
        </div>
      </div>
      <div className="flex items-center gap-2 ml-4 flex-shrink-0">
        {showStatus && <Badge variant={statusColors[job.status]}>{statusLabels[job.status]}</Badge>}
        {result?.drive_link && (
          <a href={result.drive_link} target="_blank" rel="noopener noreferrer" className="text-primary hover:underline text-sm flex items-center gap-1">
            <Eye className="h-3 w-3" />
            Drive
          </a>
        )}
        {showRetry && job.status === 'failed' && onRetry && (
          <Button variant="ghost" size="sm" onClick={() => onRetry(job)}>
            <RotateCcw className="h-4 w-4" />
          </Button>
        )}
      </div>
    </div>
  );
}

interface AdminOperationItemProps {
  operation: AdminOperation;
}

function AdminOperationItem({ operation }: AdminOperationItemProps) {
  const statusColors: Record<AdminOperationStatus, 'success' | 'warning' | 'danger' | 'info'> = {
    complete: 'success',
    pending: 'info',
    drive_confirmed: 'warning',
    nlm_confirmed: 'warning',
    failed: 'danger',
  };

  const statusLabels: Record<AdminOperationStatus, string> = {
    complete: 'Concluído',
    pending: 'Pendente',
    drive_confirmed: 'Drive confirmado',
    nlm_confirmed: 'NotebookLM confirmado',
    failed: 'Falhou',
  };

  const kindLabels: Record<string, string> = {
    rename_disciplina: 'Renomear Disciplina',
    rename_notebook: 'Renomear Notebook',
    rename_pdf: 'Renomear PDF',
    rename_artefato: 'Renomear Artefato',
    move_notebook: 'Mover Notebook',
    archive: 'Arquivar',
    restore: 'Restaurar',
    delete_preview: 'Preview de Exclusão',
    delete_confirm: 'Confirmar Exclusão',
  };

  return (
    <div className="flex items-center justify-between p-3 rounded-lg hover:bg-rosa-suave/50 transition-colors">
      <div className="flex items-center gap-3">
        <div className={`w-10 h-10 rounded-xl flex items-center justify-center bg-${statusColors[operation.status]}/10 text-${statusColors[operation.status]}`}>
          {operation.kind.includes('rename') && <Edit className="h-5 w-5" />}
          {operation.kind === 'move_notebook' && <Archive className="h-5 w-5" />}
          {operation.kind === 'archive' && <Archive className="h-5 w-5" />}
          {operation.kind === 'restore' && <Undo2 className="h-5 w-5" />}
          {operation.kind.includes('delete') && <Trash2 className="h-5 w-5" />}
        </div>
        <div>
          <p className="font-medium text-text">{kindLabels[operation.kind] || operation.kind}</p>
          <p className="text-sm text-gray-500">
            {operation.old_title && `De: ${operation.old_title}`} {operation.new_title && `→ ${operation.new_title}`}
            {operation.notebook_title && ` • ${operation.notebook_title}`}
          </p>
        </div>
      </div>
      <div className="flex items-center gap-2">
        <Badge variant={statusColors[operation.status]}>{statusLabels[operation.status]}</Badge>
        <span className="text-xs text-gray-500">{formatRelativeTime(operation.created_at)}</span>
      </div>
    </div>
  );
}

function EmptyState({ message }: { message: string }) {
  return (
    <div className="text-center py-8 text-gray-500">
      <Clock className="h-12 w-12 mx-auto mb-4 text-gray-300" />
      <p>{message}</p>
    </div>
  );
}
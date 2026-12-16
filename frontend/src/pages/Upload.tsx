import { useState, useEffect } from 'react';
import { useForm, Controller } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useNavigate } from 'react-router-dom';
import { FileText, Upload, Loader2, CheckCircle, AlertTriangle, X, Eye, Download, Clock } from 'lucide-react';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { Input } from '../components/ui/Input';
import { Badge } from '../components/ui/Badge';
import { Modal } from '../components/ui/Modal';
import { useStore } from '../store';
import { api } from '../utils/api';
import type { Notebook } from '../types';
import { formatBytes, formatShortDate, generateIdempotencyKey } from '../types';
import toast from 'react-hot-toast';

const uploadSchema = z.object({
  collectionId: z.string().min(1, 'Selecione uma disciplina'),
  notebookId: z.string().min(1, 'Selecione uma aula'),
  titulo: z.string().max(180).optional(),
});

type UploadFormData = z.infer<typeof uploadSchema>;

export function UploadPage() {
  const { fetchCatalog, catalog, isLoadingCatalog, jobs, fetchJobs } = useStore();
  const navigate = useNavigate();
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [dragActive, setDragActive] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [uploadResult, setUploadResult] = useState<{ sha256: string; filename: string; jobId: string } | null>(null);
  const [viewingSources, setViewingSources] = useState<string | null>(null);

  const {
    control,
    handleSubmit,
    watch,
    setValue,
    formState: { errors },
    reset,
  } = useForm<UploadFormData>({
    resolver: zodResolver(uploadSchema),
    defaultValues: {
      collectionId: '',
      notebookId: '',
      titulo: '',
    },
  });

  const selectedCollectionId = watch('collectionId');
  const availableNotebooks = catalog?.collections
    .find((c) => c.id === selectedCollectionId)
    ?.notebooks.filter((n) => !n.deleted && !n.archived) || [];

  // Reset notebook when collection changes
  useEffect(() => {
    setValue('notebookId', '', { shouldValidate: true });
  }, [selectedCollectionId, setValue]);

  useEffect(() => {
    fetchCatalog(true);
  }, [fetchCatalog]);

  const handleDrag = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.type === 'dragenter' || e.type === 'dragover') {
      setDragActive(true);
    } else if (e.type === 'dragleave') {
      setDragActive(false);
    }
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(false);

    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      const file = e.dataTransfer.files[0];
      if (file.type === 'application/pdf') {
        setSelectedFile(file);
      } else {
        toast.error('Apenas arquivos PDF são permitidos');
      }
    }
  };

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      const file = e.target.files[0];
      if (file.type === 'application/pdf') {
        setSelectedFile(file);
      } else {
        toast.error('Apenas arquivos PDF são permitidos');
        e.target.value = '';
      }
    }
  };

  const removeFile = () => {
    setSelectedFile(null);
  };

  const onSubmit = async (data: UploadFormData) => {
    if (!selectedFile) {
      toast.error('Selecione um arquivo PDF');
      return;
    }

    setUploading(true);
    try {
      const key = generateIdempotencyKey('upload', {
        collection_id: data.collectionId,
        notebook_id: data.notebookId,
        filename: selectedFile.name,
      });

      const result = await api.uploadPdf(
        data.collectionId,
        data.notebookId,
        selectedFile,
        data.titulo || undefined,
        key
      );

      setUploadResult({
        sha256: result.sha256,
        filename: result.filename,
        jobId: result.job.id,
      });
      toast.success('Upload iniciado! Acompanhe na aba Operações.');
      reset();
      setSelectedFile(null);
      fetchJobs();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Erro no upload');
    } finally {
      setUploading(false);
    }
  };

  const handleViewSources = async (notebookId: string, collectionId: string) => {
    setViewingSources(notebookId);
    try {
      const key = generateIdempotencyKey('consultar_fontes', { notebook_id: notebookId });
      await api.refreshSources(collectionId, notebookId, key);
      toast.success('Fontes atualizadas! Verifique em Operações.');
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Erro ao consultar fontes');
    }
  };

  return (
    <div className="max-w-3xl mx-auto space-y-6 animate-in">
      {/* Header */}
      <div>
        <h1 className="text-2xl font-bold text-text">Upload de PDF</h1>
        <p className="text-gray-500">Adicione materiais de estudo para gerar quizzes, flashcards e resumos</p>
      </div>

      {/* Upload Form */}
      <Card>
        <CardHeader>
          <CardTitle>Novo Upload</CardTitle>
          <CardDescription>Selecione a disciplina, aula e o arquivo PDF</CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit(onSubmit)} className="space-y-6">
            {/* Collection Select */}
            <Controller
              name="collectionId"
              control={control}
              rules={{ required: 'Selecione uma disciplina' }}
              render={({ field, fieldState: { error } }) => (
                <select
                  {...field}
                  className={`input appearance-none bg-no-repeat bg-right pr-10 bg-[url("data:image/svg+xml,%3Csvg xmlns=%27http://www.w3.org/2000/svg%27 width=%2716%27 height=%2716%27 viewBox=%270 0 24 24%27 fill=%27none%27 stroke=%27%23A63870%27 stroke-width=%272%27%3E%3Cpath d=%27M6 9l6 6 6-6%27/%3E%3C/svg%3E")] bg-center ${error && 'border-red-500 focus:border-red-500 focus:ring-red-500/20'}`}
                  disabled={isLoadingCatalog}
                >
                  <option value="">Selecione uma disciplina</option>
                  {catalog?.collections
                    .filter((c) => !c.deleted && !c.archived)
                    .map((collection) => (
                      <option key={collection.id} value={collection.id}>
                        {collection.name}
                      </option>
                    ))}
                </select>
              )}
            />
            {errors.collectionId && (
              <p className="text-sm text-red-500" role="alert">{errors.collectionId.message}</p>
            )}

            {/* Notebook Select */}
            <Controller
              name="notebookId"
              control={control}
              rules={{ required: 'Selecione uma aula' }}
              render={({ field, fieldState: { error } }) => (
                <select
                  {...field}
                  className={`input appearance-none bg-no-repeat bg-right pr-10 bg-[url("data:image/svg+xml,%3Csvg xmlns=%27http://www.w3.org/2000/svg%27 width=%2716%27 height=%2716%27 viewBox=%270 0 24 24%27 fill=%27none%27 stroke=%27%23A63870%27 stroke-width=%272%27%3E%3Cpath d=%27M6 9l6 6 6-6%27/%3E%3C/svg%3E")] bg-center ${error && 'border-red-500 focus:border-red-500 focus:ring-red-500/20'}`}
                  disabled={!selectedCollectionId || isLoadingCatalog}
                >
                  <option value="">Selecione uma aula</option>
                  {availableNotebooks.map((notebook) => (
                    <option key={notebook.id} value={notebook.id}>
                      {notebook.title}
                    </option>
                  ))}
                </select>
              )}
            />
            {errors.notebookId && (
              <p className="text-sm text-red-500" role="alert">{errors.notebookId.message}</p>
            )}

            {/* Custom Title */}
            <Controller
              name="titulo"
              control={control}
              render={({ field }) => (
                <Input
                  {...field}
                  label="Título personalizado (opcional)"
                  placeholder="Deixe em branco para usar o nome do arquivo"
                  maxLength={180}
                />
              )}
            />

            {/* File Drop Zone */}
            <div
              className={`relative border-2 rounded-xl p-8 text-center transition-all duration-200 ${
                dragActive
                  ? 'border-primary bg-primary/5'
                  : selectedFile
                  ? 'border-green-500 bg-green-50'
                  : 'border-rosa-suave hover:border-primary/50'
              }`}
              onDragEnter={handleDrag}
              onDragLeave={handleDrag}
              onDragOver={handleDrag}
              onDrop={handleDrop}
            >
              <input
                type="file"
                accept="application/pdf"
                onChange={handleFileSelect}
                className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                id="pdf-upload"
                disabled={uploading}
              />
              <label htmlFor="pdf-upload" className="cursor-pointer">
                {selectedFile ? (
                  <div className="flex items-center justify-center gap-4">
                    <div className="w-16 h-16 rounded-xl bg-green-100 flex items-center justify-center">
                      <CheckCircle className="h-8 w-8 text-green-600" />
                    </div>
                    <div className="text-left">
                      <p className="font-medium text-text">{selectedFile.name}</p>
                      <p className="text-sm text-gray-500">{formatBytes(selectedFile.size)}</p>
                    </div>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={(e) => { e.preventDefault(); removeFile(); }}
                      className="ml-auto"
                    >
                      <X className="h-4 w-4" />
                    </Button>
                  </div>
                ) : (
                  <>
                    <div className="w-16 h-16 rounded-xl bg-rosa-suave flex items-center justify-center mx-auto mb-4">
                      <Upload className="h-8 w-8 text-primary" />
                    </div>
                    <p className="font-medium text-text mb-1">Arraste e solte um PDF aqui</p>
                    <p className="text-gray-500 mb-4">ou clique para selecionar</p>
                    <p className="text-xs text-gray-400">Máximo 100 MB • Apenas PDF</p>
                  </>
                )}
              </label>
            </div>

            {/* Submit */}
            <div className="flex justify-end gap-3 pt-4 border-t border-rosa-suave">
              <Button
                type="submit"
                variant="primary"
                loading={uploading}
                disabled={!selectedFile || uploading}
                className="w-full sm:w-auto"
              >
                <Upload className="h-4 w-4" />
                {uploading ? 'Enviando...' : 'Enviar PDF'}
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      {/* Upload Result Modal */}
      {uploadResult && (
        <Modal
          isOpen={true}
          onClose={() => setUploadResult(null)}
          title="Upload Iniciado!"
          description="O arquivo está sendo processado. Acompanhe o progresso na aba Operações."
        >
          <div className="space-y-3">
            <div className="flex items-center gap-3 p-3 rounded-lg bg-green-50">
              <CheckCircle className="h-6 w-6 text-green-600 flex-shrink-0" />
              <div>
                <p className="font-medium text-text">{uploadResult.filename}</p>
                <p className="text-sm text-gray-500">SHA-256: {uploadResult.sha256.slice(0, 16)}...</p>
              </div>
            </div>
            <div className="flex gap-3">
              <Button variant="primary" onClick={() => navigate('/operacoes')}>Ver Operações</Button>
              <Button variant="outline" onClick={() => setUploadResult(null)}>Fechar</Button>
            </div>
          </div>
        </Modal>
      )}

      {/* Existing Sources */}
      {selectedCollectionId && availableNotebooks.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>Fontes Existentes</CardTitle>
            <CardDescription>Visualize e gerencie os PDFs já enviados para cada aula</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="space-y-3">
              {availableNotebooks.map((notebook) => (
                <NotebookSourcesCard
                  key={notebook.id}
                  notebook={notebook}
                  isViewing={viewingSources === notebook.id}
                  onToggle={() => setViewingSources(viewingSources === notebook.id ? null : notebook.id)}
                  onRefresh={() => handleViewSources(notebook.id, selectedCollectionId)}
                />
              ))}
            </div>
          </CardContent>
        </Card>
      )}

      {/* Recent Uploads Jobs */}
      {jobs.filter((j) => j.operation === 'upload').length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>Uploads Recentes</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-3">
              {jobs
                .filter((j) => j.operation === 'upload')
                .slice(0, 5)
                .map((job) => (
                  <UploadJobItem key={job.id} job={job} />
                ))}
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}

// --- Sub Components ---

interface NotebookSourcesCardProps {
  notebook: Notebook;
  isViewing: boolean;
  onToggle: () => void;
  onRefresh: () => void;
}

function NotebookSourcesCard({
  notebook,
  isViewing,
  onToggle,
  onRefresh,
}: NotebookSourcesCardProps) {
  const activeSources = notebook.sources.filter((s) => s.available && !s.deleted && !s.archived);

  return (
    <div className="border border-rosa-suave rounded-xl overflow-hidden">
      <button
        onClick={onToggle}
        className="w-full flex items-center justify-between p-4 hover:bg-rosa-suave/50 transition-colors text-left"
      >
        <div className="flex items-center gap-3">
          <FileText className="h-5 w-5 text-primary" />
          <div>
            <p className="font-medium text-text">{notebook.title}</p>
            <p className="text-sm text-gray-500">{activeSources.length} fonte{activeSources.length !== 1 ? 's' : ''} ativa{activeSources.length !== 1 ? 's' : ''}</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="ghost" size="sm" onClick={(e) => { e.stopPropagation(); onRefresh(); }}>
            <Loader2 className="h-4 w-4" />
          </Button>
          <Eye className={`h-5 w-5 text-gray-400 transition-transform ${isViewing && 'rotate-180'}`} />
        </div>
      </button>

      {isViewing && (
        <div className="border-t border-rosa-suave p-4 bg-gray-50/50">
          {activeSources.length > 0 ? (
            <div className="space-y-2">
              {activeSources.map((source) => (
                <div key={source.id} className="flex items-center justify-between p-3 rounded-lg bg-surface border border-rosa-suave">
                  <div className="flex items-center gap-3">
                    <FileText className="h-5 w-5 text-primary" />
                    <div>
                      <p className="font-medium text-text truncate max-w-xs">{source.title}</p>
                      <p className="text-xs text-gray-500 flex items-center gap-2">
                        <Badge variant={source.status === 'ready' ? 'success' : 'info'}>{source.status}</Badge>
                        {source.sha256 && <span>SHA: {source.sha256.slice(0, 12)}...</span>}
                      </p>
                    </div>
                  </div>
                  {source.drive_web_view_link && (
                    <a
                      href={source.drive_web_view_link}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-primary hover:underline text-sm flex items-center gap-1"
                    >
                      <Download className="h-3 w-3" />
                      Drive
                    </a>
                  )}
                </div>
              ))}
            </div>
          ) : (
            <p className="text-gray-500 text-center py-4">Nenhuma fonte ativa</p>
          )}
        </div>
      )}
    </div>
  );
}

interface UploadJobItemProps {
  job: { id: string; operation: string; status: string; created_at: string; started_at: string | null; finished_at: string | null; result: Record<string, unknown> | null; error: { code: string; message: string } | null };
}

function UploadJobItem({ job }: UploadJobItemProps) {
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

  const result = job.result as { sha256?: string; filename?: string; drive_link?: string } | null;

  return (
    <div className="flex items-center justify-between p-3 rounded-lg hover:bg-rosa-suave/50 transition-colors">
      <div className="flex items-center gap-3">
        <div className={`w-10 h-10 rounded-xl flex items-center justify-center bg-${statusColors[job.status]}/10 text-${statusColors[job.status]}`}>
          {job.status === 'completed' && <CheckCircle className="h-5 w-5" />}
          {job.status === 'running' && <Loader2 className="h-5 w-5 animate-spin" />}
          {job.status === 'queued' && <Clock className="h-5 w-5" />}
          {job.status === 'failed' && <AlertTriangle className="h-5 w-5" />}
          {job.status === 'interrupted' && <AlertTriangle className="h-5 w-5" />}
        </div>
        <div>
          <p className="font-medium text-text truncate max-w-xs">{result?.filename || 'Upload de PDF'}</p>
          <p className="text-xs text-gray-500">{formatShortDate(job.created_at)}</p>
        </div>
      </div>
      <div className="flex items-center gap-2">
        <Badge variant={statusColors[job.status]}>{statusLabels[job.status]}</Badge>
        {result?.drive_link && (
          <a href={result.drive_link} target="_blank" rel="noopener noreferrer" className="text-primary hover:underline text-sm">
            Ver no Drive
          </a>
        )}
      </div>
    </div>
  );
}
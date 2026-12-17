import { useState } from 'react';
import { Upload, FileText, X, Loader2 } from 'lucide-react';
import { useStore } from '@/store';
import { api } from '@/utils/api';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';
import { formatBytes, generateIdempotencyKey } from '@/utils/helpers';
import { cn } from '@/utils/helpers';
import toast from 'react-hot-toast';

export function UploadPage() {
  const { catalog, fetchCatalog } = useStore();
  const [selectedCollection, setSelectedCollection] = useState<string>('');
  const [selectedNotebook, setSelectedNotebook] = useState<string>('');
  const [file, setFile] = useState<File | null>(null);
  const [customTitle, setCustomTitle] = useState('');
  const [uploading, setUploading] = useState(false);
  const [dragActive, setDragActive] = useState(false);

  const collections = catalog?.collections.filter(c => !c.deleted && !c.archived) || [];
  const notebooks = selectedCollection 
    ? collections.find(c => c.id === selectedCollection)?.notebooks.filter(n => !n.deleted && !n.archived) || []
    : [];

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
      const droppedFile = e.dataTransfer.files[0];
      if (droppedFile.type === 'application/pdf') {
        setFile(droppedFile);
      } else {
        toast.error('Apenas arquivos PDF são permitidos');
      }
    }
  };

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      const selectedFile = e.target.files[0];
      if (selectedFile.type === 'application/pdf') {
        setFile(selectedFile);
      } else {
        toast.error('Apenas arquivos PDF são permitidos');
        e.target.value = '';
      }
    }
  };

  const removeFile = () => {
    setFile(null);
    setCustomTitle('');
  };

  const handleUpload = async () => {
    if (!file || !selectedCollection || !selectedNotebook) {
      toast.error('Preencha todos os campos');
      return;
    }

    setUploading(true);
    try {
      const key = generateIdempotencyKey('upload', { 
        collection_id: selectedCollection, 
        notebook_id: selectedNotebook,
        filename: file.name 
      });
      
      await api.uploadPdf(selectedCollection, selectedNotebook, file, customTitle || undefined, key);
      toast.success('Upload iniciado! Aguarde o processamento...');
      removeFile();
      fetchCatalog(true);
    } catch (error) {
      toast.error('Erro no upload');
      console.error(error);
    } finally {
      setUploading(false);
    }
  };

  const collectionsWithNotebooks = collections.map(c => ({
    ...c,
    notebooks: c.notebooks.filter(n => !n.deleted && !n.archived)
  })).filter(c => c.notebooks.length > 0);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <h1 className="text-2xl font-bold text-text">Upload de PDF</h1>
        <p className="text-gray-500 mt-1">Envie materiais para seus notebooks</p>
      </div>

      {/* Selection */}
      <Card padding="md">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <Select
            label="Disciplina"
            value={selectedCollection}
            onChange={(e) => { setSelectedCollection(e.target.value); setSelectedNotebook(''); }}
            placeholder="Selecione uma disciplina"
          >
            {collectionsWithNotebooks.map(c => (
              <option key={c.id} value={c.id}>{c.name}</option>
            ))}
          </Select>

          <Select
            label="Notebook/Aula"
            value={selectedNotebook}
            onChange={(e) => setSelectedNotebook(e.target.value)}
            placeholder="Selecione um notebook"
            disabled={!selectedCollection}
          >
            {notebooks.map(n => (
              <option key={n.id} value={n.id}>{n.title}</option>
            ))}
          </Select>
        </div>
      </Card>

      {/* File Drop Zone */}
      <Card padding="md" className={cn('border-2', dragActive && 'border-primary', 'border-rosa-suave')}>
        <div
          className={cn(
            'relative p-8 text-center rounded-xl transition-colors cursor-pointer',
            dragActive ? 'bg-primary/5 border-primary' : 'bg-rosa-suave/50 hover:bg-rosa-suave',
            file && 'bg-green-50 border-green-200'
          )}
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
            id="file-upload"
            disabled={uploading}
          />
          
          {!file ? (
            <>
              <Upload size={48} className="mx-auto text-gray-400 mb-4" />
              <p className="text-text mb-1">Arraste um PDF aqui ou clique para selecionar</p>
              <p className="text-sm text-gray-500">Máximo 100 MB • Apenas PDF</p>
              <Button variant="outline" className="mt-4" onClick={() => document.getElementById('file-upload')?.click()}>
                Selecionar arquivo
              </Button>
            </>
          ) : (
            <div className="flex items-center justify-between p-4 bg-surface rounded-xl border border-rosa-suave">
              <div className="flex items-center gap-4">
                <div className="w-12 h-12 rounded-xl bg-red-100 flex items-center justify-center">
                  <FileText size={24} className="text-red-600" />
                </div>
                <div>
                  <p className="font-medium text-text truncate max-w-xs">{file.name}</p>
                  <p className="text-sm text-gray-500">{formatBytes(file.size)}</p>
                </div>
              </div>
              <Button variant="ghost" size="sm" onClick={removeFile}>
                <X size={18} />
              </Button>
            </div>
          )}
        </div>

        {file && (
          <Input
            label="Título personalizado (opcional)"
            value={customTitle}
            onChange={(e) => setCustomTitle(e.target.value)}
            placeholder="Deixe em branco para usar o nome do arquivo"
            className="mt-4"
          />
        )}
      </Card>

      {/* Upload Button */}
      <div className="flex justify-end">
        <Button 
          onClick={handleUpload} 
          loading={uploading}
          disabled={!file || !selectedCollection || !selectedNotebook || uploading}
          className="w-full sm:w-auto"
        >
          <Loader2 size={20} className={uploading ? 'animate-spin' : ''} />
          {uploading ? 'Enviando...' : 'Enviar PDF'}
        </Button>
      </div>

      {/* Instructions */}
      <Card variant="default" padding="md">
        <h3 className="font-medium text-text mb-3">Como funciona</h3>
        <div className="space-y-2 text-sm text-gray-600">
          <p>1. Selecione a disciplina e o notebook de destino</p>
          <p>2. Arraste ou selecione um arquivo PDF (máx. 100 MB)</p>
          <p>3. Opcionalmente, defina um título personalizado</p>
          <p>4. Clique em "Enviar PDF" - o arquivo vai para o Google Drive e NotebookLM</p>
          <p>5. Acompanhe o progresso na aba <strong>Operações</strong></p>
        </div>
      </Card>
    </div>
  );
}
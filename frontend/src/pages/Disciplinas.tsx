import { useState } from 'react';
import { Plus, Search, Edit, Trash2, Archive, BookOpen } from 'lucide-react';
import { useStore } from '@/store';
import { api } from '@/utils/api';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Modal, ConfirmDialog } from '@/components/ui/Modal';
import { Badge } from '@/components/ui/Badge';
import { formatRelativeTime, generateIdempotencyKey } from '@/utils/helpers';
import { cn } from '@/utils/helpers';
import toast from 'react-hot-toast';

export function Disciplinas() {
  const { catalog, isLoadingCatalog, fetchCatalog, setActiveNotebookId } = useStore();
  const [search, setSearch] = useState('');
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [newDisciplinaName, setNewDisciplinaName] = useState('');
  const [creating, setCreating] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState('');
  const [deleteConfirm, setDeleteConfirm] = useState<{ id: string; name: string } | null>(null);

  const collections = catalog?.collections.filter(c => !c.deleted && !c.archived) || [];
  const filteredCollections = collections.filter(c => 
    c.name.toLowerCase().includes(search.toLowerCase())
  );

  const handleCreate = async () => {
    if (!newDisciplinaName.trim()) return;
    setCreating(true);
    try {
      const key = generateIdempotencyKey('criar_disciplina', { name: newDisciplinaName.trim() });
      await api.createCollection(newDisciplinaName.trim(), key);
      toast.success('Disciplina criada! Aguarde o processamento...');
      setShowCreateModal(false);
      setNewDisciplinaName('');
      fetchCatalog(true);
    } catch (error) {
      toast.error('Erro ao criar disciplina');
      console.error(error);
    } finally {
      setCreating(false);
    }
  };

  const handleRename = async (id: string) => {
    if (!editName.trim()) return;
    try {
      const key = generateIdempotencyKey('renomear_disciplina', { collection_id: id, novo_nome: editName.trim() });
      await api.rename({
        tipo: 'disciplina',
        collection_id: id,
        novo_nome: editName.trim(),
      }, key);
      toast.success('Renomeado com sucesso!');
      setEditingId(null);
      fetchCatalog(true);
    } catch (error) {
      toast.error('Erro ao renomear');
      console.error(error);
    }
  };

  const handleArchive = async (id: string) => {
    try {
      const key = generateIdempotencyKey('arquivar', { tipo: 'disciplina', collection_id: id });
      await api.archive({ tipo: 'disciplina', collection_id: id }, key);
      toast.success('Arquivado!');
      fetchCatalog(true);
    } catch (error) {
      toast.error('Erro ao arquivar');
      console.error(error);
    }
  };

  const handleDelete = async (id: string) => {
    try {
      // First get preview
      const previewKey = generateIdempotencyKey('exclusao_previa', { tipo: 'disciplina', collection_id: id });
      const preview = await api.deletePreview({ tipo: 'disciplina', collection_id: id }, previewKey);
      
      // Then confirm
      const confirmKey = generateIdempotencyKey('exclusao_confirmada', { 
        tipo: 'disciplina', 
        collection_id: id,
        codigo_confirmacao: preview.result?.codigo_confirmacao 
      });
      await api.deleteConfirm({
        tipo: 'disciplina',
        collection_id: id,
        codigo_confirmacao: (preview.result?.codigo_confirmacao as string) || '',
      }, confirmKey);
      
      toast.success('Excluído!');
      fetchCatalog(true);
    } catch (error) {
      toast.error('Erro ao excluir');
      console.error(error);
    }
  };

  const startEdit = (collection: { id: string; name: string }) => {
    setEditingId(collection.id);
    setEditName(collection.name);
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-text">Disciplinas</h1>
          <p className="text-gray-500 mt-1">Gerencie suas áreas de estudo</p>
        </div>
        <Button onClick={() => setShowCreateModal(true)}>
          <Plus size={20} />
          Nova Disciplina
        </Button>
      </div>

      {/* Search */}
      <div className="relative max-w-md">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" size={20} />
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Buscar disciplinas..."
          className="input pl-10 w-full"
        />
      </div>

      {/* Grid */}
      {isLoadingCatalog ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {[1, 2, 3, 4, 5, 6].map(i => (
            <Card key={i} padding="md" className="animate-pulse">
              <div className="h-6 bg-rosa-suave rounded w-3/4 mb-4" />
              <div className="h-4 bg-rosa-suave rounded w-1/2" />
            </Card>
          ))}
        </div>
      ) : filteredCollections.length > 0 ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredCollections.map((collection, index) => (
            <Card key={collection.id} variant="hover" padding="md" className={cn('tone-' + (index % 3 + 1))}>
              <div className="flex items-start justify-between">
                <div className="flex items-center gap-3">
                  <div className="w-12 h-12 rounded-xl bg-rosa-suave flex items-center justify-center">
                    <BookOpen size={24} className="text-primary" />
                  </div>
                  <div>
                    {editingId === collection.id ? (
                      <Input
                        value={editName}
                        onChange={(e) => setEditName(e.target.value)}
                        onKeyDown={(e) => e.key === 'Enter' && handleRename(collection.id)}
                        onBlur={() => handleRename(collection.id)}
                        autoFocus
                        className="w-48"
                      />
                    ) : (
                      <h3 className="font-semibold text-text">{collection.name}</h3>
                    )}
                    <p className="text-sm text-gray-500">
                      {collection.notebooks.length} notebook{collection.notebooks.length !== 1 ? 's' : ''}
                    </p>
                  </div>
                </div>
              </div>

              <div className="mt-4 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  {collection.notebooks.map((notebook, i) => (
                    <Badge key={notebook.id} variant="default" size="sm" className="hidden sm:inline-flex">
                      {notebook.title.substring(0, 12)}{notebook.title.length > 12 ? '…' : ''}
                    </Badge>
                  ))}
                  {collection.notebooks.length > 3 && (
                    <Badge variant="info" size="sm">
                      +{collection.notebooks.length - 3}
                    </Badge>
                  )}
                </div>

                <div className="flex items-center gap-1">
                  {!editingId && (
                    <>
                      <Button variant="ghost" size="sm" onClick={() => startEdit(collection)} aria-label="Renomear">
                        <Edit size={16} />
                      </Button>
                      <Button variant="ghost" size="sm" onClick={() => handleArchive(collection.id)} aria-label="Arquivar">
                        <Archive size={16} />
                      </Button>
                      <Button variant="ghost" size="sm" onClick={() => setDeleteConfirm({ id: collection.id, name: collection.name })} aria-label="Excluir">
                        <Trash2 size={16} className="text-red-500" />
                      </Button>
                    </>
                  )}
                  {editingId === collection.id && (
                    <Button variant="primary" size="sm" onClick={() => handleRename(collection.id)}>
                      Salvar
                    </Button>
                  )}
                </div>
              </div>
            </Card>
          ))}
        </div>
      ) : (
        <Card variant="default" padding="lg" className="text-center">
          <BookOpen size={48} className="mx-auto text-gray-300 mb-4" />
          <h3 className="text-lg font-medium text-text mb-2">
            {search ? 'Nenhuma disciplina encontrada' : 'Nenhuma disciplina ainda'}
          </h3>
          <p className="text-gray-500 mb-6">
            {search ? 'Tente outro termo de busca' : 'Comece criando sua primeira área de estudo'}
          </p>
          {!search && <Button onClick={() => setShowCreateModal(true)}>Criar primeira disciplina</Button>}
        </Card>
      )}

      {/* Create Modal */}
      <Modal
        isOpen={showCreateModal}
        onClose={() => { setShowCreateModal(false); setNewDisciplinaName(''); }}
        title="Nova Disciplina"
        description="Crie uma nova área de estudo para organizar seus materiais"
        size="sm"
      >
        <Input
          label="Nome da disciplina"
          value={newDisciplinaName}
          onChange={(e) => setNewDisciplinaName(e.target.value)}
          placeholder="Ex: Física Quântica, História do Brasil..."
          autoFocus
          onKeyDown={(e) => e.key === 'Enter' && handleCreate()}
        />
        <div className="mt-6 flex justify-end gap-3">
          <Button variant="secondary" onClick={() => { setShowCreateModal(false); setNewDisciplinaName(''); }}>
            Cancelar
          </Button>
          <Button onClick={handleCreate} loading={creating}>
            Criar
          </Button>
        </div>
      </Modal>

      {/* Delete Confirm */}
      <ConfirmDialog
        isOpen={!!deleteConfirm}
        onClose={() => setDeleteConfirm(null)}
        onConfirm={() => { handleDelete(deleteConfirm!.id); setDeleteConfirm(null); }}
        title="Excluir disciplina"
        message={`Tem certeza que deseja excluir "${deleteConfirm?.name}"? Esta ação não pode ser desfeita.`}
        confirmText="Excluir"
        variant="danger"
      />
    </div>
  );
}
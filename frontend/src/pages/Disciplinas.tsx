import { useEffect, useState, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { Plus, MoreVertical, Edit, Archive, Trash2, FolderOpen } from 'lucide-react';
import { Card, CardContent } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { Badge } from '../components/ui/Badge';
import { Modal } from '../components/ui/Modal';
import { Input } from '../components/ui/Input';
import { useStore } from '../store';
import { api } from '../utils/api';
import type { Collection } from '../types';
import { generateIdempotencyKey } from '../types';
import toast from 'react-hot-toast';

export function Disciplinas() {
  const { fetchCatalog, catalog, isLoadingCatalog } = useStore();
  const navigate = useNavigate();
  const [creating, setCreating] = useState(false);
  const [newDisciplineName, setNewDisciplineName] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState('');
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [confirmDeleteCode, setConfirmDeleteCode] = useState('');
  const [loadingIds, setLoadingIds] = useState<Set<string>>(new Set());
  const dropdownRef = useRef<HTMLDivElement>(null);
  const [openDropdownId, setOpenDropdownId] = useState<string | null>(null);

  useEffect(() => {
    fetchCatalog(true);
  }, [fetchCatalog]);

  const disciplines = catalog?.collections.filter((c) => !c.deleted) || [];
  const archivedDisciplines = catalog?.collections.filter((c) => c.archived && !c.deleted) || [];

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newDisciplineName.trim()) return;

    setCreating(true);
    try {
      const key = generateIdempotencyKey('criar_disciplina', { name: newDisciplineName });
      await api.createCollection(newDisciplineName.trim(), key);
      toast.success('Disciplina criada! Aguardando processamento...');
      setNewDisciplineName('');
      setCreating(false);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Erro ao criar disciplina');
      setCreating(false);
    }
  };

  const handleEdit = async (id: string) => {
    if (!editName.trim()) return;

    setLoadingIds((prev) => new Set(prev).add(id));
    try {
      const key = generateIdempotencyKey('renomear_disciplina', { collection_id: id, name: editName });
      await api.rename(
        { tipo: 'disciplina', collection_id: id, novo_nome: editName.trim() },
        key
      );
      toast.success('Disciplina renomeada!');
      setEditingId(null);
      setEditName('');
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Erro ao renomear');
    } finally {
      setLoadingIds((prev) => {
        const next = new Set(prev);
        next.delete(id);
        return next;
      });
    }
  };

  const handleArchive = async (id: string, archive: boolean) => {
    setLoadingIds((prev) => new Set(prev).add(id));
    try {
      const key = generateIdempotencyKey(archive ? 'arquivar' : 'restaurar', { collection_id: id });
      if (archive) {
        await api.archive({ tipo: 'disciplina', collection_id: id }, key);
        toast.success('Disciplina arquivada');
      } else {
        await api.restore({ tipo: 'disciplina', collection_id: id }, key);
        toast.success('Disciplina restaurada');
      }
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Erro ao arquivar/restaurar');
    } finally {
      setLoadingIds((prev) => {
        const next = new Set(prev);
        next.delete(id);
        return next;
      });
    }
  };

  const handleDelete = (id: string) => {
    setDeletingId(id);
    setConfirmDeleteCode('');
  };

  const confirmDelete = async () => {
    if (!deletingId || confirmDeleteCode.length !== 20) return;
    setLoadingIds((prev) => new Set(prev).add(deletingId));
    try {
      const key = generateIdempotencyKey('excluir_disciplina', { collection_id: deletingId, code: confirmDeleteCode });
      await api.deleteConfirm(
        { tipo: 'disciplina', collection_id: deletingId, codigo_confirmacao: confirmDeleteCode },
        key
      );
      toast.success('Disciplina excluída permanentemente');
      setDeletingId(null);
      setConfirmDeleteCode('');
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Erro ao excluir');
    } finally {
      setLoadingIds((prev) => {
        const next = new Set(prev);
        next.delete(deletingId);
        return next;
      });
    }
  };

  const toggleDropdown = (id: string) => {
    setOpenDropdownId(openDropdownId === id ? null : id);
  };

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setOpenDropdownId(null);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  return (
    <div className="space-y-6 animate-in">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-text">Disciplinas</h1>
          <p className="text-gray-500">Gerencie suas áreas de estudo</p>
        </div>
        <Button variant="primary" onClick={() => setCreating(true)}>
          <Plus className="h-4 w-4" />
          Nova Disciplina
        </Button>
      </div>

      {/* Create Modal */}
      <Modal
        isOpen={creating}
        onClose={() => setCreating(false)}
        title="Nova Disciplina"
        description="Crie uma nova área de estudo"
      >
        <form onSubmit={handleCreate} className="space-y-4">
          <Input
            label="Nome da Disciplina"
            placeholder="Ex: Biologia, História, Cálculo..."
            value={newDisciplineName}
            onChange={(e) => setNewDisciplineName(e.target.value)}
            autoFocus
            maxLength={180}
          />
          <div className="flex justify-end gap-3 pt-2">
            <Button variant="ghost" type="button" onClick={() => setCreating(false)}>
              Cancelar
            </Button>
            <Button type="submit" loading={creating}>
              Criar
            </Button>
          </div>
        </form>
      </Modal>

      {/* Edit Modal */}
      {editingId && (
        <Modal
          isOpen={true}
          onClose={() => {
            setEditingId(null);
            setEditName('');
          }}
          title="Renomear Disciplina"
        >
          <form onSubmit={(e) => { e.preventDefault(); handleEdit(editingId!); }} className="space-y-4">
            <Input
              label="Novo nome"
              value={editName}
              onChange={(e) => setEditName(e.target.value)}
              autoFocus
              maxLength={180}
            />
            <div className="flex justify-end gap-3 pt-2">
              <Button variant="ghost" type="button" onClick={() => { setEditingId(null); setEditName(''); }}>
                Cancelar
              </Button>
              <Button type="submit" loading={loadingIds.has(editingId)}>
                Salvar
              </Button>
            </div>
          </form>
        </Modal>
      )}

      {/* Delete Confirm Modal */}
      {deletingId && (
        <Modal
          isOpen={true}
          onClose={() => { setDeletingId(null); setConfirmDeleteCode(''); }}
          title="Excluir Disciplina"
          description="Esta ação é irreversível. Digite o código de confirmação."
        >
          <form onSubmit={(e) => { e.preventDefault(); confirmDelete(); }} className="space-y-4">
            <Input
              label="Código de confirmação"
              placeholder="Ex: a1b2c3d4e5f6..."
              value={confirmDeleteCode}
              onChange={(e) => setConfirmDeleteCode(e.target.value)}
              maxLength={20}
              pattern="[a-f0-9]{20}"
              required
              autoFocus
            />
            <p className="text-sm text-gray-500">
              O código foi enviado para seu e-mail/console. Verifique as operações.
            </p>
            <div className="flex justify-end gap-3 pt-2">
              <Button variant="ghost" type="button" onClick={() => { setDeletingId(null); setConfirmDeleteCode(''); }}>
                Cancelar
              </Button>
              <Button type="submit" variant="danger" loading={loadingIds.has(deletingId)} disabled={confirmDeleteCode.length !== 20}>
                Excluir Permanentemente
              </Button>
            </div>
          </form>
        </Modal>
      )}

      {/* Active Disciplines */}
      <section>
        <h2 className="text-lg font-semibold text-text mb-4">Ativas ({disciplines.length})</h2>
        {isLoadingCatalog ? (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {[1, 2, 3, 4, 5, 6].map((i) => <DisciplineCardSkeleton key={i} />)}
          </div>
        ) : disciplines.length > 0 ? (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {disciplines.map((discipline) => (
              <DisciplineCard
                key={discipline.id}
                discipline={discipline}
                onEdit={() => {
                  setEditingId(discipline.id);
                  setEditName(discipline.name);
                }}
                onArchive={() => handleArchive(discipline.id, true)}
                onRestore={() => handleArchive(discipline.id, false)}
                onDelete={() => handleDelete(discipline.id)}
                onOpenDropdown={toggleDropdown}
                setOpenDropdownId={setOpenDropdownId}
                navigate={navigate}
                isOpenDropdown={openDropdownId === discipline.id}
                isLoading={loadingIds.has(discipline.id)}
              />
            ))}
          </div>
        ) : (
          <div className="text-center py-12">
            <FolderOpen className="h-16 w-16 text-gray-300 mx-auto mb-4" />
            <h3 className="text-lg font-medium text-text mb-2">Nenhuma disciplina ainda</h3>
            <p className="text-gray-500 mb-6">Crie sua primeira disciplina para começar a organizar seus estudos</p>
            <Button variant="primary" onClick={() => setCreating(true)}>Criar Disciplina</Button>
          </div>
        )}
      </section>

      {/* Archived Disciplines */}
      {archivedDisciplines.length > 0 && (
        <section className="pt-8">
          <h2 className="text-lg font-semibold text-text mb-4 flex items-center gap-2">
            <Archive className="h-5 w-5 text-gray-400" />
            Arquivadas ({archivedDisciplines.length})
          </h2>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {archivedDisciplines.map((discipline) => (
              <DisciplineCard
                key={discipline.id}
                discipline={discipline}
                onEdit={() => {
                  setEditingId(discipline.id);
                  setEditName(discipline.name);
                }}
                onArchive={() => handleArchive(discipline.id, false)}
                onRestore={() => handleArchive(discipline.id, false)}
                onDelete={() => handleDelete(discipline.id)}
                onOpenDropdown={toggleDropdown}
                setOpenDropdownId={setOpenDropdownId}
                navigate={navigate}
                isOpenDropdown={openDropdownId === discipline.id}
                isLoading={loadingIds.has(discipline.id)}
                isArchived
              />
            ))}
          </div>
        </section>
      )}

      <div ref={dropdownRef} />
    </div>
  );
}

// --- Sub Components ---

interface DisciplineCardProps {
  discipline: Collection;
  onEdit: () => void;
  onArchive: () => void;
  onRestore: () => void;
  onDelete: () => void;
  onOpenDropdown: (id: string) => void;
  setOpenDropdownId: (id: string | null) => void;
  navigate: (path: string) => void;
  isOpenDropdown: boolean;
  isLoading: boolean;
  isArchived?: boolean;
}

function DisciplineCard({
  discipline,
  onEdit,
  onArchive,
  onRestore,
  onDelete,
  onOpenDropdown,
  setOpenDropdownId,
  navigate,
  isOpenDropdown,
  isLoading,
  isArchived,
}: DisciplineCardProps) {
  const notebookCount = discipline.notebooks.filter((n) => !n.deleted && !n.archived).length;
  const totalGenerations = discipline.notebooks.reduce(
    (acc, n) => acc + n.generations.length,
    0
  );

  return (
    <Card variant="hover" className={isArchived ? 'opacity-75' : ''}>
      <CardContent className="p-6">
        <div className="flex items-start justify-between mb-4">
          <div className="flex-1 min-w-0">
            <h3 className="font-semibold text-text truncate">{discipline.name}</h3>
            <p className="text-sm text-gray-500 mt-1">
              {notebookCount} notebook{notebookCount !== 1 ? 's' : ''} • {totalGenerations} material{totalGenerations !== 1 ? 's' : ''}
            </p>
          </div>
          <div className="flex items-center gap-1">
            {isArchived && <Badge variant="default">Arquivada</Badge>}
            <Button
              variant="ghost"
              size="sm"
              className="p-2"
              onClick={() => onOpenDropdown(discipline.id)}
              disabled={isLoading}
            >
              <MoreVertical className="h-4 w-4" />
            </Button>
          </div>
        </div>

        <div className="flex items-center justify-between">
          <Button
            variant="outline"
            size="sm"
            className="flex-1"
            disabled={isLoading}
            onClick={() => navigate(`/disciplinas/${discipline.id}`)}
          >
            <FolderOpen className="h-4 w-4 mr-1" />
            Abrir
          </Button>
          {isOpenDropdown && (
            <div className="absolute right-0 top-full mt-1 w-40 bg-surface rounded-xl border border-rosa-suave shadow-elevated overflow-hidden z-50 animate-scale-in" role="menu">
              <button
                role="menuitem"
                onClick={() => { onEdit(); setOpenDropdownId(null); }}
                disabled={isLoading}
                className="w-full px-4 py-2 text-left text-sm hover:bg-rosa-suave flex items-center gap-2"
              >
                <Edit className="h-4 w-4" />
                Renomear
              </button>
              {isArchived ? (
                <button
                  role="menuitem"
                  onClick={() => { onRestore(); setOpenDropdownId(null); }}
                  disabled={isLoading}
                  className="w-full px-4 py-2 text-left text-sm hover:bg-rosa-suave flex items-center gap-2"
                >
                  <FolderOpen className="h-4 w-4" />
                  Restaurar
                </button>
              ) : (
                <button
                  role="menuitem"
                  onClick={() => { onArchive(); setOpenDropdownId(null); }}
                  disabled={isLoading}
                  className="w-full px-4 py-2 text-left text-sm hover:bg-rosa-suave flex items-center gap-2"
                >
                  <Archive className="h-4 w-4" />
                  Arquivar
                </button>
              )}
              <hr className="my-1 border-rosa-suave" />
              <button
                role="menuitem"
                onClick={() => { onDelete(); setOpenDropdownId(null); }}
                disabled={isLoading}
                className="w-full px-4 py-2 text-left text-sm hover:bg-red-50 text-red-600 flex items-center gap-2"
              >
                <Trash2 className="h-4 w-4" />
                Excluir
              </button>
            </div>
          )}
        </div>
      </CardContent>
    </Card>
  );
}

function DisciplineCardSkeleton() {
  return (
    <Card>
      <CardContent className="p-6">
        <div className="animate-pulse space-y-3">
          <div className="h-5 w-3/4 bg-rosa-suave/50 rounded" />
          <div className="h-4 w-1/2 bg-rosa-suave/50 rounded" />
          <div className="flex gap-2 pt-4">
            <div className="flex-1 h-10 bg-rosa-suave/50 rounded" />
            <div className="h-10 w-10 bg-rosa-suave/50 rounded" />
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

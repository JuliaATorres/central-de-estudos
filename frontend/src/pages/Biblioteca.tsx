import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { Search, Filter, FileText, Brain, BookOpen, Download, Eye, Clock } from 'lucide-react';
import { Card, CardContent, CardFooter } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { Badge } from '../components/ui/Badge';
import { Input } from '../components/ui/Input';
import { Dropdown, DropdownItem } from '../components/ui/Dropdown';
import { useStore } from '../store';
import { api } from '../utils/api';
import type { Generation, GenerationKind } from '../types';
import { formatShortDate, GENERATION_KIND_LABELS } from '../types';
import toast from 'react-hot-toast';

export function Biblioteca() {
  const { fetchCatalog, catalog, isLoadingCatalog } = useStore();
  const navigate = useNavigate();
  const [searchQuery, setSearchQuery] = useState('');
  const [filterKind, setFilterKind] = useState<GenerationKind | 'all'>('all');
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');

  useEffect(() => {
    fetchCatalog(true);
  }, [fetchCatalog]);

  // Flatten all generations from all notebooks
  const allGenerations = catalog?.collections.flatMap((collection) =>
    collection.notebooks.flatMap((notebook) =>
      notebook.generations.map((generation) => ({
        ...generation,
        collectionName: collection.name,
        collectionId: collection.id,
        notebookTitle: notebook.title,
        notebookId: notebook.id,
      }))
    )
  ) || [];

  // Filter generations
  const filteredGenerations = allGenerations.filter((gen) => {
    const matchesSearch =
      gen.notebookTitle.toLowerCase().includes(searchQuery.toLowerCase()) ||
      gen.collectionName.toLowerCase().includes(searchQuery.toLowerCase()) ||
      gen.requested.some((k) => GENERATION_KIND_LABELS[k].toLowerCase().includes(searchQuery.toLowerCase()));

    const matchesKind = filterKind === 'all' || gen.requested.includes(filterKind);

    return matchesSearch && matchesKind;
  });

  const handleViewContent = async (generation: Generation & { collectionId: string; notebookId: string; collectionName: string; notebookTitle: string }, kind: GenerationKind) => {
    const output = generation.outputs[kind];
    if (!output) return;

    try {
      const blob = await api.getContent(
        generation.collectionId,
        generation.notebookId,
        generation.id,
        kind
      );
      const url = URL.createObjectURL(blob);
      window.open(url, '_blank');
    } catch (error) {
      toast.error('Erro ao abrir conteúdo');
    }
  };

  const handleDownload = async (generation: Generation & { collectionId: string; notebookId: string; collectionName: string; notebookTitle: string }, kind: GenerationKind) => {
    const output = generation.outputs[kind];
    if (!output) return;

    try {
      const blob = await api.getContent(
        generation.collectionId,
        generation.notebookId,
        generation.id,
        kind
      );
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${generation.notebookTitle} - ${GENERATION_KIND_LABELS[kind]}.${kind === 'report' ? 'md' : 'json'}`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      toast.success('Download iniciado');
    } catch (error) {
      toast.error('Erro ao baixar');
    }
  };

  return (
    <div className="space-y-6 animate-in">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-text">Biblioteca</h1>
          <p className="text-gray-500">Todos os seus materiais gerados</p>
        </div>
        <div className="flex items-center gap-3">
          <Button
            variant={viewMode === 'grid' ? 'primary' : 'outline'}
            size="sm"
            onClick={() => setViewMode('grid')}
            aria-label="Visualização em grade"
          >
            <div className="w-5 h-5 grid grid-cols-2 gap-1">
              <div className="bg-current/50 rounded" />
              <div className="bg-current/50 rounded" />
              <div className="bg-current/50 rounded" />
              <div className="bg-current/50 rounded" />
            </div>
          </Button>
          <Button
            variant={viewMode === 'list' ? 'primary' : 'outline'}
            size="sm"
            onClick={() => setViewMode('list')}
            aria-label="Visualização em lista"
          >
            <div className="w-5 h-5 flex flex-col gap-1">
              <div className="h-1 bg-current/50 rounded w-full" />
              <div className="h-1 bg-current/50 rounded w-full" />
              <div className="h-1 bg-current/50 rounded w-full" />
            </div>
          </Button>
        </div>
      </div>

      {/* Search and Filters */}
      <Card padding="md">
        <div className="flex flex-col sm:flex-row gap-4">
          <div className="flex-1 relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-5 w-5 text-gray-400" />
            <Input
              placeholder="Buscar por disciplina, aula ou tipo..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="pl-10"
            />
          </div>
          <Dropdown
            trigger={<Button variant="outline" className="whitespace-nowrap"><Filter className="h-4 w-4 mr-2" />Tipo: {filterKind === 'all' ? 'Todos' : GENERATION_KIND_LABELS[filterKind]}</Button>}
            items={[
              { label: 'Todos', value: 'all' },
              { label: GENERATION_KIND_LABELS.quiz, value: 'quiz' },
              { label: GENERATION_KIND_LABELS.flashcards, value: 'flashcards' },
              { label: GENERATION_KIND_LABELS.report, value: 'report' },
            ] as DropdownItem[]}
            onSelect={(value) => setFilterKind(value as GenerationKind | 'all')}
            value={filterKind}
            align="right"
          />
        </div>
      </Card>

      {/* Results */}
      {isLoadingCatalog ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {[1, 2, 3, 4, 5, 6].map((i) => <GenerationCardSkeleton key={i} />)}
        </div>
      ) : filteredGenerations.length > 0 ? (
        viewMode === 'grid' ? (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {filteredGenerations.map((generation) => (
              <GenerationCard
                key={generation.id}
                generation={generation}
                onView={handleViewContent}
                onDownload={handleDownload}
              />
            ))}
          </div>
        ) : (
          <div className="space-y-3">
            {filteredGenerations.map((generation) => (
              <GenerationListItem
                key={generation.id}
                generation={generation}
                onView={handleViewContent}
                onDownload={handleDownload}
              />
            ))}
          </div>
        )
      ) : (
        <div className="text-center py-12">
          {(() => {
            const Icon = searchQuery || filterKind !== 'all' ? Search : BookOpen;
            return <Icon className="h-16 w-16 text-gray-300 mx-auto mb-4" />;
          })()}
          <h3 className="text-lg font-medium text-text mb-2">
            {searchQuery || filterKind !== 'all' ? 'Nenhum resultado encontrado' : 'Biblioteca vazia'}
          </h3>
          <p className="text-gray-500 mb-6">
            {searchQuery || filterKind !== 'all'
              ? 'Tente ajustar sua busca ou filtros'
              : 'Gere seus primeiros materiais na página de Upload ou Disciplinas'}
          </p>
          {!searchQuery && filterKind === 'all' && (
            <Button variant="primary" onClick={() => navigate('/disciplinas')}>Criar Disciplina</Button>
          )}
        </div>
      )}
    </div>
  );
}

// --- Sub Components ---

interface GenerationCardProps {
  generation: Generation & { collectionName: string; collectionId: string; notebookTitle: string; notebookId: string };
  onView: (generation: Generation & { collectionId: string; notebookId: string; collectionName: string; notebookTitle: string }, kind: GenerationKind) => void;
  onDownload: (generation: Generation & { collectionId: string; notebookId: string; collectionName: string; notebookTitle: string }, kind: GenerationKind) => void;
}

function GenerationCard({
  generation,
  onView,
  onDownload,
}: GenerationCardProps) {
  const availableKinds = Object.keys(generation.outputs) as GenerationKind[];

  return (
    <Card variant="hover">
      <CardContent className="p-0 overflow-hidden">
        <div className="p-4 border-b border-rosa-suave">
          <div className="flex items-start justify-between mb-2">
            <Badge variant="primary">{generation.collectionName}</Badge>
            <Badge variant="default">{generation.notebookTitle}</Badge>
          </div>
          <p className="font-medium text-text truncate">{generation.id.slice(0, 17)}...</p>
        </div>

        <div className="p-4 space-y-3">
          {availableKinds.map((kind) => {
            const output = generation.outputs[kind];
            const Icon = kind === 'quiz' ? FileText : kind === 'flashcards' ? Brain : Brain;

            return (
              <button
                key={kind}
                onClick={() => onView(generation, kind)}
                className="w-full flex items-center gap-3 p-3 rounded-xl hover:bg-rosa-suave/50 transition-colors text-left"
              >
                <div className="w-10 h-10 rounded-xl bg-primary/10 text-primary flex items-center justify-center flex-shrink-0">
                  <Icon className="h-5 w-5" />
                </div>
                <div className="flex-1 min-w-0">
                  <p className="font-medium text-text">{GENERATION_KIND_LABELS[kind]}</p>
                  <p className="text-sm text-gray-500">
                    {output.questions ? `${output.questions} questões` :
                     output.cards ? `${output.cards} cards` :
                     output.words ? `${output.words} palavras` : 'Pronto'}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <Button variant="ghost" size="sm" onClick={(e) => { e.stopPropagation(); onView(generation, kind); }}>
                    <Eye className="h-4 w-4" />
                  </Button>
                  <Button variant="ghost" size="sm" onClick={(e) => { e.stopPropagation(); onDownload(generation, kind); }}>
                    <Download className="h-4 w-4" />
                  </Button>
                </div>
              </button>
            );
          })}

          {availableKinds.length === 0 && (
            <div className="text-center py-4 text-gray-500">
              Nenhum material gerado ainda
            </div>
          )}
        </div>

        <CardFooter className="border-t border-rosa-suave">
          <div className="flex items-center justify-between text-xs text-gray-500">
            <span>Gerado em {formatShortDate(generation.created_at)}</span>
            <span className="flex items-center gap-1">
              <Clock className="h-3 w-3" />
              {generation.status}
            </span>
          </div>
        </CardFooter>
      </CardContent>
    </Card>
  );
}

interface GenerationListItemProps {
  generation: Generation & { collectionName: string; collectionId: string; notebookTitle: string; notebookId: string };
  onView: (generation: Generation & { collectionId: string; notebookId: string; collectionName: string; notebookTitle: string }, kind: GenerationKind) => void;
  onDownload: (generation: Generation & { collectionId: string; notebookId: string; collectionName: string; notebookTitle: string }, kind: GenerationKind) => void;
}

function GenerationListItem({
  generation,
  onView,
  onDownload,
}: GenerationListItemProps) {
  const availableKinds = Object.keys(generation.outputs) as GenerationKind[];

  return (
    <Card padding="md" className="flex flex-col sm:flex-row sm:items-center gap-4">
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2 mb-1">
          <Badge variant="primary">{generation.collectionName}</Badge>
          <Badge variant="default">{generation.notebookTitle}</Badge>
        </div>
        <p className="font-medium text-text truncate">{generation.id.slice(0, 17)}...</p>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {availableKinds.map((kind) => {
          const output = generation.outputs[kind];
          const Icon = kind === 'quiz' ? FileText : kind === 'flashcards' ? Brain : Brain;

          return (
            <div key={kind} className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-rosa-suave/50">
              <Icon className="h-4 w-4 text-primary" />
              <span className="text-sm font-medium text-text">{GENERATION_KIND_LABELS[kind]}</span>
              <span className="text-xs text-gray-500">
                {output.questions ? `${output.questions} q` :
                 output.cards ? `${output.cards} c` :
                 output.words ? `${output.words} p` : ''}
              </span>
              <Button variant="ghost" size="sm" className="p-1" onClick={(e) => { e.stopPropagation(); onView(generation, kind); }}>
                <Eye className="h-4 w-4" />
              </Button>
              <Button variant="ghost" size="sm" className="p-1" onClick={(e) => { e.stopPropagation(); onDownload(generation, kind); }}>
                <Download className="h-4 w-4" />
              </Button>
            </div>
          );
        })}
      </div>

      <div className="flex items-center gap-4 text-xs text-gray-500 sm:ml-auto">
        <span>{formatShortDate(generation.created_at)}</span>
        <span className="flex items-center gap-1">
          <Clock className="h-3 w-3" />
          {generation.status}
        </span>
      </div>
    </Card>
  );
}

function GenerationCardSkeleton() {
  return (
    <Card>
      <CardContent className="p-0">
        <div className="p-4 border-b border-rosa-suave animate-pulse">
          <div className="h-5 w-24 bg-rosa-suave/50 rounded mb-2" />
          <div className="h-4 w-3/4 bg-rosa-suave/50 rounded" />
        </div>
        <div className="p-4 space-y-3">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-14 bg-rosa-suave/50 rounded-xl" />
          ))}
        </div>
        <CardFooter className="border-t border-rosa-suave animate-pulse">
          <div className="h-4 w-1/2 bg-rosa-suave/50 rounded" />
        </CardFooter>
      </CardContent>
    </Card>
  );
}



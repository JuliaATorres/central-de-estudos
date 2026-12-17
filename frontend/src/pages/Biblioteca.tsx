import { useState, useMemo } from 'react';
import { Search, Filter, ArrowRight, ChevronRight, FileText } from 'lucide-react';
import { useStore } from '@/store';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { formatRelativeTime } from '@/utils/helpers';
import { cn } from '@/utils/helpers';
import { Notebook, Collection, GenerationKind } from '@/types';

interface Material {
  id: string;
  kind: GenerationKind;
  collection: Collection;
  notebook: Notebook;
  generation: {
    id: string;
    outputs: Record<GenerationKind, { display_title: string | null }>;
    created_at: string;
  };
}

export function Biblioteca() {
  const { catalog, isLoadingCatalog, fetchCatalog, activeNotebookId, setActiveNotebookId } = useStore();
  const [search, setSearch] = useState('');
  const [filterKind, setFilterKind] = useState<GenerationKind | 'all'>('all');
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');
  const [selectedCollection, setSelectedCollection] = useState<Collection | null>(null);
  const [selectedNotebook, setSelectedNotebook] = useState<Notebook | null>(null);

  const collections = catalog?.collections.filter(c => !c.deleted && !c.archived) || [];
  
  // Flatten all materials
  const allMaterials = useMemo(() => 
    collections.flatMap(c => 
      c.notebooks
        .filter(n => !n.deleted && !n.archived)
        .flatMap(n => 
          n.generations
            .filter(g => g.outputs[filterKind === 'all' ? Object.keys(g.outputs)[0] as GenerationKind : filterKind])
            .map(g => ({
              id: `${c.id}-${n.id}-${g.id}`,
              kind: Object.keys(g.outputs).find(k => filterKind === 'all' || k === filterKind) as GenerationKind,
              collection: c,
              notebook: n,
              generation: g,
            }))
        )
    ), [collections, filterKind]);

  const filteredMaterials = allMaterials.filter(m => 
    (!selectedCollection || m.collection.id === selectedCollection.id) &&
    (!selectedNotebook || m.notebook.id === selectedNotebook.id) &&
    (search === '' || 
      m.collection.name.toLowerCase().includes(search.toLowerCase()) ||
      m.notebook.title.toLowerCase().includes(search.toLowerCase()) ||
      m.generation.outputs[m.kind]?.display_title?.toLowerCase().includes(search.toLowerCase()))
  );

  const handleNavigateCollection = (collection: Collection) => {
    setSelectedCollection(collection);
    setSelectedNotebook(null);
  };

  const handleNavigateNotebook = (notebook: Notebook) => {
    setSelectedNotebook(notebook);
  };

  const handleBack = () => {
    if (selectedNotebook) {
      setSelectedNotebook(null);
    } else if (selectedCollection) {
      setSelectedCollection(null);
    }
  };

  const kindLabels: Record<GenerationKind, string> = {
    quiz: 'Quiz',
    flashcards: 'Flashcards',
    report: 'Resumo',
  };

  const kindIcons: Record<GenerationKind, React.ReactNode> = {
    quiz: <span className="text-xs font-medium">Q</span>,
    flashcards: <span className="text-xs font-medium">F</span>,
    report: <span className="text-xs font-medium">R</span>,
  };

  const kindColors: Record<GenerationKind, string> = {
    quiz: 'bg-blue-100',
    flashcards: 'bg-purple-100',
    report: 'bg-green-100',
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-text">Biblioteca</h1>
          <p className="text-gray-500 mt-1">Todos os seus materiais de estudo</p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="ghost" size="sm" onClick={() => setViewMode(v => v === 'grid' ? 'list' : 'grid')}>
            {viewMode === 'grid' ? 'Lista' : 'Grade'}
          </Button>
        </div>
      </div>

      {/* Breadcrumb Navigation */}
      {(selectedCollection || selectedNotebook) && (
        <div className="flex items-center gap-2 text-sm text-gray-500">
          <Button variant="ghost" size="sm" onClick={handleBack} className="h-8 px-2">
            <ArrowRight size={16} className="rotate-180" />
          </Button>
          {selectedCollection && (
            <>
              <span className="font-medium text-text">{selectedCollection.name}</span>
              {selectedNotebook && (
                <>
                  <ChevronRight size={16} />
                  <span className="font-medium text-text">{selectedNotebook.title}</span>
                </>
              )}
            </>
          )}
        </div>
      )}

      {/* Filters */}
      <div className="flex flex-col sm:flex-row gap-4">
        <div className="relative flex-1 max-w-md">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" size={20} />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar materiais..."
            className="input pl-10 w-full"
          />
        </div>

        <div className="flex items-center gap-2">
          <Filter size={20} className="text-gray-400" />
          <select
            value={filterKind}
            onChange={(e) => setFilterKind(e.target.value as GenerationKind | 'all')}
            className="input py-2.5 min-w-[160px]"
          >
            <option value="all">Todos</option>
            <option value="quiz">Quiz</option>
            <option value="flashcards">Flashcards</option>
            <option value="report">Resumo</option>
          </select>
        </div>
      </div>

      {/* Materials Grid/List */}
      {isLoadingCatalog ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {[1, 2, 3, 4, 5, 6].map(i => (
            <Card key={i} padding="md" className="animate-pulse">
              <div className="h-6 bg-rosa-suave rounded w-3/4 mb-4" />
              <div className="h-4 bg-rosa-suave rounded w-1/2" />
            </Card>
          ))}
        </div>
      ) : filteredMaterials.length > 0 ? (
        viewMode === 'grid' ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {filteredMaterials.map((material, index) => (
              <Card key={material.id} variant="hover" padding="md" className={cn('tone-' + (index % 3 + 1))}>
                <div className="flex items-start gap-3 mb-3">
                  <div className={cn('w-10 h-10 rounded-xl flex items-center justify-center', kindColors[material.kind])}>
                    {kindIcons[material.kind]}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 mb-1">
                      <Badge variant="primary" size="sm">{kindLabels[material.kind]}</Badge>
                    </div>
                    <h3 className="font-medium text-text truncate">
                      {material.generation.outputs[material.kind]?.display_title || kindLabels[material.kind]}
                    </h3>
                    <p className="text-sm text-gray-500 truncate">
                      {material.notebook.title} · {material.collection.name}
                    </p>
                  </div>
                </div>
                <div className="flex items-center justify-between pt-3 border-t border-rosa-suave">
                  <span className="text-xs text-gray-400">{formatRelativeTime(material.generation.created_at)}</span>
                  <Button variant="ghost" size="sm" onClick={() => {
                    setActiveNotebookId(material.notebook.id);
                    window.location.href = `/biblioteca?material=${material.id}`;
                  }}>
                    <ArrowRight size={16} />
                    Abrir
                  </Button>
                </div>
              </Card>
            ))}
          </div>
        ) : (
          <div className="space-y-3">
            {filteredMaterials.map((material) => (
              <Card key={material.id} variant="hover" padding="sm" className="flex items-center gap-4">
                <div className={cn('w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0', kindColors[material.kind])}>
                  {kindIcons[material.kind]}
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 mb-1">
                    <Badge variant="primary" size="sm">{kindLabels[material.kind]}</Badge>
                  </div>
                  <h3 className="font-medium text-text truncate">
                    {material.generation.outputs[material.kind]?.display_title || kindLabels[material.kind]}
                  </h3>
                  <p className="text-sm text-gray-500 truncate">
                    {material.notebook.title} · {material.collection.name}
                  </p>
                </div>
                <span className="text-xs text-gray-400 hidden sm:block w-32">{formatRelativeTime(material.generation.created_at)}</span>
                <Button variant="ghost" size="sm" onClick={() => {
                  setActiveNotebookId(material.notebook.id);
                  window.location.href = `/biblioteca?material=${material.id}`;
                }}>
                  <ArrowRight size={16} />
                </Button>
              </Card>
            ))}
          </div>
        )
      ) : (
        <Card variant="default" padding="lg" className="text-center">
          <FileText size={48} className="mx-auto text-gray-300 mb-4" />
          <h3 className="text-lg font-medium text-text mb-2">
            {search ? 'Nenhum material encontrado' : 'Nenhum material disponível'}
          </h3>
          <p className="text-gray-500 mb-6">
            {search ? 'Tente outro termo de busca ou filtro' : 'Gere seus primeiros materiais nas disciplinas'}
          </p>
        </Card>
      )}
    </div>
  );
}
import { useState, useMemo, useEffect } from 'react';
import { Search, Filter, ChevronRight, ArrowRight, FileText } from 'lucide-react';
import { useStore } from '@/store';
import { Session } from '@/api';
import { materialsOf, kindLabel, Material, GenerationKind, Kind } from '@/catalog';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { formatRelativeTime } from '@/utils/helpers';
import { cn } from '@/utils/helpers';
import { QuizStudy, CardStudy } from './StudyComponents';

interface StudyMaterial {
  kind: Kind;
  data: unknown;
  title: string;
  notebookTitle: string;
  collectionName: string;
  onClose: () => void;
}

export function Biblioteca() {
  const { catalog, isLoadingCatalog, fetchCatalog, activeNotebookId, setActiveNotebookId } = useStore();
  const [search, setSearch] = useState('');
  const [filterKind, setFilterKind] = useState<GenerationKind | 'all'>('all');
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');
  const [selectedCollection, setSelectedCollection] = useState<{id: string; name: string; notebooks: any[]} | null>(null);
  const [selectedNotebook, setSelectedNotebook] = useState<{id: string; title: string; sources: any[]; generations: any[]} | null>(null);
  const [studyMaterial, setStudyMaterial] = useState<StudyMaterial | null>(null);
  const [loadingContent, setLoadingContent] = useState(false);
  const session = useMemo(() => new Session(), []);

  const collections = catalog?.collections.filter(c => !c.deleted && !c.archived) || [];
  
  // Flatten all materials
  const allMaterials = useMemo(() => 
    materialsOf(collections).filter(m => 
      filterKind === 'all' || m.kind === filterKind
    ), [collections, filterKind]);

  const filteredMaterials = allMaterials.filter(m => 
    (!selectedCollection || m.collection.id === selectedCollection.id) &&
    (!selectedNotebook || m.notebook.id === selectedNotebook.id) &&
    (search === '' || 
      m.collection.name.toLowerCase().includes(search.toLowerCase()) ||
      m.notebook.title.toLowerCase().includes(search.toLowerCase()) ||
      m.generation.outputs[m.kind]?.title?.toLowerCase().includes(search.toLowerCase()))
  );

  const handleNavigateCollection = (collection: any) => {
    setSelectedCollection(collection);
    setSelectedNotebook(null);
  };

  const handleNavigateNotebook = (notebook: any) => {
    setSelectedNotebook(notebook);
  };

  const handleBack = () => {
    if (selectedNotebook) {
      setSelectedNotebook(null);
    } else if (selectedCollection) {
      setSelectedCollection(null);
    }
  };

  const openMaterial = async (material: Material) => {
    setLoadingContent(true);
    try {
      const content = await session.content(material);
      setStudyMaterial({
        kind: material.kind,
        data: content,
        title: material.output.title || kindLabel[material.kind],
        notebookTitle: material.notebook.title,
        collectionName: material.collection.name,
        onClose: () => setStudyMaterial(null),
      });
    } catch (err) {
      console.error('Failed to load content:', err);
      // Could show error toast here
    } finally {
      setLoadingContent(false);
    }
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
            <ChevronRight size={16} className="rotate-180" />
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
                  <div className={cn('w-10 h-10 rounded-xl flex items-center justify-center', 
                    material.kind === 'quiz' && 'bg-blue-100',
                    material.kind === 'flashcards' && 'bg-purple-100',
                    material.kind === 'report' && 'bg-green-100'
                  )}>
                    <span className="text-xs font-medium uppercase">
                      {material.kind === 'quiz' ? 'Q' : material.kind === 'flashcards' ? 'F' : 'R'}
                    </span>
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 mb-1">
                      <Badge variant="primary" size="sm">{kindLabel[material.kind]}</Badge>
                    </div>
                    <h3 className="font-medium text-text truncate">
                      {material.output.title || kindLabel[material.kind]}
                    </h3>
                    <p className="text-sm text-gray-500 truncate">
                      {material.notebook.title} · {material.collection.name}
                    </p>
                  </div>
                </div>
                <div className="flex items-center justify-between pt-3 border-t border-rosa-suave">
                  <span className="text-xs text-gray-400">{formatRelativeTime(material.generation.created_at)}</span>
                  <Button variant="ghost" size="sm" onClick={() => openMaterial(material)}>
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
                <div className={cn('w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0', 
                  material.kind === 'quiz' && 'bg-blue-100',
                  material.kind === 'flashcards' && 'bg-purple-100',
                  material.kind === 'report' && 'bg-green-100'
                )}>
                  <span className="text-xs font-medium uppercase">
                    {material.kind === 'quiz' ? 'Q' : material.kind === 'flashcards' ? 'F' : 'R'}
                  </span>
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 mb-1">
                    <Badge variant="primary" size="sm">{kindLabel[material.kind]}</Badge>
                  </div>
                  <h3 className="font-medium text-text truncate">
                    {material.output.title || kindLabel[material.kind]}
                  </h3>
                  <p className="text-sm text-gray-500 truncate">
                    {material.notebook.title} · {material.collection.name}
                  </p>
                </div>
                <span className="text-xs text-gray-400 hidden sm:block w-32">{formatRelativeTime(material.generation.created_at)}</span>
                <Button variant="ghost" size="sm" onClick={() => openMaterial(material)}>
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

      {/* Study Modal */}
      {studyMaterial && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/30 backdrop-blur-sm animate-in">
          <div className="w-full max-w-3xl max-h-[90vh] bg-surface rounded-2xl border border-rosa-suave shadow-elevated overflow-hidden animate-scale-in flex flex-col">
            {/* Header */}
            <header className="flex items-center justify-between p-4 border-b border-rosa-suave">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-rosa-suave flex items-center justify-center">
                  <FileText size={20} className="text-primary" />
                </div>
                <div>
                  <h2 className="font-semibold text-text">{studyMaterial.title}</h2>
                  <p className="text-sm text-gray-500">{studyMaterial.notebookTitle} · {studyMaterial.collectionName}</p>
                </div>
              </div>
              <button
                onClick={studyMaterial.onClose}
                className="p-2 rounded-xl text-gray-400 hover:text-text hover:bg-rosa-suave transition-colors"
                aria-label="Fechar"
              >
                <svg width={24} height={24} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M18 6L6 18M6 6l12 12" />
                </svg>
              </button>
            </header>

            {/* Content */}
            <div className="flex-1 overflow-auto p-4 pb-8">
              <div className="mb-4 p-3 rounded-xl bg-yellow-50 border border-yellow-200">
                <p className="text-sm text-yellow-800">
                  ⚠️ Validação científica pendente. Confira o conteúdo nas fontes originais antes de usar para estudos decisivos.
                </p>
              </div>

              {studyMaterial.kind === 'quiz' && (
                <QuizStudy 
                  questions={studyMaterial.data as ReturnType<typeof import('../study').parseQuiz>} 
                />
              )}
              
              {studyMaterial.kind === 'flashcards' && (
                <CardStudy 
                  cards={studyMaterial.data as ReturnType<typeof import('../study').parseCards>} 
                />
              )}

              {studyMaterial.kind === 'report' && (
                <article className="prose prose-rosa max-w-none">
                  {typeof studyMaterial.data === 'string' ? (
                    <div className="whitespace-pre-wrap text-text">{studyMaterial.data}</div>
                  ) : (
                    <pre className="whitespace-pre-wrap text-sm text-text bg-rosa-suave/50 p-4 rounded-xl overflow-auto">
                      {JSON.stringify(studyMaterial.data, null, 2)}
                    </pre>
                  )}
                </article>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
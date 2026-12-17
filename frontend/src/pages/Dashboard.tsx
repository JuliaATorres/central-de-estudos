import { useEffect } from 'react';
import { LibraryBig, NotebookPen, FileText, ArrowRight, BookOpen, ChevronRight } from 'lucide-react';
import { useStore } from '@/store';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { formatRelativeTime } from '@/utils/helpers';
import { cn } from '@/utils/helpers';
import { GenerationKind } from '@/types';

export function Dashboard() {
  const { catalog, isLoadingCatalog, fetchCatalog, fetchJobs, fetchOperations, fetchIntegrations } = useStore();

  useEffect(() => {
    fetchCatalog();
    fetchJobs();
    fetchOperations();
    fetchIntegrations();
  }, [fetchCatalog, fetchJobs, fetchOperations, fetchIntegrations]);

  const collections = catalog?.collections || [];
  const totalDisciplinas = collections.length;
  const totalNotebooks = collections.reduce((sum, c) => sum + c.notebooks.length, 0);
  const totalMateriais = collections.reduce((sum, c) => 
    sum + c.notebooks.reduce((nSum, n) => nSum + n.generations.length, 0), 0);

  const recentMaterials = collections
    .flatMap(c => c.notebooks.flatMap(n => 
      n.generations.map(g => ({
        ...g,
        collectionName: c.name,
        notebookTitle: n.title,
        kind: Object.keys(g.outputs)[0] as GenerationKind,
      }))
    ))
    .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())
    .slice(0, 5);

  if (isLoadingCatalog) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="w-8 h-8 border-4 border-primary border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Welcome Section */}
      <div className="animate-in">
        <div className="flex items-center justify-between mb-4">
          <div>
            <h1 className="text-2xl font-bold text-text">Olá, Júlia!</h1>
            <p className="text-gray-500 mt-1">Que tal retomar os estudos hoje?</p>
          </div>
          <div className="hidden sm:block w-32 h-32 rounded-2xl bg-primary/10 flex items-center justify-center">
            <BookOpen size={48} className="text-primary" strokeWidth={1.5} />
          </div>
        </div>
      </div>

      {/* Stats Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 animate-in">
        <Card variant="hover" padding="md" className="tone-1">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm text-gray-500">Disciplinas</p>
              <p className="text-3xl font-bold text-text mt-1">{totalDisciplinas}</p>
            </div>
            <div className="w-12 h-12 rounded-xl bg-rosa-suave flex items-center justify-center">
              <LibraryBig size={24} className="text-primary" />
            </div>
          </div>
        </Card>

        <Card variant="hover" padding="md" className="tone-2">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm text-gray-500">Notebooks</p>
              <p className="text-3xl font-bold text-text mt-1">{totalNotebooks}</p>
            </div>
            <div className="w-12 h-12 rounded-xl bg-rosa-suave flex items-center justify-center">
              <NotebookPen size={24} className="text-primary" />
            </div>
          </div>
        </Card>

        <Card variant="hover" padding="md" className="tone-3">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm text-gray-500">Materiais</p>
              <p className="text-3xl font-bold text-text mt-1">{totalMateriais}</p>
            </div>
            <div className="w-12 h-12 rounded-xl bg-rosa-suave flex items-center justify-center">
              <FileText size={24} className="text-primary" />
            </div>
          </div>
        </Card>
      </div>

      {/* Quick Actions */}
      <div className="animate-in">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-lg font-semibold text-text">Ações rápidas</h2>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <Button variant="outline" className="h-24 flex-col gap-2" onClick={() => window.location.href = '/disciplinas'}>
            <LibraryBig size={28} />
            <span className="font-medium">Nova Disciplina</span>
            <span className="text-xs text-gray-500">Criar área de estudo</span>
          </Button>
          <Button variant="outline" className="h-24 flex-col gap-2" onClick={() => window.location.href = '/upload'}>
            <FileText size={28} />
            <span className="font-medium">Enviar PDF</span>
            <span className="text-xs text-gray-500">Adicionar fonte</span>
          </Button>
          <Button variant="outline" className="h-24 flex-col gap-2" onClick={() => window.location.href = '/biblioteca'}>
            <NotebookPen size={28} />
            <span className="font-medium">Nova Aula</span>
            <span className="text-xs text-gray-500">Criar notebook</span>
          </Button>
          <Button variant="primary" className="h-24 flex-col gap-2" onClick={() => window.location.href = '/biblioteca'}>
            <ArrowRight size={28} />
            <span className="font-medium">Explorar</span>
            <span className="text-xs text-gray-500">Ver biblioteca completa</span>
          </Button>
        </div>
      </div>

      {/* Recent Materials */}
      {recentMaterials.length > 0 && (
        <div className="animate-in">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-lg font-semibold text-text">Materiais recentes</h2>
            <Button variant="ghost" size="sm" onClick={() => window.location.href = '/biblioteca'}>
              Ver todos <ChevronRight size={16} />
            </Button>
          </div>
          <div className="space-y-3">
            {recentMaterials.map((material) => (
              <Card key={material.id} variant="hover" padding="sm" className="flex items-center gap-4">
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
                  <p className="font-medium text-text truncate">{material.outputs[material.kind]?.display_title || material.kind}</p>
                  <p className="text-sm text-gray-500 truncate">
                    {material.notebookTitle} · {material.collectionName}
                  </p>
                </div>
                <Badge variant="primary" size="sm">
                  {material.kind === 'quiz' ? 'Quiz' : material.kind === 'flashcards' ? 'Flashcards' : 'Resumo'}
                </Badge>
                <span className="text-xs text-gray-400">{formatRelativeTime(material.created_at)}</span>
              </Card>
            ))}
          </div>
        </div>
      )}

      {/* Empty State */}
      {totalDisciplinas === 0 && (
        <Card variant="default" padding="lg" className="text-center animate-in">
          <BookOpen size={48} className="mx-auto text-gray-300 mb-4" />
          <h3 className="text-lg font-medium text-text mb-2">Nenhuma disciplina ainda</h3>
          <p className="text-gray-500 mb-6">Comece criando sua primeira área de estudo</p>
          <Button onClick={() => window.location.href = '/disciplinas'}>
            Criar primeira disciplina
          </Button>
        </Card>
      )}
    </div>
  );
}
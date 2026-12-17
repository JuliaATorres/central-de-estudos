import { useState, useMemo } from 'react';
import { CheckCircle2, XCircle, RotateCcw, ArrowRight, ArrowLeft, BookOpen } from 'lucide-react';
import { QuizStudy, CardStudy } from './StudyComponents';

interface MaterialContent {
  kind: 'quiz' | 'flashcards' | 'report';
  data: unknown;
  title: string;
  notebookTitle: string;
  collectionName: string;
}

interface StudyPageProps {
  material: MaterialContent;
  onClose: () => void;
}

export function StudyPage({ material, onClose }: StudyPageProps) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/30 backdrop-blur-sm animate-in">
      <div className="w-full max-w-3xl max-h-[90vh] bg-surface rounded-2xl border border-rosa-suave shadow-elevated overflow-hidden animate-scale-in flex flex-col">
        {/* Header */}
        <header className="flex items-center justify-between p-4 border-b border-rosa-suave">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-rosa-suave flex items-center justify-center">
              <BookOpen size={20} className="text-primary" />
            </div>
            <div>
              <h2 className="font-semibold text-text">{material.title}</h2>
              <p className="text-sm text-gray-500">{material.notebookTitle} · {material.collectionName}</p>
            </div>
          </div>
          <button
            onClick={onClose}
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

          {material.kind === 'quiz' && (
            <QuizStudy 
              questions={material.data as ReturnType<typeof import('../study').parseQuiz>} 
            />
          )}
          
          {material.kind === 'flashcards' && (
            <CardStudy 
              cards={material.data as ReturnType<typeof import('../study').parseCards>} 
            />
          )}

          {material.kind === 'report' && (
            <article className="prose prose-rosa max-w-none">
              {typeof material.data === 'string' ? (
                <div className="whitespace-pre-wrap text-text">{material.data}</div>
              ) : (
                <pre className="whitespace-pre-wrap text-sm text-text bg-rosa-suave/50 p-4 rounded-xl overflow-auto">
                  {JSON.stringify(material.data, null, 2)}
                </pre>
              )}
            </article>
          )}
        </div>
      </div>
    </div>
  );
}

// Export the interactive components
export { QuizStudy, CardStudy } from './StudyComponents';
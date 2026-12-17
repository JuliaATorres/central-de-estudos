import { useMemo, useState } from 'react';
import {
  BookOpen,
  Check,
  HelpCircle,
  Layers,
  Play,
  Search,
} from 'lucide-react';
import { useStudy } from '../context/StudyContext';
import { DEMO_DATA_LABEL } from '../data/initialData';
import { TopicMaterialKind } from '../types/study';
import { formatDateDots } from '../utils/date';
import { FlashcardsModeView } from '../components/study/FlashcardsModeView';
import { QuizModeView } from '../components/study/QuizModeView';
import { ReadingModeView, StudyCatalogItem } from '../components/study/ReadingModeView';

type MaterialFilterKind = 'Todos' | TopicMaterialKind;

type ActiveStudySession =
  | { mode: 'reading'; item: StudyCatalogItem }
  | { mode: 'quiz'; items: StudyCatalogItem[] }
  | { mode: 'flashcards'; items: StudyCatalogItem[] }
  | null;

export function StudyView() {
  const {
    state,
    focusMode,
    setFocusMode,
    recordCompletedStudySession,
    toggleTopicMaterialCompleted,
    setActiveRoute,
  } = useStudy();

  // Filtros livres da estudante
  const [filterSubjectId, setFilterSubjectId] = useState<string>('all');
  const [filterTopicId, setFilterTopicId] = useState<string>('all');
  const [filterKind, setFilterKind] = useState<MaterialFilterKind>('Todos');
  const [searchByName, setSearchByName] = useState('');

  // Seleção voluntária de um ou mais conjuntos de questões
  const [selectedQuizIds, setSelectedQuizIds] = useState<string[]>([]);

  // Sessão ativa (Leitura, Questões ou Flashcards)
  const [activeSession, setActiveSession] = useState<ActiveStudySession>(null);

  const activeSubjects = useMemo(
    () => state.subjects.filter((s) => !s.archived),
    [state.subjects]
  );

  // Opções de tópicos respeitando a disciplina selecionada
  const availableTopics = useMemo(() => {
    const subjectsPool =
      filterSubjectId === 'all'
        ? activeSubjects
        : activeSubjects.filter((s) => s.id === filterSubjectId);

    return subjectsPool.flatMap((sub) =>
      sub.topics
        .filter((t) => !t.archived)
        .map((topic) => ({
          id: topic.id,
          title: topic.title,
          subjectCode: sub.code,
        }))
    );
  }, [activeSubjects, filterSubjectId]);

  // Fonte única de verdade: todos os materiais vêm exclusivamente da estrutura de Disciplinas -> Tópicos
  const allCatalogItems = useMemo<StudyCatalogItem[]>(() => {
    const items: StudyCatalogItem[] = [];
    for (const subject of activeSubjects) {
      for (const topic of subject.topics) {
        if (topic.archived) continue;
        const topicSources = topic.sources ?? [];
        for (const material of topic.generatedMaterials ?? []) {
          const linkedSources = topicSources.filter((src) =>
            material.sourceIds.includes(src.id)
          );
          items.push({
            material,
            subject,
            topic,
            linkedSources,
          });
        }
      }
    }
    return items;
  }, [activeSubjects]);

  const filteredItems = useMemo(() => {
    const q = searchByName.trim().toLowerCase();
    return allCatalogItems.filter((item) => {
      if (filterSubjectId !== 'all' && item.subject.id !== filterSubjectId) return false;
      if (filterTopicId !== 'all' && item.topic.id !== filterTopicId) return false;
      if (filterKind !== 'Todos' && item.material.kind !== filterKind) return false;
      if (q) {
        const matches =
          item.material.title.toLowerCase().includes(q) ||
          item.topic.title.toLowerCase().includes(q) ||
          item.subject.name.toLowerCase().includes(q) ||
          item.subject.code.toLowerCase().includes(q);
        if (!matches) return false;
      }
      return true;
    });
  }, [allCatalogItems, filterSubjectId, filterTopicId, filterKind, searchByName]);

  const countsByKind = useMemo(() => {
    return {
      Resumo: allCatalogItems.filter((i) => i.material.kind === 'Resumo').length,
      Questões: allCatalogItems.filter((i) => i.material.kind === 'Questões').length,
      Flashcards: allCatalogItems.filter((i) => i.material.kind === 'Flashcards').length,
    };
  }, [allCatalogItems]);

  const selectedQuizItems = useMemo(
    () =>
      allCatalogItems.filter(
        (item) =>
          item.material.kind === 'Questões' && selectedQuizIds.includes(item.material.id)
      ),
    [allCatalogItems, selectedQuizIds]
  );

  const selectedQuizQuestionsTotal = useMemo(
    () =>
      selectedQuizItems.reduce(
        (sum, item) => sum + (item.material.questions?.length ?? 0),
        0
      ),
    [selectedQuizItems]
  );

  const handleSubjectFilterChange = (nextSubjectId: string) => {
    setFilterSubjectId(nextSubjectId);
    setFilterTopicId('all');
  };

  const toggleQuizSelection = (materialId: string) => {
    setSelectedQuizIds((prev) =>
      prev.includes(materialId)
        ? prev.filter((id) => id !== materialId)
        : [...prev, materialId]
    );
  };

  const exitActiveSession = () => {
    setFocusMode(false);
    setActiveSession(null);
  };

  // Se uma sessão estiver aberta, renderiza o respectivo modo
  if (activeSession?.mode === 'reading') {
    return (
      <ReadingModeView
        item={activeSession.item}
        focusMode={focusMode}
        onToggleFocusMode={() => setFocusMode(!focusMode)}
        onExit={exitActiveSession}
        onCompleteReading={(payload) => {
          if (!activeSession.item.material.completed) {
            toggleTopicMaterialCompleted(
              payload.subjectId,
              payload.topicId,
              payload.materialId
            );
          }
          recordCompletedStudySession({
            subjectId: payload.subjectId,
            topicId: payload.topicId,
            materialIds: [payload.materialId],
            modality: 'Resumo',
            minutes: payload.minutes,
            startedAtISO: payload.startedAtISO,
          });
        }}
      />
    );
  }

  if (activeSession?.mode === 'quiz') {
    return (
      <QuizModeView
        items={activeSession.items}
        focusMode={focusMode}
        onToggleFocusMode={() => setFocusMode(!focusMode)}
        onExit={exitActiveSession}
        onRecordQuizResult={(payload) =>
          recordCompletedStudySession({
            subjectId: payload.subjectId,
            topicId: payload.topicId,
            materialIds: payload.materialIds,
            quizTitle: payload.quizTitle,
            modality: 'Questões',
            minutes: payload.minutes,
            startedAtISO: payload.startedAtISO,
            totalQuestions: payload.totalQuestions,
            correctAnswers: payload.correctAnswers,
            wrongAnswers: payload.wrongAnswers,
            accuracy: payload.accuracy,
            questionAttempts: payload.questionAttempts,
          })
        }
      />
    );
  }

  if (activeSession?.mode === 'flashcards') {
    return (
      <FlashcardsModeView
        items={activeSession.items}
        focusMode={focusMode}
        onToggleFocusMode={() => setFocusMode(!focusMode)}
        onExit={exitActiveSession}
        onCompleteSession={(payload) =>
          recordCompletedStudySession({
            subjectId: payload.subjectId,
            topicId: payload.topicId,
            materialIds: payload.materialIds,
            modality: 'Flashcards',
            minutes: payload.minutes,
            startedAtISO: payload.startedAtISO,
            cardsReviewed: payload.cardsReviewed,
            selfAssessedKnown: payload.selfAssessedKnown,
            selfAssessedReview: payload.selfAssessedReview,
          })
        }
      />
    );
  }

  const getKindIcon = (kind: TopicMaterialKind) => {
    switch (kind) {
      case 'Questões':
        return HelpCircle;
      case 'Flashcards':
        return Layers;
      case 'Resumo':
      default:
        return BookOpen;
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-[24px] font-bold text-[#344052] leading-8">Estudar</h1>
        <p className="text-[13.5px] text-[#526074] mt-0.5">
          Escolha livremente a disciplina, o tópico e a modalidade que deseja estudar agora.
        </p>
      </div>

      {/* Três modalidades principais de estudo */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <button
          type="button"
          onClick={() => setFilterKind(filterKind === 'Resumo' ? 'Todos' : 'Resumo')}
          aria-pressed={filterKind === 'Resumo'}
          className={`rounded-[10px] p-4 text-left border transition-colors cursor-pointer ${
            filterKind === 'Resumo'
              ? 'bg-[#3B599A] text-white border-[#3B599A]'
              : 'bg-white text-[#344052] border-[#D6DDE6]/70 hover:bg-[#F6F5FA]'
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <BookOpen
              className={`w-5 h-5 ${filterKind === 'Resumo' ? 'text-white' : 'text-[#3B599A]'}`}
            />
            <span
              className={`text-[12px] font-bold tabular-nums ${
                filterKind === 'Resumo' ? 'text-white/90' : 'text-[#526074]'
              }`}
            >
              {countsByKind.Resumo} disponível(is)
            </span>
          </div>
          <h2 className="mt-3 text-[15px] font-bold">Resumos</h2>
          <p
            className={`mt-1 text-[12px] ${
              filterKind === 'Resumo' ? 'text-white/90' : 'text-[#526074]'
            }`}
          >
            Leitura estruturada com acesso às fontes originais.
          </p>
        </button>

        <button
          type="button"
          onClick={() => setFilterKind(filterKind === 'Questões' ? 'Todos' : 'Questões')}
          aria-pressed={filterKind === 'Questões'}
          className={`rounded-[10px] p-4 text-left border transition-colors cursor-pointer ${
            filterKind === 'Questões'
              ? 'bg-[#3B599A] text-white border-[#3B599A]'
              : 'bg-white text-[#344052] border-[#D6DDE6]/70 hover:bg-[#F6F5FA]'
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <HelpCircle
              className={`w-5 h-5 ${filterKind === 'Questões' ? 'text-white' : 'text-[#3B599A]'}`}
            />
            <span
              className={`text-[12px] font-bold tabular-nums ${
                filterKind === 'Questões' ? 'text-white/90' : 'text-[#526074]'
              }`}
            >
              {countsByKind.Questões} conjunto(s)
            </span>
          </div>
          <h2 className="mt-3 text-[15px] font-bold">Questões e simulados</h2>
          <p
            className={`mt-1 text-[12px] ${
              filterKind === 'Questões' ? 'text-white/90' : 'text-[#526074]'
            }`}
          >
            Prática interativa com um ou mais conjuntos reunidos.
          </p>
        </button>

        <button
          type="button"
          onClick={() => setFilterKind(filterKind === 'Flashcards' ? 'Todos' : 'Flashcards')}
          aria-pressed={filterKind === 'Flashcards'}
          className={`rounded-[10px] p-4 text-left border transition-colors cursor-pointer ${
            filterKind === 'Flashcards'
              ? 'bg-[#3B599A] text-white border-[#3B599A]'
              : 'bg-white text-[#344052] border-[#D6DDE6]/70 hover:bg-[#F6F5FA]'
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <Layers
              className={`w-5 h-5 ${filterKind === 'Flashcards' ? 'text-white' : 'text-[#3B599A]'}`}
            />
            <span
              className={`text-[12px] font-bold tabular-nums ${
                filterKind === 'Flashcards' ? 'text-white/90' : 'text-[#526074]'
              }`}
            >
              {countsByKind.Flashcards} conjunto(s)
            </span>
          </div>
          <h2 className="mt-3 text-[15px] font-bold">Flashcards</h2>
          <p
            className={`mt-1 text-[12px] ${
              filterKind === 'Flashcards' ? 'text-white/90' : 'text-[#526074]'
            }`}
          >
            Cartões individuais para revisão ativa no seu ritmo.
          </p>
        </button>
      </div>

      {/* Filtros por disciplina, tópico, tipo e pesquisa por nome */}
      <div className="rounded-[10px] bg-white p-4 border border-[#D6DDE6]/70 space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="relative">
            <Search
              className="w-4 h-4 text-[#526074] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <label htmlFor="study-search-name" className="sr-only">
              Pesquisar material por nome
            </label>
            <input
              id="study-search-name"
              type="search"
              value={searchByName}
              onChange={(e) => setSearchByName(e.target.value)}
              placeholder="Pesquisar por nome..."
              className="w-full min-h-[40px] pl-9 pr-3 py-1.5 rounded-[8px] bg-[#F6F5FA] text-[13.5px] text-[#344052] placeholder:text-[#526074] border border-transparent focus:bg-white focus:border-[#D6DDE6]"
            />
          </div>

          <div>
            <label htmlFor="study-filter-subject" className="sr-only">
              Filtrar por disciplina
            </label>
            <select
              id="study-filter-subject"
              value={filterSubjectId}
              onChange={(e) => handleSubjectFilterChange(e.target.value)}
              className="w-full min-h-[40px] px-3 py-1.5 rounded-[8px] bg-[#F6F5FA] text-[13.5px] text-[#344052] border border-transparent focus:bg-white focus:border-[#D6DDE6]"
            >
              <option value="all">Todas as disciplinas</option>
              {activeSubjects.map((sub) => (
                <option key={sub.id} value={sub.id}>
                  {sub.code} — {sub.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="study-filter-topic" className="sr-only">
              Filtrar por tópico
            </label>
            <select
              id="study-filter-topic"
              value={filterTopicId}
              onChange={(e) => setFilterTopicId(e.target.value)}
              className="w-full min-h-[40px] px-3 py-1.5 rounded-[8px] bg-[#F6F5FA] text-[13.5px] text-[#344052] border border-transparent focus:bg-white focus:border-[#D6DDE6]"
            >
              <option value="all">Todos os tópicos</option>
              {availableTopics.map((top) => (
                <option key={top.id} value={top.id}>
                  {filterSubjectId === 'all' ? `${top.subjectCode} · ` : ''}
                  {top.title}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="study-filter-kind" className="sr-only">
              Filtrar por tipo de material
            </label>
            <select
              id="study-filter-kind"
              value={filterKind}
              onChange={(e) => setFilterKind(e.target.value as MaterialFilterKind)}
              className="w-full min-h-[40px] px-3 py-1.5 rounded-[8px] bg-[#F6F5FA] text-[13.5px] text-[#344052] border border-transparent focus:bg-white focus:border-[#D6DDE6]"
            >
              <option value="Todos">Todos os tipos</option>
              <option value="Resumo">Resumos</option>
              <option value="Questões">Questões e simulados</option>
              <option value="Flashcards">Flashcards</option>
            </select>
          </div>
        </div>

        {/* Barra de simulado combinado quando a estudante seleciona 1+ conjuntos de questões */}
        {selectedQuizItems.length > 0 && (
          <div className="pt-3 border-t border-[#D6DDE6]/70 flex flex-wrap items-center justify-between gap-3">
            <p className="text-[13px] font-semibold text-[#344052] tabular-nums">
              {selectedQuizItems.length} conjunto(s) selecionado(s) · {selectedQuizQuestionsTotal}{' '}
              questão(ões)
            </p>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setSelectedQuizIds([])}
                className="lt-btn lt-btn--subtle !min-h-[36px] !px-3.5"
              >
                Limpar seleção
              </button>
              <button
                type="button"
                onClick={() => setActiveSession({ mode: 'quiz', items: selectedQuizItems })}
                className="lt-btn lt-btn--primary !min-h-[36px] !py-1.5 !px-4 text-[13px]"
              >
                <Play className="w-3.5 h-3.5 fill-current" />
                <span>Iniciar simulado selecionado</span>
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Lista de materiais provenientes de Disciplinas */}
      {filteredItems.length === 0 ? (
        <div className="rounded-[10px] bg-white p-8 text-center border border-[#D6DDE6]/70 space-y-3">
          <BookOpen className="w-6 h-6 text-[#7C90BC] mx-auto" />
          <p className="text-[15px] font-semibold text-[#344052]">
            {allCatalogItems.length === 0
              ? 'Nenhum material de estudo disponível ainda'
              : 'Nenhum material corresponde aos filtros selecionados'}
          </p>
          <p className="text-[13px] text-[#526074] max-w-[46ch] mx-auto">
            {allCatalogItems.length === 0
              ? 'Os resumos, questões e flashcards gerados nos tópicos da aba Disciplinas aparecerão aqui.'
              : 'Altere os filtros de disciplina, tópico, tipo ou pesquisa para visualizar outros conteúdos.'}
          </p>
          {allCatalogItems.length === 0 && (
            <button
              type="button"
              onClick={() => setActiveRoute('subjects')}
              className="mt-2 lt-btn lt-btn--primary !min-h-[40px] !px-5 text-[13px]"
            >
              Ir para Disciplinas
            </button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filteredItems.map((item) => {
            const { material, subject, topic } = item;
            const Icon = getKindIcon(material.kind);
            const isQuiz = material.kind === 'Questões';
            const isQuizSelected = selectedQuizIds.includes(material.id);

            const detailLabel =
              material.kind === 'Questões'
                ? `${material.questions?.length ?? 0} questões`
                : material.kind === 'Flashcards'
                  ? `${material.flashcards?.length ?? 0} flashcards`
                  : `${material.summaryPoints?.length ?? 1} pontos-chave`;

            return (
              <article
                key={material.id}
                className={`rounded-[10px] bg-white p-5 border flex flex-col justify-between gap-4 transition-colors ${
                  isQuizSelected ? 'border-[#3B599A] bg-[#F6F5FA]/50' : 'border-[#D6DDE6]/70'
                }`}
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-start gap-3 min-w-0">
                      <div className="w-10 h-10 rounded-[10px] bg-[#EAF0F5] text-[#3B599A] grid place-items-center shrink-0">
                        <Icon className="w-4 h-4" />
                      </div>
                      <div className="min-w-0">
                        <p className="text-[12px] font-semibold text-[#526074] truncate">
                          {subject.code} · {topic.title}
                        </p>
                        <h3 className="text-[15px] font-bold text-[#344052] leading-5 mt-0.5">
                          {material.title}
                        </h3>
                      </div>
                    </div>

                    {isQuiz && (
                      <button
                        type="button"
                        onClick={() => toggleQuizSelection(material.id)}
                        aria-pressed={isQuizSelected}
                        aria-label={
                          isQuizSelected
                            ? `Remover ${material.title} do simulado combinado`
                            : `Selecionar ${material.title} para simulado combinado`
                        }
                        className={`w-6 h-6 rounded-[6px] border grid place-items-center shrink-0 transition-colors cursor-pointer ${
                          isQuizSelected
                            ? 'bg-[#3B599A] border-[#3B599A] text-white'
                            : 'bg-white border-[#697484] hover:border-[#3B599A]'
                        }`}
                      >
                        {isQuizSelected && <Check className="w-3.5 h-3.5" strokeWidth={2.8} />}
                      </button>
                    )}
                  </div>

                  <p className="text-[12.5px] text-[#526074] tabular-nums">
                    {material.kind} · {detailLabel} · {formatDateDots(material.createdAt)}
                  </p>
                </div>

                <div className="pt-3 border-t border-[#D6DDE6]/70 flex items-center justify-between gap-3">
                  <span className="text-[12px] text-[#526074] truncate">
                    {material.isDemo ? 'Demonstrativo fictício' : 'Material do tópico'}
                  </span>

                  <button
                    type="button"
                    onClick={() => {
                      if (material.kind === 'Resumo') {
                        setActiveSession({ mode: 'reading', item });
                      } else if (material.kind === 'Questões') {
                        setActiveSession({ mode: 'quiz', items: [item] });
                      } else {
                        setActiveSession({ mode: 'flashcards', items: [item] });
                      }
                    }}
                    className="lt-btn lt-btn--primary !min-h-[36px] !py-1.5 !px-4 text-[12.5px]"
                  >
                    <Play className="w-3.5 h-3.5 fill-current" />
                    <span>
                      {material.kind === 'Resumo'
                        ? 'Ler resumo'
                        : material.kind === 'Questões'
                          ? 'Resolver'
                          : 'Estudar cartões'}
                    </span>
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {state.isDemoData && (
        <p className="text-[12px] text-[#526074] text-right">{DEMO_DATA_LABEL}</p>
      )}
    </div>
  );
}

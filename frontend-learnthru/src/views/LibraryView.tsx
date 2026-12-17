import {PrivatePdfLink} from '../components/study/PrivatePdfLink';
import React, { useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  CheckCircle2,
  ExternalLink,
  FileText,
  Film,
  HelpCircle,
  Layers,
  ListChecks,
  Network,
  Plus,
  Star,
  Upload,
} from 'lucide-react';
import { useStudy } from '../context/StudyContext';
import { DEMO_DATA_LABEL } from '../data/initialData';
import { academicWorkspaceService } from '../services/academicWorkspaceService';
import {
  MaterialType,
  StudyMaterial,
  Subject,
  SubjectTopic,
  TopicQuestionItem,
  TopicSource,
  TopicStudyMaterial,
} from '../types/study';
import { formatDateDots, getTodayInSaoPauloISO } from '../utils/date';
import { FlashcardsModeView } from '../components/study/FlashcardsModeView';
import { QuizModeView } from '../components/study/QuizModeView';
import { ReadingModeView, StudyCatalogItem } from '../components/study/ReadingModeView';
import { Modal } from '../components/ui/Modal';

const TYPE_FILTERS: Array<'Todos' | MaterialType> = [
  'Todos',
  'PDF',
  'Resumo',
  'Questões',
  'Flashcards',
  'Vídeo',
  'Lista',
  'Mapa Mental',
];

type LibraryEntry =
  | {
      kind: 'pdf';
      key: string;
      id: string;
      type: 'PDF';
      title: string;
      subtitle: string;
      updatedAt: string;
      favorite: boolean;
      completed: boolean;
      isDemo?: boolean;
      subject: Subject;
      topic: SubjectTopic;
      source: TopicSource;
    }
  | {
      kind: 'topic_material';
      key: string;
      id: string;
      type: 'Resumo' | 'Questões' | 'Flashcards';
      title: string;
      subtitle: string;
      updatedAt: string;
      favorite: boolean;
      completed: boolean;
      isDemo?: boolean;
      subject: Subject;
      topic: SubjectTopic;
      material: TopicStudyMaterial;
      linkedSources: TopicSource[];
    }
  | {
      kind: 'optional_material';
      key: string;
      id: string;
      type: 'Vídeo' | 'Lista' | 'Mapa Mental';
      title: string;
      subtitle: string;
      updatedAt: string;
      favorite: boolean;
      completed: boolean;
      isDemo?: boolean;
      subject?: Subject;
      topic?: SubjectTopic;
      material: StudyMaterial;
    };

export function LibraryView() {
  const {
    remote,
    state,
    searchQuery,
    focusMode,
    setFocusMode,
    toggleTopicSourceFavorite,
    toggleTopicSourceCompleted,
    toggleTopicMaterialFavorite,
    toggleTopicMaterialCompleted,
    toggleMaterialFavorite,
    toggleMaterialCompleted,
    addTopicSources,
    addTopicMaterial,
    addMaterial,
    recordCompletedStudySession,
  } = useStudy();

  const [selectedType, setSelectedType] = useState<'Todos' | MaterialType>('Todos');
  const [selectedSubject, setSelectedSubject] = useState<string>('all');
  const [onlyFavorites, setOnlyFavorites] = useState(false);

  // Visualizadores dedicados conforme tipo
  const [activePdfEntry, setActivePdfEntry] = useState<Extract<LibraryEntry, { kind: 'pdf' }> | null>(null);
  const [activeStudyViewer, setActiveStudyViewer] = useState<{
    mode: 'Resumo' | 'Questões' | 'Flashcards';
    item: StudyCatalogItem;
  } | null>(null);
  const [activeOptionalEntry, setActiveOptionalEntry] = useState<
    Extract<LibraryEntry, { kind: 'optional_material' }> | null
  >(null);

  // Modal de adição de material vinculado a disciplina e tópico
  const [isAddOpen, setIsAddOpen] = useState(false);
  const firstActiveSubject = useMemo(
    () => state.subjects.find((s) => !s.archived) ?? state.subjects[0],
    [state.subjects]
  );
  const [matSubjectId, setMatSubjectId] = useState(firstActiveSubject?.id ?? '');
  const [matTopicId, setMatTopicId] = useState(
    firstActiveSubject?.topics.find((t) => !t.archived)?.id ?? ''
  );
  const [matType, setMatType] = useState<MaterialType>('PDF');
  const [matTitle, setMatTitle] = useState('');
  const [matSize, setMatSize] = useState('');
  const [matDesc, setMatDesc] = useState('');
  const [matSnippet, setMatSnippet] = useState('');
  const [matExternalUrl, setMatExternalUrl] = useState('');
  const [matPdfFile, setMatPdfFile] = useState<File | null>(null);
  // Campos simples para criação de Questões ou Flashcards manuais
  const [qPrompt, setQPrompt] = useState('');
  const [qOptA, setQOptA] = useState('');
  const [qOptB, setQOptB] = useState('');
  const [qOptC, setQOptC] = useState('');
  const [qCorrectIndex, setQCorrectIndex] = useState(0);
  const [qExplanation, setQExplanation] = useState('');
  const [fcFront, setFcFront] = useState('');
  const [fcBack, setFcBack] = useState('');
  const [matError, setMatError] = useState('');
  const pdfInputRef = useRef<HTMLInputElement | null>(null);

  const activeSubjects = useMemo(
    () => state.subjects.filter((s) => !s.archived),
    [state.subjects]
  );

  const availableTopicsForModal = useMemo(() => {
    const sub = state.subjects.find((s) => s.id === matSubjectId);
    return (sub?.topics ?? []).filter((t) => !t.archived);
  }, [state.subjects, matSubjectId]);

  // Catálogo unificado sem duplicação: PDFs + Materiais de Estudo de Disciplinas/Estudar + Formatos opcionais
  const unifiedEntries = useMemo<LibraryEntry[]>(() => {
    const entries: LibraryEntry[] = [];

    for (const sub of state.subjects) {
      if (sub.archived) continue;
      for (const top of sub.topics) {
        if (top.archived) continue;

        const sources = top.sources ?? [];
        for (const src of sources) {
          entries.push({
            kind: 'pdf',
            key: `pdf-${src.id}`,
            id: src.id,
            type: 'PDF',
            title: src.title,
            subtitle: `${src.fileName} · ${src.sizeLabel}${src.pageCount ? ` · ${src.pageCount} págs` : ''}`,
            updatedAt: src.uploadedAt,
            favorite: Boolean(src.favorite),
            completed: Boolean(src.completed),
            isDemo: src.isDemo,
            subject: sub,
            topic: top,
            source: src,
          });
        }

        const topicMats = top.generatedMaterials ?? [];
        for (const tmat of topicMats) {
          const linkedSources = sources.filter((s) => tmat.sourceIds.includes(s.id));
          const detailCount =
            tmat.kind === 'Questões'
              ? `${tmat.questions?.length ?? 0} questões`
              : tmat.kind === 'Flashcards'
                ? `${tmat.flashcards?.length ?? 0} flashcards`
                : `${tmat.summaryPoints?.length ?? 1} pontos-chave`;
          entries.push({
            kind: 'topic_material',
            key: `tmat-${tmat.id}`,
            id: tmat.id,
            type: tmat.kind,
            title: tmat.title,
            subtitle: `${detailCount} · Fontes: ${tmat.sourceTitles.join(', ') || top.title}`,
            updatedAt: tmat.createdAt,
            favorite: Boolean(tmat.favorite),
            completed: Boolean(tmat.completed),
            isDemo: tmat.isDemo,
            subject: sub,
            topic: top,
            material: tmat,
            linkedSources,
          });
        }
      }
    }

    // Formatos opcionais preparados (sem duplicar PDF/Resumo/Questões/Flashcards)
    for (const mat of state.materials) {
      if (mat.type !== 'Vídeo' && mat.type !== 'Lista' && mat.type !== 'Mapa Mental') {
        continue;
      }
      const sub = state.subjects.find((s) => s.id === mat.subjectId);
      if (sub?.archived) continue;
      const top = sub?.topics.find((t) => t.id === mat.topicId && !t.archived);
      entries.push({
        kind: 'optional_material',
        key: `opt-${mat.id}`,
        id: mat.id,
        type: mat.type,
        title: mat.title,
        subtitle: mat.description,
        updatedAt: mat.updatedAt,
        favorite: mat.favorite,
        completed: mat.completed,
        isDemo: mat.isDemo,
        subject: sub,
        topic: top,
        material: mat,
      });
    }

    return entries;
  }, [state.subjects, state.materials]);

  const filteredEntries = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return unifiedEntries.filter((entry) => {
      if (selectedType !== 'Todos' && entry.type !== selectedType) return false;
      if (selectedSubject !== 'all' && entry.subject?.id !== selectedSubject) return false;
      if (onlyFavorites && !entry.favorite) return false;
      if (q) {
        const match =
          entry.title.toLowerCase().includes(q) ||
          entry.subtitle.toLowerCase().includes(q) ||
          (entry.subject?.name.toLowerCase().includes(q) ?? false) ||
          (entry.topic?.title.toLowerCase().includes(q) ?? false);
        if (!match) return false;
      }
      return true;
    });
  }, [unifiedEntries, selectedType, selectedSubject, onlyFavorites, searchQuery]);

  const getTypeIcon = (type: MaterialType) => {
    switch (type) {
      case 'Vídeo':
        return Film;
      case 'Lista':
        return ListChecks;
      case 'Mapa Mental':
        return Network;
      case 'Resumo':
        return BookOpen;
      case 'Questões':
        return HelpCircle;
      case 'Flashcards':
        return Layers;
      case 'PDF':
      default:
        return FileText;
    }
  };

  const handleToggleFavorite = (entry: LibraryEntry) => {
    if (entry.kind === 'pdf') {
      toggleTopicSourceFavorite(entry.subject.id, entry.topic.id, entry.source.id);
    } else if (entry.kind === 'topic_material') {
      toggleTopicMaterialFavorite(entry.subject.id, entry.topic.id, entry.material.id);
    } else {
      toggleMaterialFavorite(entry.material.id);
    }
  };

  const handleToggleCompleted = (entry: LibraryEntry) => {
    if (entry.kind === 'pdf') {
      toggleTopicSourceCompleted(entry.subject.id, entry.topic.id, entry.source.id);
    } else if (entry.kind === 'topic_material') {
      toggleTopicMaterialCompleted(entry.subject.id, entry.topic.id, entry.material.id);
    } else {
      toggleMaterialCompleted(entry.material.id);
    }
  };

  const handleOpenEntry = (entry: LibraryEntry) => {
    if (entry.kind === 'pdf') {
      setActivePdfEntry(entry);
      return;
    }
    if (entry.kind === 'topic_material') {
      setActiveStudyViewer({
        mode: entry.type,
        item: {
          material: entry.material,
          subject: entry.subject,
          topic: entry.topic,
          linkedSources: entry.linkedSources,
        },
      });
      return;
    }
    setActiveOptionalEntry(entry);
  };

  const openAddModal = () => {
    const defaultSub =
      (selectedSubject !== 'all'
        ? activeSubjects.find((s) => s.id === selectedSubject)
        : undefined) ?? activeSubjects[0];
    const defaultTop = defaultSub?.topics.find((t) => !t.archived);

    setMatSubjectId(defaultSub?.id ?? '');
    setMatTopicId(defaultTop?.id ?? '');
    setMatType(selectedType !== 'Todos' ? selectedType : 'PDF');
    setMatTitle('');
    setMatSize('');
    setMatDesc('');
    setMatSnippet('');
    setMatExternalUrl('');
    setMatPdfFile(null);
    setQPrompt('');
    setQOptA('');
    setQOptB('');
    setQOptC('');
    setQCorrectIndex(0);
    setQExplanation('');
    setFcFront('');
    setFcBack('');
    setMatError('');
    setIsAddOpen(true);
  };

  const handleCreateMaterial = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!matSubjectId) {
      setMatError('Selecione uma disciplina.');
      return;
    }
    if (!matTopicId) {
      setMatError('Selecione um tópico correspondente nesta disciplina.');
      return;
    }

    const todayISO = getTodayInSaoPauloISO();
    const targetSub = state.subjects.find((s) => s.id === matSubjectId);
    const targetTopic = targetSub?.topics.find((t) => t.id === matTopicId);
    if (!targetSub || !targetTopic) {
      setMatError('Disciplina ou tópico selecionado não encontrado.');
      return;
    }

    if (matType === 'PDF') {
      if (!matPdfFile) {
        setMatError('Selecione um arquivo PDF válido para adicionar às fontes do tópico.');
        return;
      }
      const source = await academicWorkspaceService.uploadPdfSource(targetTopic.id, matPdfFile);
      if (matTitle.trim()) {
        source.title = matTitle.trim();
      }
      source.uploadedAt = todayISO;
      addTopicSources(targetSub.id, targetTopic.id, [source]);
      setIsAddOpen(false);
      return;
    }

    if (!matTitle.trim()) {
      setMatError('Informe o título do material.');
      return;
    }

    if (matType === 'Resumo') {
      const body =
        matSnippet.trim() ||
        `# ${matTitle.trim()}\n\n${matDesc.trim() || 'Resumo adicionado pela Biblioteca.'}`;
      addTopicMaterial(targetSub.id, targetTopic.id, {
        id: `tmat-${Date.now()}`,
        topicId: targetTopic.id,
        kind: 'Resumo',
        title: matTitle.trim(),
        createdAt: todayISO,
        sourceIds: [],
        sourceTitles: [targetTopic.title],
        summaryBody: body,
        summaryPoints: matDesc.trim() ? [matDesc.trim()] : [],
        isDemo: false,
      });
      setIsAddOpen(false);
      return;
    }

    if (matType === 'Questões') {
      if (!qPrompt.trim() || !qOptA.trim() || !qOptB.trim()) {
        setMatError('Informe o enunciado e ao menos duas alternativas para a questão.');
        return;
      }
      const options = [qOptA.trim(), qOptB.trim()];
      if (qOptC.trim()) options.push(qOptC.trim());
      const safeCorrect = Math.min(qCorrectIndex, options.length - 1);
      const question: TopicQuestionItem = {
        id: `q-${Date.now()}`,
        prompt: qPrompt.trim(),
        options,
        correctIndex: safeCorrect,
        explanation: qExplanation.trim() || 'Resposta registrada pela estudante.',
      };
      addTopicMaterial(targetSub.id, targetTopic.id, {
        id: `tmat-${Date.now()}`,
        topicId: targetTopic.id,
        kind: 'Questões',
        title: matTitle.trim(),
        createdAt: todayISO,
        sourceIds: [],
        sourceTitles: [targetTopic.title],
        questions: [question],
        isDemo: false,
      });
      setIsAddOpen(false);
      return;
    }

    if (matType === 'Flashcards') {
      if (!fcFront.trim() || !fcBack.trim()) {
        setMatError('Preencha a frente e o verso do flashcard.');
        return;
      }
      addTopicMaterial(targetSub.id, targetTopic.id, {
        id: `tmat-${Date.now()}`,
        topicId: targetTopic.id,
        kind: 'Flashcards',
        title: matTitle.trim(),
        createdAt: todayISO,
        sourceIds: [],
        sourceTitles: [targetTopic.title],
        flashcards: [
          {
            id: `fc-${Date.now()}`,
            front: fcFront.trim(),
            back: fcBack.trim(),
          },
        ],
        isDemo: false,
      });
      setIsAddOpen(false);
      return;
    }

    // Formatos opcionais: Vídeo, Lista, Mapa Mental
    addMaterial({
      subjectId: targetSub.id,
      topicId: targetTopic.id,
      title: matTitle.trim(),
      type: matType,
      durationOrSize:
        matSize.trim() ||
        (matType === 'Vídeo' ? 'Referência externa' : matType === 'Lista' ? 'Lista de exercícios' : 'Mapa Mental'),
      description:
        matDesc.trim() || `Material complementar vinculado a ${targetTopic.title}.`,
      contentSnippet:
        matSnippet.trim() || 'Anotações e referências pessoais adicionadas na Biblioteca.',
      externalUrl: matExternalUrl.trim() || undefined,
    });
    setIsAddOpen(false);
  };

  // Se a estudante abriu um Resumo, Questões ou Flashcards no visualizador dedicado
  if (activeStudyViewer) {
    const exitViewer = () => {
      setFocusMode(false);
      setActiveStudyViewer(null);
    };

    if (activeStudyViewer.mode === 'Resumo') {
      return (
        <ReadingModeView
          item={activeStudyViewer.item}
          focusMode={focusMode}
          onToggleFocusMode={() => setFocusMode(!focusMode)}
          onExit={exitViewer}
          onCompleteReading={(payload) => {
            if (!activeStudyViewer.item.material.completed) {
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

    if (activeStudyViewer.mode === 'Questões') {
      return (
        <QuizModeView
          items={[activeStudyViewer.item]}
          focusMode={focusMode}
          onToggleFocusMode={() => setFocusMode(!focusMode)}
          onExit={exitViewer}
          onRecordQuizResult={(payload) => {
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
            });
          }}
        />
      );
    }

    return (
      <FlashcardsModeView
        items={[activeStudyViewer.item]}
        focusMode={focusMode}
        onToggleFocusMode={() => setFocusMode(!focusMode)}
        onExit={exitViewer}
        onCompleteSession={(payload) => {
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
          });
        }}
      />
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-[24px] font-bold text-[#344052] leading-8">Biblioteca</h1>
          <p className="text-[13.5px] text-[#526074] mt-0.5">
            Consulte PDFs originais, resumos, questões, flashcards e formatos complementares das suas disciplinas.
          </p>
        </div>

        <button disabled={remote}
          type="button"
          onClick={openAddModal}
          className="lt-btn lt-btn--primary self-start sm:self-auto"
        >
          <Plus className="w-4 h-4" />
          <span>Adicionar Material</span>
        </button>
      </div>

      {/* Barra de filtros */}
      <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3 bg-white p-3 rounded-[10px] border border-[#D6DDE6]/70">
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 xl:pb-0">
          {TYPE_FILTERS.map((type) => {
            const active = selectedType === type;
            return (
              <button
                key={type}
                type="button"
                onClick={() => setSelectedType(type)}
                className={`px-3 py-1.5 rounded-[8px] text-[13px] font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#3B599A] text-white'
                    : 'bg-[#F6F5FA] text-[#526074] hover:text-[#344052] hover:bg-[#EAF0F5]'
                }`}
              >
                {type}
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <label htmlFor="lib-sub-filter" className="sr-only">
            Filtrar por disciplina
          </label>
          <select
            id="lib-sub-filter"
            value={selectedSubject}
            onChange={(e) => setSelectedSubject(e.target.value)}
            className="min-h-[38px] px-3 py-1.5 rounded-[8px] border border-[#D6DDE6] bg-[#F6F5FA] text-[13px] font-medium text-[#344052]"
          >
            <option value="all">Todas as disciplinas</option>
            {activeSubjects.map((sub) => (
              <option key={sub.id} value={sub.id}>
                {sub.code} — {sub.name}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={() => setOnlyFavorites((v) => !v)}
            aria-pressed={onlyFavorites}
            className={`inline-flex items-center gap-1.5 min-h-[38px] px-3 py-1.5 rounded-[8px] text-[13px] font-semibold whitespace-nowrap cursor-pointer transition-colors ${
              onlyFavorites
                ? 'bg-[#F08B94] text-[#17263E]'
                : 'bg-[#F6F5FA] text-[#526074] hover:text-[#344052]'
            }`}
          >
            <Star className={`w-3.5 h-3.5 ${onlyFavorites ? 'fill-current' : ''}`} />
            <span>Favoritos</span>
          </button>
        </div>
      </div>

      {/* Grade de materiais unificada */}
      {filteredEntries.length === 0 ? (
        <div className="rounded-[10px] bg-white p-8 text-center border border-[#D6DDE6]/70">
          <p className="text-[15px] font-semibold text-[#344052]">Nenhum material encontrado</p>
          <p className="text-[13px] text-[#526074] mt-1">
            Ajuste os filtros aplicados ou adicione um novo material em uma disciplina e tópico.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filteredEntries.map((entry) => {
            const Icon = getTypeIcon(entry.type);
            const openLabel =
              entry.type === 'PDF'
                ? 'Abrir documento'
                : entry.type === 'Resumo'
                  ? 'Ler resumo'
                  : entry.type === 'Questões'
                    ? 'Abrir simulado'
                    : entry.type === 'Flashcards'
                      ? 'Abrir cartões'
                      : 'Abrir anotações';

            return (
              <article
                key={entry.key}
                className="rounded-[10px] bg-white p-5 border border-[#D6DDE6]/70 flex flex-col justify-between gap-4 hover:shadow-[0_6px_14px_rgba(47,64,100,0.09)] transition-shadow"
              >
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-10 h-10 rounded-[10px] bg-[#EAF0F5] text-[#3B599A] grid place-items-center shrink-0">
                        <Icon className="w-5 h-5" />
                      </div>
                      <div className="min-w-0">
                        <p className="text-[12px] font-medium text-[#526074] truncate">
                          {entry.subject?.code ?? 'EST'}
                          {entry.topic ? ` · ${entry.topic.title}` : ''} · {entry.type}
                        </p>
                        <h2 className="text-[15px] font-bold text-[#344052] leading-5 mt-0.5">
                          {entry.title}
                        </h2>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => handleToggleFavorite(entry)}
                      aria-label={entry.favorite ? 'Remover dos favoritos' : 'Marcar como favorito'}
                      className={`w-9 h-9 rounded-[8px] grid place-items-center shrink-0 cursor-pointer transition-colors ${
                        entry.favorite
                          ? 'bg-[#FCE8EC] text-[#A52F48]'
                          : 'text-[#526074] hover:bg-[#F6F5FA]'
                      }`}
                    >
                      <Star className={`w-4 h-4 ${entry.favorite ? 'fill-current' : ''}`} />
                    </button>
                  </div>

                  <p className="mt-3 text-[13px] text-[#526074] leading-5 line-clamp-2">
                    {entry.subtitle}
                  </p>
                </div>

                <div className="pt-3 border-t border-[#D6DDE6]/70 flex items-center justify-between gap-3">
                  <button
                    type="button"
                    onClick={() => handleToggleCompleted(entry)}
                    className="inline-flex items-center gap-2 text-[12.5px] font-semibold text-[#344052] hover:text-[#3B599A] cursor-pointer"
                  >
                    <CheckCircle2
                      className={`w-4 h-4 ${entry.completed ? 'text-[#7C90BC]' : 'text-[#A3B1D5]'}`}
                    />
                    <span>{entry.completed ? 'Concluído' : 'Marcar leitura'}</span>
                  </button>

                  <div className="flex items-center gap-3">
                    <span className="text-[11.5px] text-[#526074] tabular-nums hidden sm:inline">
                      {formatDateDots(entry.updatedAt)}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleOpenEntry(entry)}
                      className="lt-btn lt-btn--primary !min-h-[36px] !py-1.5 !px-4 text-[12.5px]"
                    >
                      {openLabel}
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {state.isDemoData && (
        <p className="text-[12px] text-[#526074] text-right">
          {DEMO_DATA_LABEL} · Todos os materiais compartilham a mesma base de Disciplinas e Estudar.
        </p>
      )}

      {/* Leitor de Documento PDF */}
      <Modal
        open={Boolean(activePdfEntry)}
        onClose={() => setActivePdfEntry(null)}
        title={activePdfEntry?.title ?? 'Documento PDF'}
        footer={
          activePdfEntry && (
            <>
              <button
                type="button"
                onClick={() => {
                  toggleTopicSourceCompleted(
                    activePdfEntry.subject.id,
                    activePdfEntry.topic.id,
                    activePdfEntry.source.id
                  );
                  setActivePdfEntry((prev) =>
                    prev ? { ...prev, completed: !prev.completed } : null
                  );
                }}
                className="lt-btn lt-btn--secondary !min-h-[40px] !px-5 text-[13px]"
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>{activePdfEntry.completed ? 'Desmarcar leitura' : 'Marcar como lido'}</span>
              </button>
              <button
                type="button"
                onClick={() => setActivePdfEntry(null)}
                className="lt-btn lt-btn--primary !min-h-[40px] !px-5 text-[13px]"
              >
                Fechar
              </button>
            </>
          )
        }
      >
        {activePdfEntry && (
          <div className="space-y-4">
            <div className="text-[12.5px] font-semibold text-[#526074] space-y-1">
              <p>
                {activePdfEntry.subject.name} · {activePdfEntry.topic.title}
              </p>
              <p className="tabular-nums">
                Arquivo: {activePdfEntry.source.fileName} · {activePdfEntry.source.sizeLabel}
                {activePdfEntry.source.pageCount
                  ? ` · ${activePdfEntry.source.pageCount} páginas`
                  : ''}
              </p>
            </div>

            {!activePdfEntry.source.isDemo && !activePdfEntry.source.localObjectUrl ? <PrivatePdfLink source={activePdfEntry.source}/> : activePdfEntry.source.localObjectUrl ? (
              <div className="space-y-2">
                <div className="rounded-[10px] overflow-hidden border border-[#D6DDE6] bg-[#F6F5FA]">
                  <iframe
                    src={activePdfEntry.source.localObjectUrl}
                    title={`Leitor PDF: ${activePdfEntry.title}`}
                    className="w-full h-[400px]"
                  />
                </div>
                <a
                  href={activePdfEntry.source.localObjectUrl}
                  download={activePdfEntry.source.fileName}
                  className="inline-flex items-center gap-1.5 text-[12.5px] font-semibold text-[#3B599A] hover:underline"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span>Baixar arquivo PDF original</span>
                </a>
              </div>
            ) : (
              <div className="rounded-[10px] bg-[#F6F5FA] p-4 border border-[#D6DDE6]/70 space-y-2">
                <p className="text-[12px] font-bold text-[#3B599A]">
                  Registro documental demonstrativo (arquivo PDF binário não anexado)
                </p>
                <p className="text-[13px] text-[#526074] leading-5">
                  Este item representa um PDF de exemplo cadastrado nos dados demonstrativos. Para visualizar páginas reais no leitor de documentos, envie um arquivo PDF do seu dispositivo.
                </p>
                <div className="pt-2 border-t border-[#D6DDE6]/70">
                  <p className="text-[11.5px] font-semibold text-[#526074] mb-1">
                    Nota descritiva do documento:
                  </p>
                  <p className="text-[13.5px] text-[#344052] leading-6">
                    {activePdfEntry.source.previewText}
                  </p>
                </div>
              </div>
            )}
          </div>
        )}
      </Modal>

      {/* Visualizador honesto de formatos opcionais (Vídeo, Lista, Mapa Mental) */}
      <Modal
        open={Boolean(activeOptionalEntry)}
        onClose={() => setActiveOptionalEntry(null)}
        title={activeOptionalEntry?.title ?? 'Material complementar'}
        footer={
          activeOptionalEntry && (
            <>
              <button
                type="button"
                onClick={() => {
                  toggleMaterialCompleted(activeOptionalEntry.material.id);
                  setActiveOptionalEntry((prev) =>
                    prev ? { ...prev, completed: !prev.completed } : null
                  );
                }}
                className="lt-btn lt-btn--secondary !min-h-[40px] !px-5 text-[13px]"
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>
                  {activeOptionalEntry.completed ? 'Desmarcar leitura' : 'Marcar como concluído'}
                </span>
              </button>
              <button
                type="button"
                onClick={() => setActiveOptionalEntry(null)}
                className="lt-btn lt-btn--primary !min-h-[40px] !px-5 text-[13px]"
              >
                Fechar
              </button>
            </>
          )
        }
      >
        {activeOptionalEntry && (
          <div className="space-y-4">
            <div className="text-[12.5px] font-semibold text-[#526074]">
              {activeOptionalEntry.subject?.name ?? 'Estudos'}
              {activeOptionalEntry.topic ? ` · ${activeOptionalEntry.topic.title}` : ''} ·{' '}
              {activeOptionalEntry.type} · {activeOptionalEntry.material.durationOrSize}
            </div>

            <p className="text-[14px] text-[#344052] leading-6">
              {activeOptionalEntry.material.description}
            </p>

            {activeOptionalEntry.type === 'Vídeo' && (
              <div className="rounded-[10px] bg-[#EAF0F5] p-3.5 text-[12.5px] text-[#25354F] leading-5">
                Formato complementar preparado para referência pessoal. A reprodução integrada de vídeo não está conectada nesta versão local.
                {activeOptionalEntry.material.externalUrl && (
                  <a
                    href={activeOptionalEntry.material.externalUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="mt-2 inline-flex items-center gap-1.5 font-bold text-[#3B599A] hover:underline"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    <span>Abrir link externo informado</span>
                  </a>
                )}
              </div>
            )}

            <div className="rounded-[10px] bg-[#F6F5FA] p-4 border border-[#D6DDE6]/70">
              <p className="text-[12px] font-bold text-[#3B599A] mb-1.5">
                Anotações da estudante
              </p>
              <p className="text-[13.5px] text-[#344052] leading-6 whitespace-pre-line">
                {activeOptionalEntry.material.contentSnippet}
              </p>
            </div>
          </div>
        )}
      </Modal>

      {/* Modal: Adicionar Material vinculado a Disciplina e Tópico */}
      <Modal
        open={isAddOpen}
        onClose={() => setIsAddOpen(false)}
        title="Adicionar material à Biblioteca"
      >
        <form onSubmit={handleCreateMaterial} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="mat-sub" className="block text-[13px] font-semibold text-[#344052] mb-1.5">
                Disciplina
              </label>
              <select
                id="mat-sub"
                value={matSubjectId}
                onChange={(e) => {
                  const nextSubId = e.target.value;
                  setMatSubjectId(nextSubId);
                  const nextSub = state.subjects.find((s) => s.id === nextSubId);
                  const firstTopic = nextSub?.topics.find((t) => !t.archived);
                  setMatTopicId(firstTopic?.id ?? '');
                  setMatError('');
                }}
                className="w-full min-h-[44px] px-3 py-2 border border-[#697484] rounded-[10px] text-[14px] bg-white text-[#344052]"
              >
                {activeSubjects.map((sub) => (
                  <option key={sub.id} value={sub.id}>
                    {sub.code} — {sub.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="mat-topic" className="block text-[13px] font-semibold text-[#344052] mb-1.5">
                Tópico
              </label>
              <select
                id="mat-topic"
                value={matTopicId}
                onChange={(e) => {
                  setMatTopicId(e.target.value);
                  setMatError('');
                }}
                className="w-full min-h-[44px] px-3 py-2 border border-[#697484] rounded-[10px] text-[14px] bg-white text-[#344052]"
              >
                {availableTopicsForModal.length === 0 ? (
                  <option value="">Nenhum tópico ativo nesta disciplina</option>
                ) : (
                  availableTopicsForModal.map((top) => (
                    <option key={top.id} value={top.id}>
                      {top.title}
                    </option>
                  ))
                )}
              </select>
            </div>
          </div>

          <div>
            <label htmlFor="mat-type" className="block text-[13px] font-semibold text-[#344052] mb-1.5">
              Tipo de material
            </label>
            <select
              id="mat-type"
              value={matType}
              onChange={(e) => {
                setMatType(e.target.value as MaterialType);
                setMatError('');
              }}
              className="w-full min-h-[44px] px-3 py-2 border border-[#697484] rounded-[10px] text-[14px] bg-white text-[#344052]"
            >
              <option value="PDF">PDF (Fonte original)</option>
              <option value="Resumo">Resumo (Markdown)</option>
              <option value="Questões">Questões (Simulado)</option>
              <option value="Flashcards">Flashcards</option>
              <option value="Vídeo">Vídeo (Referência opcional)</option>
              <option value="Lista">Lista (Opcional)</option>
              <option value="Mapa Mental">Mapa Mental (Opcional)</option>
            </select>
          </div>

          {matType === 'PDF' ? (
            <div className="space-y-3">
              <div>
                <span className="block text-[13px] font-semibold text-[#344052] mb-1.5">
                  Arquivo PDF
                </span>
                <input
                  ref={pdfInputRef}
                  type="file"
                  accept="application/pdf,.pdf"
                  onChange={(e) => {
                    const file = e.target.files?.[0] ?? null;
                    setMatPdfFile(file);
                    if (file && !matTitle.trim()) {
                      setMatTitle(file.name.replace(/\.pdf$/i, ''));
                    }
                    setMatError('');
                  }}
                  className="sr-only"
                />
                <button
                  type="button"
                  onClick={() => pdfInputRef.current?.click()}
                  className="w-full min-h-[48px] px-4 py-2.5 rounded-[10px] border border-dashed border-[#3B599A] bg-[#F6F5FA] hover:bg-[#EAF0F5] text-[13.5px] font-semibold text-[#3B599A] flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Upload className="w-4 h-4" />
                  <span>{matPdfFile ? matPdfFile.name : 'Selecionar arquivo PDF do dispositivo'}</span>
                </button>
              </div>

              <div>
                <label htmlFor="mat-pdf-title" className="block text-[13px] font-semibold text-[#344052] mb-1.5">
                  Nome de exibição (opcional)
                </label>
                <input
                  id="mat-pdf-title"
                  type="text"
                  value={matTitle}
                  onChange={(e) => setMatTitle(e.target.value)}
                  placeholder="Usa o nome do arquivo se ficar em branco"
                  className="w-full min-h-[44px] px-3 py-2 border border-[#697484] rounded-[10px] text-[14px]"
                />
              </div>
            </div>
          ) : (
            <div>
              <label htmlFor="mat-title" className="block text-[13px] font-semibold text-[#344052] mb-1.5">
                Título do material
              </label>
              <input
                id="mat-title"
                type="text"
                value={matTitle}
                onChange={(e) => {
                  setMatTitle(e.target.value);
                  setMatError('');
                }}
                placeholder="Ex.: Resumo de Fisiologia Cardíaca"
                className="w-full min-h-[44px] px-3 py-2 border border-[#697484] rounded-[10px] text-[14px]"
              />
            </div>
          )}

          {matType === 'Resumo' && (
            <>
              <div>
                <label htmlFor="mat-desc" className="block text-[13px] font-semibold text-[#344052] mb-1.5">
                  Ponto-chave principal (opcional)
                </label>
                <input
                  id="mat-desc"
                  type="text"
                  value={matDesc}
                  onChange={(e) => setMatDesc(e.target.value)}
                  placeholder="Síntese rápida do assunto"
                  className="w-full min-h-[44px] px-3 py-2 border border-[#697484] rounded-[10px] text-[14px]"
                />
              </div>
              <div>
                <label htmlFor="mat-snippet" className="block text-[13px] font-semibold text-[#344052] mb-1.5">
                  Conteúdo em Markdown
                </label>
                <textarea
                  id="mat-snippet"
                  rows={4}
                  value={matSnippet}
                  onChange={(e) => setMatSnippet(e.target.value)}
                  placeholder="# Título&#10;&#10;- Tópico importante..."
                  className="w-full px-3 py-2 border border-[#697484] rounded-[10px] text-[14px]"
                />
              </div>
            </>
          )}

          {matType === 'Questões' && (
            <div className="space-y-3 rounded-[10px] bg-[#F6F5FA] p-3.5 border border-[#D6DDE6]">
              <div>
                <label htmlFor="q-prompt" className="block text-[12.5px] font-semibold text-[#344052] mb-1">
                  Enunciado da questão
                </label>
                <textarea
                  id="q-prompt"
                  rows={2}
                  value={qPrompt}
                  onChange={(e) => setQPrompt(e.target.value)}
                  placeholder="Digite o enunciado..."
                  className="w-full px-3 py-2 border border-[#697484] rounded-[8px] text-[13.5px] bg-white"
                />
              </div>
              <div className="space-y-2">
                <input
                  type="text"
                  value={qOptA}
                  onChange={(e) => setQOptA(e.target.value)}
                  placeholder="Alternativa A"
                  className="w-full min-h-[38px] px-3 py-1.5 border border-[#697484] rounded-[8px] text-[13px] bg-white"
                />
                <input
                  type="text"
                  value={qOptB}
                  onChange={(e) => setQOptB(e.target.value)}
                  placeholder="Alternativa B"
                  className="w-full min-h-[38px] px-3 py-1.5 border border-[#697484] rounded-[8px] text-[13px] bg-white"
                />
                <input
                  type="text"
                  value={qOptC}
                  onChange={(e) => setQOptC(e.target.value)}
                  placeholder="Alternativa C (opcional)"
                  className="w-full min-h-[38px] px-3 py-1.5 border border-[#697484] rounded-[8px] text-[13px] bg-white"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="q-correct" className="block text-[12px] font-semibold text-[#344052] mb-1">
                    Alternativa correta
                  </label>
                  <select
                    id="q-correct"
                    value={qCorrectIndex}
                    onChange={(e) => setQCorrectIndex(Number(e.target.value))}
                    className="w-full min-h-[38px] px-2.5 border border-[#697484] rounded-[8px] text-[13px] bg-white"
                  >
                    <option value={0}>Alternativa A</option>
                    <option value={1}>Alternativa B</option>
                    {qOptC.trim() && <option value={2}>Alternativa C</option>}
                  </select>
                </div>
                <div>
                  <label htmlFor="q-exp" className="block text-[12px] font-semibold text-[#344052] mb-1">
                    Justificativa (opcional)
                  </label>
                  <input
                    id="q-exp"
                    type="text"
                    value={qExplanation}
                    onChange={(e) => setQExplanation(e.target.value)}
                    placeholder="Comentário da resposta"
                    className="w-full min-h-[38px] px-2.5 border border-[#697484] rounded-[8px] text-[13px] bg-white"
                  />
                </div>
              </div>
            </div>
          )}

          {matType === 'Flashcards' && (
            <div className="space-y-3 rounded-[10px] bg-[#F6F5FA] p-3.5 border border-[#D6DDE6]">
              <div>
                <label htmlFor="fc-front" className="block text-[12.5px] font-semibold text-[#344052] mb-1">
                  Frente (Pergunta ou conceito)
                </label>
                <input
                  id="fc-front"
                  type="text"
                  value={fcFront}
                  onChange={(e) => setFcFront(e.target.value)}
                  placeholder="Ex.: O que define o sopro sistólico aórtico?"
                  className="w-full min-h-[40px] px-3 py-1.5 border border-[#697484] rounded-[8px] text-[13.5px] bg-white"
                />
              </div>
              <div>
                <label htmlFor="fc-back" className="block text-[12.5px] font-semibold text-[#344052] mb-1">
                  Verso (Resposta)
                </label>
                <textarea
                  id="fc-back"
                  rows={2}
                  value={fcBack}
                  onChange={(e) => setFcBack(e.target.value)}
                  placeholder="Resposta objetiva para o verso do cartão..."
                  className="w-full px-3 py-2 border border-[#697484] rounded-[8px] text-[13.5px] bg-white"
                />
              </div>
            </div>
          )}

          {(matType === 'Vídeo' || matType === 'Lista' || matType === 'Mapa Mental') && (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="mat-size" className="block text-[13px] font-semibold text-[#344052] mb-1.5">
                    Extensão / Duração
                  </label>
                  <input
                    id="mat-size"
                    type="text"
                    value={matSize}
                    onChange={(e) => setMatSize(e.target.value)}
                    placeholder="Ex.: 25 min ou 12 itens"
                    className="w-full min-h-[44px] px-3 py-2 border border-[#697484] rounded-[10px] text-[14px]"
                  />
                </div>
                {matType === 'Vídeo' && (
                  <div>
                    <label htmlFor="mat-url" className="block text-[13px] font-semibold text-[#344052] mb-1.5">
                      Link de referência (opcional)
                    </label>
                    <input
                      id="mat-url"
                      type="url"
                      value={matExternalUrl}
                      onChange={(e) => setMatExternalUrl(e.target.value)}
                      placeholder="https://..."
                      className="w-full min-h-[44px] px-3 py-2 border border-[#697484] rounded-[10px] text-[14px]"
                    />
                  </div>
                )}
              </div>

              <div>
                <label htmlFor="mat-desc-opt" className="block text-[13px] font-semibold text-[#344052] mb-1.5">
                  Descrição curta
                </label>
                <input
                  id="mat-desc-opt"
                  type="text"
                  value={matDesc}
                  onChange={(e) => setMatDesc(e.target.value)}
                  placeholder="Sobre o que trata este material"
                  className="w-full min-h-[44px] px-3 py-2 border border-[#697484] rounded-[10px] text-[14px]"
                />
              </div>

              <div>
                <label htmlFor="mat-snippet-opt" className="block text-[13px] font-semibold text-[#344052] mb-1.5">
                  Anotações pessoais
                </label>
                <textarea
                  id="mat-snippet-opt"
                  rows={3}
                  value={matSnippet}
                  onChange={(e) => setMatSnippet(e.target.value)}
                  placeholder="Registre observações ou tópicos de referência"
                  className="w-full px-3 py-2 border border-[#697484] rounded-[10px] text-[14px]"
                />
              </div>
            </>
          )}

          {matError && <p className="text-[12px] font-semibold text-[#A52F48]">{matError}</p>}

          <div className="pt-2 flex justify-end gap-3">
            <button
              type="button"
              onClick={() => setIsAddOpen(false)}
              className="lt-btn lt-btn--subtle !min-h-[44px] !px-5 !rounded-full"
            >
              Cancelar
            </button>
            <button type="submit" className="lt-btn lt-btn--primary">
              Salvar material
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

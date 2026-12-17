import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Archive,
  ArchiveRestore,
  ArrowLeft,
  ArrowRightLeft,
  BookOpen,
  ChevronRight,
  FileText,
  FolderOpen,
  Layers,
  Pencil,
  Plus,
  Search,
  Trash2,
} from 'lucide-react';
import { useStudy } from '../context/StudyContext';
import { DEMO_DATA_LABEL } from '../data/initialData';
import { CardVariant, Subject, SubjectTopic } from '../types/study';
import { Modal } from '../components/ui/Modal';
import { TopicDetailSection } from '../components/subjects/TopicDetailSection';

export function SubjectsView() {
  const {
    remote,
    state,
    selectedSubjectId,
    setSelectedSubjectId,
    selectedTopicId,
    setSelectedTopicId,
    addSubject,
    renameSubject,
    toggleArchiveSubject,
    deleteSubject,
    addTopic,
    renameTopic,
    moveTopic,
    toggleArchiveTopic,
  } = useStudy();

  // Filtros e pesquisa da página de Disciplinas
  const [nameQuery, setNameQuery] = useState('');
  const [subjectFilter, setSubjectFilter] = useState<'active' | 'archived'>('active');
  const [topicFilter, setTopicFilter] = useState<'active' | 'archived'>('active');

  // Modal Nova Disciplina
  const [isNewModalOpen, setIsNewModalOpen] = useState(false);
  const [subCode, setSubCode] = useState('');
  const [subName, setSubName] = useState('');
  const [subUnit, setSubUnit] = useState('Módulo I');
  const [subSubtitle, setSubSubtitle] = useState('');
  const [subVariant, setSubVariant] = useState<CardVariant>('strong');
  const [subError, setSubError] = useState('');

  // Modal Renomear Disciplina
  const [renamingSubject, setRenamingSubject] = useState<Subject | null>(null);
  const [editSubCode, setEditSubCode] = useState('');
  const [editSubName, setEditSubName] = useState('');
  const [editSubUnit, setEditSubUnit] = useState('');
  const [editSubSubtitle, setEditSubSubtitle] = useState('');
  const [editSubError, setEditSubError] = useState('');

  // Modal Excluir Disciplina com prévia de impacto e confirmação explícita
  const [deletingSubject, setDeletingSubject] = useState<Subject | null>(null);
  const [confirmDeleteChecked, setConfirmDeleteChecked] = useState(false);

  // Modal Novo Tópico
  const [isNewTopicOpen, setIsNewTopicOpen] = useState(false);
  const [newTopicTitle, setNewTopicTitle] = useState('');
  const [newTopicNotes, setNewTopicNotes] = useState('');
  const [newTopicError, setNewTopicError] = useState('');

  // Modal Renomear Tópico
  const [renamingTopic, setRenamingTopic] = useState<SubjectTopic | null>(null);
  const [editTopicTitle, setEditTopicTitle] = useState('');
  const [editTopicNotes, setEditTopicNotes] = useState('');

  // Modal Mover Tópico
  const [movingTopic, setMovingTopic] = useState<SubjectTopic | null>(null);
  const [targetSubjectId, setTargetSubjectId] = useState('');

  const activeSubject = useMemo(() => {
    if (!selectedSubjectId) return null;
    return state.subjects.find((s) => s.id === selectedSubjectId) ?? null;
  }, [state.subjects, selectedSubjectId]);

  const activeTopic = useMemo(() => {
    if (!activeSubject || !selectedTopicId) return null;
    return activeSubject.topics.find((t) => t.id === selectedTopicId) ?? null;
  }, [activeSubject, selectedTopicId]);

  const activeSubjectsCount = useMemo(
    () => state.subjects.filter((s) => !s.archived).length,
    [state.subjects]
  );
  const archivedSubjectsCount = useMemo(
    () => state.subjects.filter((s) => Boolean(s.archived)).length,
    [state.subjects]
  );

  const filteredSubjects = useMemo(() => {
    const q = nameQuery.trim().toLowerCase();
    return state.subjects.filter((sub) => {
      const isArchived = Boolean(sub.archived);
      if (subjectFilter === 'active' && isArchived) return false;
      if (subjectFilter === 'archived' && !isArchived) return false;
      if (q) {
        return (
          sub.name.toLowerCase().includes(q) ||
          sub.code.toLowerCase().includes(q) ||
          sub.subtitle.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [state.subjects, subjectFilter, nameQuery]);

  const getSubjectCounts = (sub: Subject) => {
    const activeTopics = sub.topics.filter((t) => !t.archived);
    const sourcesCount = activeTopics.reduce((sum, t) => sum + (t.sources?.length ?? 0), 0);
    const materialsCount = activeTopics.reduce(
      (sum, t) => sum + (t.generatedMaterials?.length ?? 0),
      0
    );
    return {
      topicsCount: activeTopics.length,
      sourcesCount,
      materialsCount,
    };
  };

  const getDeleteImpact = (sub: Subject) => {
    const topicsCount = sub.topics.length;
    const sourcesCount = sub.topics.reduce((sum, t) => sum + (t.sources?.length ?? 0), 0);
    const topicMaterialsCount = sub.topics.reduce(
      (sum, t) => sum + (t.generatedMaterials?.length ?? 0),
      0
    );
    const libraryCount = state.materials.filter((m) => m.subjectId === sub.id).length;
    const subjectTasks = state.tasks.filter((t) => t.subjectId === sub.id);
    const tasksCount = subjectTasks.length;
    const taskRemindersCount = subjectTasks.reduce(
      (sum, t) => sum + (t.reminders?.length ?? 0),
      0
    );
    const remindersCount =
      taskRemindersCount + state.reminders.filter((r) => r.subjectId === sub.id).length;
    return {
      topicsCount,
      sourcesCount,
      topicMaterialsCount,
      libraryCount,
      tasksCount,
      remindersCount,
    };
  };

  const handleCreateSubject = (e: React.FormEvent) => {
    e.preventDefault();
    if (!subCode.trim() || !subName.trim()) {
      setSubError('Preencha o código e o nome da disciplina.');
      return;
    }
    addSubject({
      code: subCode.trim(),
      name: subName.trim(),
      unit: subUnit.trim() || 'Módulo I',
      subtitle: subSubtitle.trim() || 'Coleção de estudo',
      variant: subVariant,
    });
    setSubCode('');
    setSubName('');
    setSubSubtitle('');
    setSubError('');
    setSubjectFilter('active');
    setIsNewModalOpen(false);
  };

  const openRenameSubjectModal = (sub: Subject) => {
    setRenamingSubject(sub);
    setEditSubCode(sub.code);
    setEditSubName(sub.name);
    setEditSubUnit(sub.unit);
    setEditSubSubtitle(sub.subtitle);
    setEditSubError('');
  };

  const handleRenameSubjectSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!renamingSubject) return;
    if (!editSubCode.trim() || !editSubName.trim()) {
      setEditSubError('Informe o código e o nome da disciplina.');
      return;
    }
    renameSubject(renamingSubject.id, {
      code: editSubCode.trim(),
      name: editSubName.trim(),
      unit: editSubUnit.trim() || renamingSubject.unit,
      subtitle: editSubSubtitle.trim() || renamingSubject.subtitle,
    });
    setRenamingSubject(null);
  };

  const openDeleteSubjectModal = (sub: Subject) => {
    setDeletingSubject(sub);
    setConfirmDeleteChecked(false);
  };

  const handleConfirmDeleteSubject = () => {
    if (!deletingSubject || !confirmDeleteChecked) return;
    const deletedId = deletingSubject.id;
    deleteSubject(deletedId);
    if (selectedSubjectId === deletedId) {
      setSelectedSubjectId(null);
    }
    setDeletingSubject(null);
    setConfirmDeleteChecked(false);
  };

  const handleCreateTopicSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeSubject) return;
    if (!newTopicTitle.trim()) {
      setNewTopicError('Informe o nome do tópico.');
      return;
    }
    addTopic(activeSubject.id, newTopicTitle.trim(), newTopicNotes.trim());
    setNewTopicTitle('');
    setNewTopicNotes('');
    setNewTopicError('');
    setTopicFilter('active');
    setIsNewTopicOpen(false);
  };

  const openRenameTopicModal = (topic: SubjectTopic) => {
    setRenamingTopic(topic);
    setEditTopicTitle(topic.title);
    setEditTopicNotes(topic.notes);
  };

  const handleRenameTopicSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeSubject || !renamingTopic || !editTopicTitle.trim()) return;
    renameTopic(activeSubject.id, renamingTopic.id, editTopicTitle.trim(), editTopicNotes.trim());
    setRenamingTopic(null);
  };

  const openMoveTopicModal = (topic: SubjectTopic) => {
    if (!activeSubject) return;
    const destinations = state.subjects.filter((s) => s.id !== activeSubject.id && !s.archived);
    setMovingTopic(topic);
    setTargetSubjectId(destinations[0]?.id ?? '');
  };

  const handleMoveTopicSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeSubject || !movingTopic || !targetSubjectId) return;
    const topicId = movingTopic.id;
    moveTopic(activeSubject.id, topicId, targetSubjectId);
    setMovingTopic(null);
    setSelectedSubjectId(targetSubjectId);
    setSelectedTopicId(topicId);
  };

  const variantStyles: Record<
    Subject['variant'],
    { card: string; muted: string; actionBtn: string }
  > = {
    strong: {
      card: 'lt-class-card lt-class-card--strong',
      muted: 'text-white/90',
      actionBtn: 'bg-white/15 hover:bg-white/25 text-white',
    },
    medium: {
      card: 'lt-class-card lt-class-card--medium',
      muted: 'text-[#17263E]',
      actionBtn: 'bg-[#17263E]/12 hover:bg-[#17263E]/20 text-[#17263E]',
    },
    soft: {
      card: 'lt-class-card lt-class-card--soft',
      muted: 'text-[#25354F]',
      actionBtn: 'bg-[#25354F]/10 hover:bg-[#25354F]/18 text-[#25354F]',
    },
  };

  // Nível 3: Página individual do tópico
  const renderTopicView = () => {
    if (!activeSubject || !activeTopic) return null;
    return (
      <TopicDetailSection
        subject={activeSubject}
        topic={activeTopic}
        onBackToSubjects={() => setSelectedSubjectId(null)}
        onBackToSubject={() => setSelectedTopicId(null)}
        onOpenRenameTopic={() => openRenameTopicModal(activeTopic)}
        onOpenMoveTopic={() => openMoveTopicModal(activeTopic)}
        onToggleArchiveTopic={() => {
          toggleArchiveTopic(activeSubject.id, activeTopic.id);
        }}
      />
    );
  };

  // Nível 2: Página individual da disciplina
  const renderSubjectDetailView = () => {
    if (!activeSubject) return null;

    const activeTopics = activeSubject.topics.filter((t) => !t.archived);
    const archivedTopics = activeSubject.topics.filter((t) => Boolean(t.archived));
    const visibleTopics = topicFilter === 'active' ? activeTopics : archivedTopics;

    return (
      <div className="space-y-6">
        <nav aria-label="Localização da disciplina" className="flex items-center gap-2 text-[13px] text-[#526074]">
          <button
            type="button"
            onClick={() => setSelectedSubjectId(null)}
            className="inline-flex items-center gap-1.5 font-semibold text-[#3B599A] hover:underline cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Todas as disciplinas</span>
          </button>
          <ChevronRight className="w-3.5 h-3.5 text-[#7C90BC]" />
          <span className="font-bold text-[#344052] truncate">{activeSubject.name}</span>
        </nav>

        {/* Cabeçalho da disciplina (Coleção NotebookLM) */}
        <section className="rounded-[10px] bg-white p-5 sm:p-6 border border-[#D6DDE6]/70">
          <div className="flex flex-col lg:flex-row lg:items-start lg:justify-between gap-4">
            <div className="min-w-0">
              <p className="text-[12px] font-semibold text-[#526074]">
                {activeSubject.code} · {activeSubject.unit}
                {activeSubject.archived ? ' · Arquivada' : ''}
              </p>
              <h1 className="text-[24px] font-bold text-[#344052] leading-8 mt-1">
                {activeSubject.name}
              </h1>
              <p className="text-[13.5px] text-[#526074] mt-1">{activeSubject.subtitle}</p>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button hidden={remote} disabled={remote}
                type="button"
                onClick={() => openRenameSubjectModal(activeSubject)}
                className="lt-btn lt-btn--subtle !min-h-[38px] !px-3.5"
              >
                <Pencil className="w-3.5 h-3.5" />
                <span>Renomear</span>
              </button>
              <button hidden={remote} disabled={remote}
                type="button"
                onClick={() => toggleArchiveSubject(activeSubject.id)}
                className="lt-btn lt-btn--subtle !min-h-[38px] !px-3.5"
              >
                {activeSubject.archived ? (
                  <>
                    <ArchiveRestore className="w-3.5 h-3.5" />
                    <span>Restaurar</span>
                  </>
                ) : (
                  <>
                    <Archive className="w-3.5 h-3.5" />
                    <span>Arquivar</span>
                  </>
                )}
              </button>
              <button hidden={remote} disabled={remote}
                type="button"
                onClick={() => openDeleteSubjectModal(activeSubject)}
                className="lt-btn lt-btn--subtle !min-h-[38px] !px-3.5 !text-[#A52F48] hover:!bg-[#FCE8EC]"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Excluir</span>
              </button>
              <button hidden={remote} disabled={remote}
                type="button"
                onClick={() => {
                  setNewTopicTitle('');
                  setNewTopicNotes('');
                  setNewTopicError('');
                  setIsNewTopicOpen(true);
                }}
                className="lt-btn lt-btn--primary !min-h-[38px] !px-4 text-[13px]"
              >
                <Plus className="w-4 h-4" />
                <span>Novo tópico</span>
              </button>
            </div>
          </div>
        </section>

        {/* Lista de tópicos (Notebooks) */}
        <section className="rounded-[10px] bg-white p-5 sm:p-6 border border-[#D6DDE6]/70 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-[16px] font-bold text-[#344052]">Tópicos da disciplina</h2>
              <p className="text-[13px] text-[#526074] mt-0.5">
                Organize seus tópicos, fontes em PDF e materiais de estudo no seu próprio ritmo.
              </p>
            </div>

            <div className="flex items-center gap-1.5 self-start sm:self-auto">
              <button
                type="button"
                onClick={() => setTopicFilter('active')}
                className={`px-3.5 py-1.5 rounded-[8px] text-[13px] font-semibold transition-colors cursor-pointer ${
                  topicFilter === 'active'
                    ? 'bg-[#3B599A] text-white'
                    : 'bg-[#F6F5FA] text-[#526074] hover:text-[#344052]'
                }`}
              >
                Ativos ({activeTopics.length})
              </button>
              <button
                type="button"
                onClick={() => setTopicFilter('archived')}
                className={`px-3.5 py-1.5 rounded-[8px] text-[13px] font-semibold transition-colors cursor-pointer ${
                  topicFilter === 'archived'
                    ? 'bg-[#3B599A] text-white'
                    : 'bg-[#F6F5FA] text-[#526074] hover:text-[#344052]'
                }`}
              >
                Arquivados ({archivedTopics.length})
              </button>
            </div>
          </div>

          {visibleTopics.length === 0 ? (
            <div className="rounded-[10px] bg-[#F6F5FA] px-5 py-8 text-center">
              <Layers className="w-6 h-6 text-[#7C90BC] mx-auto" />
              <p className="mt-2.5 text-[14px] font-semibold text-[#344052]">
                {topicFilter === 'active'
                  ? 'Nenhum tópico ativo nesta disciplina'
                  : 'Nenhum tópico arquivado nesta disciplina'}
              </p>
              <p className="mt-1 text-[13px] text-[#526074]">
                {topicFilter === 'active'
                  ? 'Clique em "Novo tópico" para criar um espaço de estudo e adicionar fontes em PDF.'
                  : 'Tópicos arquivados podem ser restaurados a qualquer momento.'}
              </p>
            </div>
          ) : (
            <ul className="divide-y divide-[#D6DDE6]/70">
              {visibleTopics.map((topic) => {
                const sourcesCount = topic.sources?.length ?? 0;
                const materialsCount = topic.generatedMaterials?.length ?? 0;

                return (
                  <li
                    key={topic.id}
                    className="py-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
                  >
                    <div className="min-w-0 flex-1">
                      <button
                        type="button"
                        onClick={() => setSelectedTopicId(topic.id)}
                        className="text-left group cursor-pointer"
                      >
                        <h3 className="text-[15px] font-bold text-[#344052] group-hover:text-[#3B599A] transition-colors">
                          {topic.title}
                        </h3>
                      </button>
                      {topic.notes && (
                        <p className="text-[12.5px] text-[#526074] mt-0.5">{topic.notes}</p>
                      )}
                      <p className="text-[12px] text-[#526074] mt-1.5 tabular-nums">
                        {sourcesCount} {sourcesCount === 1 ? 'fonte PDF' : 'fontes PDF'} ·{' '}
                        {materialsCount}{' '}
                        {materialsCount === 1 ? 'material de estudo' : 'materiais de estudo'}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <button hidden={remote} disabled={remote}
                        type="button"
                        onClick={() => openRenameTopicModal(topic)}
                        className="lt-btn lt-btn--subtle !min-h-[36px] !px-3"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                        <span>Renomear</span>
                      </button>
                      <button hidden={remote} disabled={remote}
                        type="button"
                        onClick={() => openMoveTopicModal(topic)}
                        className="lt-btn lt-btn--subtle !min-h-[36px] !px-3"
                      >
                        <ArrowRightLeft className="w-3.5 h-3.5" />
                        <span>Mover</span>
                      </button>
                      <button hidden={remote} disabled={remote}
                        type="button"
                        onClick={() => toggleArchiveTopic(activeSubject.id, topic.id)}
                        className="lt-btn lt-btn--subtle !min-h-[36px] !px-3"
                      >
                        {topic.archived ? (
                          <>
                            <ArchiveRestore className="w-3.5 h-3.5" />
                            <span>Restaurar</span>
                          </>
                        ) : (
                          <>
                            <Archive className="w-3.5 h-3.5" />
                            <span>Arquivar</span>
                          </>
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => setSelectedTopicId(topic.id)}
                        className="lt-btn lt-btn--primary !min-h-[36px] !py-1.5 !px-4 text-[12.5px]"
                      >
                        <span>Abrir tópico</span>
                        <ChevronRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        {state.isDemoData && (
          <p className="text-[12px] text-[#526074] text-right">{DEMO_DATA_LABEL}</p>
        )}
      </div>
    );
  };

  // Nível 1: Página de Disciplinas (grid de cards)
  const renderDirectoryView = () => (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-[24px] font-bold text-[#344052] leading-8">Disciplinas</h1>
          <p className="text-[13.5px] text-[#526074] mt-0.5">
            Coleções acadêmicas com tópicos, fontes originais em PDF e materiais de estudo.
          </p>
        </div>

        <button hidden={remote} disabled={remote}
          type="button"
          onClick={() => setIsNewModalOpen(true)}
          className="lt-btn lt-btn--primary self-start sm:self-auto"
        >
          <Plus className="w-4 h-4" />
          <span>Nova disciplina</span>
        </button>
      </div>

      {/* Barra de pesquisa por nome e filtro Ativas/Arquivadas */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white p-3 rounded-[10px] border border-[#D6DDE6]/70">
        <div className="relative flex-1 min-w-0">
          <Search
            className="w-4 h-4 text-[#526074] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
            aria-hidden="true"
          />
          <label htmlFor="disciplines-search" className="sr-only">
            Pesquisar disciplina por nome
          </label>
          <input
            id="disciplines-search"
            type="search"
            value={nameQuery}
            onChange={(e) => setNameQuery(e.target.value)}
            placeholder="Pesquisar disciplina por nome..."
            className="w-full min-h-[40px] pl-10 pr-4 py-1.5 rounded-[8px] bg-[#F6F5FA] text-[13.5px] text-[#344052] placeholder:text-[#526074] focus:bg-white transition-colors"
          />
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => setSubjectFilter('active')}
            className={`px-3.5 py-1.5 rounded-[8px] text-[13px] font-semibold transition-colors cursor-pointer ${
              subjectFilter === 'active'
                ? 'bg-[#3B599A] text-white'
                : 'bg-[#F6F5FA] text-[#526074] hover:text-[#344052]'
            }`}
          >
            Ativas ({activeSubjectsCount})
          </button>
          <button
            type="button"
            onClick={() => setSubjectFilter('archived')}
            className={`px-3.5 py-1.5 rounded-[8px] text-[13px] font-semibold transition-colors cursor-pointer ${
              subjectFilter === 'archived'
                ? 'bg-[#3B599A] text-white'
                : 'bg-[#F6F5FA] text-[#526074] hover:text-[#344052]'
            }`}
          >
            Arquivadas ({archivedSubjectsCount})
          </button>
        </div>
      </div>

      {filteredSubjects.length === 0 ? (
        <div className="rounded-[10px] bg-white p-8 text-center border border-[#D6DDE6]/60">
          <FolderOpen className="w-6 h-6 text-[#7C90BC] mx-auto" />
          <p className="mt-2.5 text-[15px] font-semibold text-[#344052]">
            {nameQuery.trim()
              ? 'Nenhuma disciplina encontrada para essa pesquisa'
              : subjectFilter === 'active'
                ? 'Nenhuma disciplina ativa cadastrada'
                : 'Nenhuma disciplina arquivada'}
          </p>
          <p className="text-[13px] text-[#526074] mt-1">
            {nameQuery.trim()
              ? 'Tente outro termo ou limpe a pesquisa para visualizar suas coleções.'
              : subjectFilter === 'active'
                ? 'Clique em "Nova disciplina" para iniciar sua organização.'
                : 'Disciplinas arquivadas permanecem guardadas e podem ser restauradas aqui.'}
          </p>
          {subjectFilter === 'active' && !nameQuery.trim() && (
            <button hidden={remote} disabled={remote}
              type="button"
              onClick={() => setIsNewModalOpen(true)}
              className="mt-4 lt-btn lt-btn--primary"
            >
              Nova disciplina
            </button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-5">
          {filteredSubjects.map((sub) => {
            const theme = variantStyles[sub.variant];
            const counts = getSubjectCounts(sub);

            return (
              <article
                key={sub.id}
                className={`${theme.card} flex flex-col justify-between gap-4`}
              >
                <button
                  type="button"
                  onClick={() => setSelectedSubjectId(sub.id)}
                  className="text-left cursor-pointer focus-visible:outline-2 focus-visible:outline-white rounded-[6px]"
                >
                  <span className={`text-[11.5px] font-bold ${theme.muted}`}>
                    {sub.code} · {sub.unit}
                  </span>
                  <h2 className="mt-1 text-[16px] font-bold leading-5 truncate" title={sub.name}>
                    {sub.name}
                  </h2>
                  <p className={`mt-1.5 text-[12px] truncate ${theme.muted}`} title={sub.subtitle}>
                    {sub.subtitle}
                  </p>

                  <div className={`mt-4 space-y-1.5 text-[12px] ${theme.muted}`}>
                    <div className="flex items-center gap-2">
                      <Layers className="w-3.5 h-3.5 shrink-0" />
                      <span className="tabular-nums font-medium">
                        {counts.topicsCount} {counts.topicsCount === 1 ? 'tópico' : 'tópicos'} ·{' '}
                        {counts.sourcesCount} {counts.sourcesCount === 1 ? 'fonte' : 'fontes'}
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <FileText className="w-3.5 h-3.5 shrink-0" />
                      <span className="tabular-nums font-medium">
                        {counts.materialsCount}{' '}
                        {counts.materialsCount === 1
                          ? 'material disponível'
                          : 'materiais disponíveis'}
                      </span>
                    </div>
                  </div>
                </button>

                <div className="pt-3 border-t border-current/15 flex flex-wrap items-center justify-between gap-1.5">
                  <div className="flex items-center gap-1.5">
                    <button hidden={remote} disabled={remote}
                      type="button"
                      onClick={() => openRenameSubjectModal(sub)}
                      aria-label={`Renomear ${sub.name}`}
                      title="Renomear"
                      className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-[8px] text-[11.5px] font-semibold transition-colors cursor-pointer ${theme.actionBtn}`}
                    >
                      <Pencil className="w-3 h-3" />
                      <span>Renomear</span>
                    </button>

                    <button hidden={remote} disabled={remote}
                      type="button"
                      onClick={() => toggleArchiveSubject(sub.id)}
                      aria-label={sub.archived ? `Restaurar ${sub.name}` : `Arquivar ${sub.name}`}
                      title={sub.archived ? 'Restaurar' : 'Arquivar'}
                      className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-[8px] text-[11.5px] font-semibold transition-colors cursor-pointer ${theme.actionBtn}`}
                    >
                      {sub.archived ? (
                        <>
                          <ArchiveRestore className="w-3 h-3" />
                          <span>Restaurar</span>
                        </>
                      ) : (
                        <>
                          <Archive className="w-3 h-3" />
                          <span>Arquivar</span>
                        </>
                      )}
                    </button>
                  </div>

                  <button hidden={remote} disabled={remote}
                    type="button"
                    onClick={() => openDeleteSubjectModal(sub)}
                    aria-label={`Excluir ${sub.name}`}
                    title="Excluir"
                    className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-[8px] text-[11.5px] font-semibold transition-colors cursor-pointer ${theme.actionBtn}`}
                  >
                    <Trash2 className="w-3 h-3" />
                    <span>Excluir</span>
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

  const destinationSubjects = useMemo(
    () => state.subjects.filter((s) => s.id !== activeSubject?.id && !s.archived),
    [state.subjects, activeSubject]
  );

  return (
    <>
      {activeTopic
        ? renderTopicView()
        : activeSubject
          ? renderSubjectDetailView()
          : renderDirectoryView()}

      {/* Modal: Nova disciplina */}
      <Modal
        open={isNewModalOpen}
        onClose={() => setIsNewModalOpen(false)}
        title="Nova disciplina"
      >
        <form onSubmit={handleCreateSubject} className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="sub-code" className="block text-[13px] font-semibold text-[#344052] mb-1.5">
                Código
              </label>
              <input
                id="sub-code"
                type="text"
                value={subCode}
                onChange={(e) => {
                  setSubCode(e.target.value);
                  setSubError('');
                }}
                placeholder="Ex.: SEMI"
                className="w-full min-h-[44px] px-3 py-2 border border-[#697484] rounded-[10px] text-[14px]"
              />
            </div>
            <div>
              <label htmlFor="sub-unit" className="block text-[13px] font-semibold text-[#344052] mb-1.5">
                Módulo
              </label>
              <input
                id="sub-unit"
                type="text"
                value={subUnit}
                onChange={(e) => setSubUnit(e.target.value)}
                className="w-full min-h-[44px] px-3 py-2 border border-[#697484] rounded-[10px] text-[14px]"
              />
            </div>
          </div>

          <div>
            <label htmlFor="sub-name" className="block text-[13px] font-semibold text-[#344052] mb-1.5">
              Nome da disciplina
            </label>
            <input
              id="sub-name"
              type="text"
              value={subName}
              onChange={(e) => {
                setSubName(e.target.value);
                setSubError('');
              }}
              placeholder="Ex.: Semiologia Médica"
              className="w-full min-h-[44px] px-3 py-2 border border-[#697484] rounded-[10px] text-[14px]"
            />
          </div>

          <div>
            <label htmlFor="sub-subtitle" className="block text-[13px] font-semibold text-[#344052] mb-1.5">
              Eixo temático ou descrição
            </label>
            <input
              id="sub-subtitle"
              type="text"
              value={subSubtitle}
              onChange={(e) => setSubSubtitle(e.target.value)}
              placeholder="Ex.: Exame físico cardiovascular e pulmonar"
              className="w-full min-h-[44px] px-3 py-2 border border-[#697484] rounded-[10px] text-[14px]"
            />
          </div>

          <div>
            <label htmlFor="sub-variant" className="block text-[13px] font-semibold text-[#344052] mb-1.5">
              Cor do card
            </label>
            <select
              id="sub-variant"
              value={subVariant}
              onChange={(e) => setSubVariant(e.target.value as CardVariant)}
              className="w-full min-h-[44px] px-3 py-2 border border-[#697484] rounded-[10px] text-[14px] bg-white"
            >
              <option value="strong">Azul Intenso</option>
              <option value="medium">Azul Pervinca</option>
              <option value="soft">Azul Lavanda</option>
            </select>
          </div>

          {subError && <p className="text-[12px] font-semibold text-[#A52F48]">{subError}</p>}

          <div className="pt-2 flex justify-end gap-3">
            <button hidden={remote} disabled={remote}
              type="button"
              onClick={() => setIsNewModalOpen(false)}
              className="lt-btn lt-btn--subtle !min-h-[44px] !px-5 !rounded-full"
            >
              Cancelar
            </button>
            <button type="submit" className="lt-btn lt-btn--primary">
              Criar disciplina
            </button>
          </div>
        </form>
      </Modal>

      {/* Modal: Renomear disciplina */}
      <Modal
        open={Boolean(renamingSubject)}
        onClose={() => setRenamingSubject(null)}
        title="Renomear disciplina"
      >
        <form onSubmit={handleRenameSubjectSubmit} className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="edit-sub-code" className="block text-[13px] font-semibold text-[#344052] mb-1.5">
                Código
              </label>
              <input
                id="edit-sub-code"
                type="text"
                value={editSubCode}
                onChange={(e) => {
                  setEditSubCode(e.target.value);
                  setEditSubError('');
                }}
                className="w-full min-h-[44px] px-3 py-2 border border-[#697484] rounded-[10px] text-[14px]"
              />
            </div>
            <div>
              <label htmlFor="edit-sub-unit" className="block text-[13px] font-semibold text-[#344052] mb-1.5">
                Módulo
              </label>
              <input
                id="edit-sub-unit"
                type="text"
                value={editSubUnit}
                onChange={(e) => setEditSubUnit(e.target.value)}
                className="w-full min-h-[44px] px-3 py-2 border border-[#697484] rounded-[10px] text-[14px]"
              />
            </div>
          </div>

          <div>
            <label htmlFor="edit-sub-name" className="block text-[13px] font-semibold text-[#344052] mb-1.5">
              Nome da disciplina
            </label>
            <input
              id="edit-sub-name"
              type="text"
              value={editSubName}
              onChange={(e) => {
                setEditSubName(e.target.value);
                setEditSubError('');
              }}
              className="w-full min-h-[44px] px-3 py-2 border border-[#697484] rounded-[10px] text-[14px]"
            />
          </div>

          <div>
            <label htmlFor="edit-sub-subtitle" className="block text-[13px] font-semibold text-[#344052] mb-1.5">
              Eixo temático
            </label>
            <input
              id="edit-sub-subtitle"
              type="text"
              value={editSubSubtitle}
              onChange={(e) => setEditSubSubtitle(e.target.value)}
              className="w-full min-h-[44px] px-3 py-2 border border-[#697484] rounded-[10px] text-[14px]"
            />
          </div>

          {editSubError && <p className="text-[12px] font-semibold text-[#A52F48]">{editSubError}</p>}

          <div className="pt-2 flex justify-end gap-3">
            <button
              type="button"
              onClick={() => setRenamingSubject(null)}
              className="lt-btn lt-btn--subtle !min-h-[44px] !px-5 !rounded-full"
            >
              Cancelar
            </button>
            <button type="submit" className="lt-btn lt-btn--primary">
              Salvar alterações
            </button>
          </div>
        </form>
      </Modal>

      {/* Modal: Excluir disciplina com prévia de impacto e confirmação explícita */}
      <Modal
        open={Boolean(deletingSubject)}
        onClose={() => setDeletingSubject(null)}
        title="Excluir disciplina"
      >
        {deletingSubject && (() => {
          const impact = getDeleteImpact(deletingSubject);
          return (
            <div className="space-y-4">
              <div className="rounded-[10px] bg-[#FCE8EC] text-[#A52F48] p-4 flex items-start gap-3">
                <AlertTriangle className="w-5 h-5 shrink-0 mt-0.5" />
                <div className="text-[13px] leading-5">
                  <p className="font-bold">Exclusão permanente: {deletingSubject.name}</p>
                  <p className="mt-1">
                    Após confirmar, todos os dados vinculados abaixo serão removidos definitivamente e
                    não poderão ser recuperados.
                  </p>
                </div>
              </div>

              <div className="rounded-[10px] bg-[#F6F5FA] p-4 border border-[#D6DDE6] space-y-2 text-[13px] text-[#344052]">
                <p className="font-bold">Itens que serão excluídos permanentemente:</p>
                <ul className="space-y-1 text-[#526074] tabular-nums">
                  <li>· {impact.topicsCount} tópico(s)</li>
                  <li>· {impact.sourcesCount} fonte(s) PDF</li>
                  <li>· {impact.topicMaterialsCount} material(is) de estudo dos tópicos</li>
                  <li>· {impact.libraryCount} item(ns) na Biblioteca</li>
                  <li>· {impact.tasksCount} compromisso(s) na Agenda e {impact.remindersCount} lembrete(s)</li>
                </ul>
              </div>

              <label className="flex items-start gap-2.5 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={confirmDeleteChecked}
                  onChange={(e) => setConfirmDeleteChecked(e.target.checked)}
                  className="mt-0.5 w-4 h-4 accent-[#A52F48]"
                />
                <span className="text-[13px] font-medium text-[#344052]">
                  Entendo que esta exclusão é irreversível e desejo continuar.
                </span>
              </label>

              <div className="pt-2 flex justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setDeletingSubject(null)}
                  className="lt-btn lt-btn--subtle !min-h-[44px] !px-5 !rounded-full"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  disabled={!confirmDeleteChecked}
                  onClick={handleConfirmDeleteSubject}
                  className="lt-btn !min-h-[44px] !px-5 bg-[#A52F48] text-white hover:bg-[#8E253B] disabled:opacity-50"
                >
                  Confirmar exclusão
                </button>
              </div>
            </div>
          );
        })()}
      </Modal>

      {/* Modal: Novo tópico */}
      <Modal
        open={isNewTopicOpen}
        onClose={() => setIsNewTopicOpen(false)}
        title="Novo tópico"
      >
        <form onSubmit={handleCreateTopicSubmit} className="space-y-4">
          <div>
            <label htmlFor="new-top-title" className="block text-[13px] font-semibold text-[#344052] mb-1.5">
              Nome do tópico (notebook)
            </label>
            <input
              id="new-top-title"
              type="text"
              value={newTopicTitle}
              onChange={(e) => {
                setNewTopicTitle(e.target.value);
                setNewTopicError('');
              }}
              placeholder="Ex.: Plexo braquial e inervação do membro superior"
              className="w-full min-h-[44px] px-3 py-2 border border-[#697484] rounded-[10px] text-[14px]"
            />
          </div>

          <div>
            <label htmlFor="new-top-notes" className="block text-[13px] font-semibold text-[#344052] mb-1.5">
              Anotação ou escopo (opcional)
            </label>
            <textarea
              id="new-top-notes"
              rows={3}
              value={newTopicNotes}
              onChange={(e) => setNewTopicNotes(e.target.value)}
              placeholder="Observações sobre o conteúdo deste notebook..."
              className="w-full px-3 py-2 border border-[#697484] rounded-[10px] text-[14px]"
            />
          </div>

          {newTopicError && <p className="text-[12px] font-semibold text-[#A52F48]">{newTopicError}</p>}

          <div className="pt-2 flex justify-end gap-3">
            <button hidden={remote} disabled={remote}
              type="button"
              onClick={() => setIsNewTopicOpen(false)}
              className="lt-btn lt-btn--subtle !min-h-[44px] !px-5 !rounded-full"
            >
              Cancelar
            </button>
            <button type="submit" className="lt-btn lt-btn--primary">
              Criar tópico
            </button>
          </div>
        </form>
      </Modal>

      {/* Modal: Renomear tópico */}
      <Modal
        open={Boolean(renamingTopic)}
        onClose={() => setRenamingTopic(null)}
        title="Renomear tópico"
      >
        <form onSubmit={handleRenameTopicSubmit} className="space-y-4">
          <div>
            <label htmlFor="edit-top-title" className="block text-[13px] font-semibold text-[#344052] mb-1.5">
              Nome do tópico
            </label>
            <input
              id="edit-top-title"
              type="text"
              value={editTopicTitle}
              onChange={(e) => setEditTopicTitle(e.target.value)}
              className="w-full min-h-[44px] px-3 py-2 border border-[#697484] rounded-[10px] text-[14px]"
            />
          </div>

          <div>
            <label htmlFor="edit-top-notes" className="block text-[13px] font-semibold text-[#344052] mb-1.5">
              Anotações
            </label>
            <textarea
              id="edit-top-notes"
              rows={3}
              value={editTopicNotes}
              onChange={(e) => setEditTopicNotes(e.target.value)}
              className="w-full px-3 py-2 border border-[#697484] rounded-[10px] text-[14px]"
            />
          </div>

          <div className="pt-2 flex justify-end gap-3">
            <button
              type="button"
              onClick={() => setRenamingTopic(null)}
              className="lt-btn lt-btn--subtle !min-h-[44px] !px-5 !rounded-full"
            >
              Cancelar
            </button>
            <button type="submit" className="lt-btn lt-btn--primary">
              Salvar tópico
            </button>
          </div>
        </form>
      </Modal>

      {/* Modal: Mover tópico para outra disciplina */}
      <Modal
        open={Boolean(movingTopic)}
        onClose={() => setMovingTopic(null)}
        title="Mover tópico"
      >
        <form onSubmit={handleMoveTopicSubmit} className="space-y-4">
          <p className="text-[13.5px] text-[#344052]">
            Mover <strong>{movingTopic?.title}</strong> (junto com suas fontes PDF e materiais de estudo) para:
          </p>

          {destinationSubjects.length === 0 ? (
            <div className="rounded-[10px] bg-[#F6F5FA] p-4 text-[13px] text-[#526074] flex items-center gap-2.5">
              <BookOpen className="w-4 h-4 text-[#7C90BC] shrink-0" />
              <span>Cadastre outra disciplina ativa para mover este tópico.</span>
            </div>
          ) : (
            <div>
              <label htmlFor="move-target-sub" className="block text-[13px] font-semibold text-[#344052] mb-1.5">
                Disciplina de destino
              </label>
              <select
                id="move-target-sub"
                value={targetSubjectId}
                onChange={(e) => setTargetSubjectId(e.target.value)}
                className="w-full min-h-[44px] px-3 py-2 border border-[#697484] rounded-[10px] text-[14px] bg-white"
              >
                {destinationSubjects.map((dest) => (
                  <option key={dest.id} value={dest.id}>
                    {dest.code} — {dest.name}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className="pt-2 flex justify-end gap-3">
            <button
              type="button"
              onClick={() => setMovingTopic(null)}
              className="lt-btn lt-btn--subtle !min-h-[44px] !px-5 !rounded-full"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={destinationSubjects.length === 0 || !targetSubjectId}
              className="lt-btn lt-btn--primary"
            >
              Mover tópico
            </button>
          </div>
        </form>
      </Modal>
    </>
  );
}

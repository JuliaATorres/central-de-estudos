import { useMemo } from 'react';
import { BookOpen, Calendar, FileText, HelpCircle, Layers } from 'lucide-react';
import { useStudy } from '../../context/StudyContext';
import { Subject, SubjectTopic } from '../../types/study';
import { formatDateDots } from '../../utils/date';

export function GlobalSearchResults() {
  const {
    state,
    searchQuery,
    setSearchQuery,
    setActiveRoute,
    setSelectedSubjectId,
    setSelectedTopicId,
    setSelectedDateISO,
    setActiveMaterial,
  } = useStudy();

  const q = searchQuery.trim().toLowerCase();

  const results = useMemo(() => {
    if (!q) return null;

    const activeSubjects = state.subjects.filter((s) => !s.archived);
    const activeSubjectMap = new Map(activeSubjects.map((s) => [s.id, s]));

    const subjects = activeSubjects.filter(
      (s) =>
        s.name.toLowerCase().includes(q) ||
        s.code.toLowerCase().includes(q) ||
        s.subtitle.toLowerCase().includes(q)
    );

    const topics: Array<{ subject: Subject; topic: SubjectTopic }> = [];
    const topicItems: Array<{
      id: string;
      title: string;
      kindLabel: string;
      kind: 'PDF' | 'Resumo' | 'Questões' | 'Flashcards';
      subject: Subject;
      topic: SubjectTopic;
    }> = [];

    for (const sub of activeSubjects) {
      for (const top of sub.topics) {
        if (top.archived) continue;
        if (
          top.title.toLowerCase().includes(q) ||
          (top.notes && top.notes.toLowerCase().includes(q))
        ) {
          topics.push({ subject: sub, topic: top });
        }
        for (const src of top.sources ?? []) {
          if (
            src.title.toLowerCase().includes(q) ||
            src.fileName.toLowerCase().includes(q)
          ) {
            topicItems.push({
              id: `src-${src.id}`,
              title: src.title,
              kindLabel: `PDF · ${src.sizeLabel}`,
              kind: 'PDF',
              subject: sub,
              topic: top,
            });
          }
        }
        for (const mat of top.generatedMaterials ?? []) {
          if (
            mat.title.toLowerCase().includes(q) ||
            mat.kind.toLowerCase().includes(q)
          ) {
            topicItems.push({
              id: `tmat-${mat.id}`,
              title: mat.title,
              kindLabel: mat.kind,
              kind: mat.kind,
              subject: sub,
              topic: top,
            });
          }
        }
      }
    }

    const materials = state.materials.filter((m) => {
      if (!activeSubjectMap.has(m.subjectId)) return false;
      if (m.type !== 'Vídeo' && m.type !== 'Lista' && m.type !== 'Mapa Mental') return false;
      return (
        m.title.toLowerCase().includes(q) ||
        m.description.toLowerCase().includes(q) ||
        m.type.toLowerCase().includes(q)
      );
    });

    const tasks = state.tasks.filter(
      (t) =>
        t.title.toLowerCase().includes(q) ||
        t.subjectCode.toLowerCase().includes(q) ||
        (t.description && t.description.toLowerCase().includes(q))
    );

    return {
      subjects,
      topics,
      topicItems,
      materials,
      tasks,
      total:
        subjects.length +
        topics.length +
        topicItems.length +
        materials.length +
        tasks.length,
    };
  }, [q, state]);

  if (!results) return null;

  return (
    <section
      aria-label="Resultados da pesquisa"
      className="mb-6 rounded-[10px] bg-white p-5 border border-[#D6DDE6] space-y-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-[14px] font-bold text-[#344052]">
          Resultados para “{searchQuery}” ({results.total})
        </p>
        <button
          type="button"
          onClick={() => setSearchQuery('')}
          className="lt-btn lt-btn--subtle"
        >
          Limpar filtro
        </button>
      </div>

      {results.total === 0 ? (
        <p className="text-[13px] text-[#526074]">
          Nenhum conteúdo encontrado. Tente buscar por disciplina, tópico, PDF, material ou compromisso.
        </p>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {results.subjects.map((sub) => (
            <button
              key={sub.id}
              type="button"
              onClick={() => {
                setSelectedSubjectId(sub.id);
                setSelectedTopicId(null);
                setActiveRoute('subjects');
                setSearchQuery('');
              }}
              className="flex items-center gap-3 p-3 rounded-[8px] bg-[#F6F5FA] hover:bg-[#EAF0F5] text-left cursor-pointer"
            >
              <BookOpen className="w-4 h-4 text-[#3B599A] shrink-0" />
              <div className="min-w-0">
                <p className="text-[13px] font-bold text-[#344052] truncate">{sub.name}</p>
                <p className="text-[11.5px] text-[#526074] truncate">Disciplina · {sub.subtitle}</p>
              </div>
            </button>
          ))}

          {results.topics.map(({ subject, topic }) => (
            <button
              key={topic.id}
              type="button"
              onClick={() => {
                setSelectedSubjectId(subject.id);
                setSelectedTopicId(topic.id);
                setActiveRoute('subjects');
                setSearchQuery('');
              }}
              className="flex items-center gap-3 p-3 rounded-[8px] bg-[#F6F5FA] hover:bg-[#EAF0F5] text-left cursor-pointer"
            >
              <Layers className="w-4 h-4 text-[#3B599A] shrink-0" />
              <div className="min-w-0">
                <p className="text-[13px] font-bold text-[#344052] truncate">{topic.title}</p>
                <p className="text-[11.5px] text-[#526074] truncate">
                  Tópico · {subject.code} — {subject.name}
                </p>
              </div>
            </button>
          ))}

          {results.topicItems.map((item) => {
            const Icon =
              item.kind === 'Questões'
                ? HelpCircle
                : item.kind === 'Flashcards'
                  ? Layers
                  : item.kind === 'Resumo'
                    ? BookOpen
                    : FileText;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  if (item.kind === 'PDF') {
                    setSelectedSubjectId(item.subject.id);
                    setSelectedTopicId(item.topic.id);
                    setActiveRoute('subjects');
                  } else {
                    setActiveRoute('study');
                  }
                  setSearchQuery('');
                }}
                className="flex items-center gap-3 p-3 rounded-[8px] bg-[#F6F5FA] hover:bg-[#EAF0F5] text-left cursor-pointer"
              >
                <Icon className="w-4 h-4 text-[#3B599A] shrink-0" />
                <div className="min-w-0">
                  <p className="text-[13px] font-bold text-[#344052] truncate">{item.title}</p>
                  <p className="text-[11.5px] text-[#526074] truncate">
                    {item.kindLabel} · {item.subject.code} · {item.topic.title}
                  </p>
                </div>
              </button>
            );
          })}

          {results.materials.map((mat) => (
            <button
              key={mat.id}
              type="button"
              onClick={() => setActiveMaterial(mat)}
              className="flex items-center gap-3 p-3 rounded-[8px] bg-[#F6F5FA] hover:bg-[#EAF0F5] text-left cursor-pointer"
            >
              <FileText className="w-4 h-4 text-[#3B599A] shrink-0" />
              <div className="min-w-0">
                <p className="text-[13px] font-bold text-[#344052] truncate">{mat.title}</p>
                <p className="text-[11.5px] text-[#526074] truncate">
                  Biblioteca · {mat.type} · {mat.durationOrSize}
                </p>
              </div>
            </button>
          ))}

          {results.tasks.map((task) => (
            <button
              key={task.id}
              type="button"
              onClick={() => {
                setSelectedDateISO(task.dateISO);
                setActiveRoute('agenda');
                setSearchQuery('');
              }}
              className="flex items-center gap-3 p-3 rounded-[8px] bg-[#F6F5FA] hover:bg-[#EAF0F5] text-left cursor-pointer"
            >
              <Calendar className="w-4 h-4 text-[#3B599A] shrink-0" />
              <div className="min-w-0">
                <p className="text-[13px] font-bold text-[#344052] truncate">{task.title}</p>
                <p className="text-[11.5px] text-[#526074] tabular-nums truncate">
                  Agenda · {task.subjectCode || 'Geral'} · {formatDateDots(task.dateISO)}
                </p>
              </div>
            </button>
          ))}
        </div>
      )}
    </section>
  );
}

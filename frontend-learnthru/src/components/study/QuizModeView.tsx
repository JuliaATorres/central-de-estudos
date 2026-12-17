import { useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Maximize2,
  Minimize2,
  RotateCcw,
  Shuffle,
  XCircle,
} from 'lucide-react';
import { DEMO_DATA_LABEL } from '../../data/initialData';
import { StudyCatalogItem } from './ReadingModeView';

interface ShuffledOption {
  text: string;
  originalIndex: number;
}

interface PreparedQuestion {
  id: string;
  prompt: string;
  options: ShuffledOption[];
  correctOriginalIndex: number;
  explanation: string;
  subjectId: string;
  subjectCode: string;
  topicId: string;
  materialId: string;
  materialTitle: string;
  isDemo?: boolean;
}

interface QuizModeViewProps {
  items: StudyCatalogItem[];
  focusMode: boolean;
  onToggleFocusMode: () => void;
  onExit: () => void;
  onRecordQuizResult: (payload: {
    subjectId: string;
    topicId?: string;
    materialIds: string[];
    quizTitle: string;
    minutes: number;
    startedAtISO: string;
    totalQuestions: number;
    correctAnswers: number;
    wrongAnswers: number;
    accuracy: number;
    questionAttempts: Array<{
      questionId: string;
      topicId: string;
      materialId: string;
      isCorrect: boolean;
    }>;
  }) => void;
}

function shuffleArray<T>(list: T[]): T[] {
  const copy = [...list];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function buildPreparedQuestions(
  items: StudyCatalogItem[],
  shuffleOptions: boolean,
  filterIds?: Set<string>
): PreparedQuestion[] {
  const all: PreparedQuestion[] = [];

  for (const item of items) {
    const questions = item.material.questions ?? [];
    for (const q of questions) {
      if (filterIds && !filterIds.has(q.id)) continue;
      const indexedOptions: ShuffledOption[] = q.options.map((text, idx) => ({
        text,
        originalIndex: idx,
      }));
      all.push({
        id: q.id,
        prompt: q.prompt,
        options: shuffleOptions ? shuffleArray(indexedOptions) : indexedOptions,
        correctOriginalIndex: q.correctIndex,
        explanation: q.explanation,
        subjectId: item.subject.id,
        subjectCode: item.subject.code,
        topicId: item.topic.id,
        materialId: item.material.id,
        materialTitle: item.material.title,
        isDemo: item.material.isDemo,
      });
    }
  }

  return all;
}

export function QuizModeView({
  items,
  focusMode,
  onToggleFocusMode,
  onExit,
  onRecordQuizResult,
}: QuizModeViewProps) {
  const startedAtRef = useRef<number>(Date.now());
  const startedAtISORef = useRef<string>(new Date().toISOString());

  const [shuffleOptions, setShuffleOptions] = useState(true);
  const [activeFilterIds, setActiveFilterIds] = useState<Set<string> | undefined>(undefined);
  const [questions, setQuestions] = useState<PreparedQuestion[]>(() =>
    buildPreparedQuestions(items, true)
  );
  const [currentIndex, setCurrentIndex] = useState(0);
  const [answersByQuestion, setAnswersByQuestion] = useState<Record<string, number>>({});
  const [checkedQuestions, setCheckedQuestions] = useState<Record<string, boolean>>({});
  const [isFinished, setIsFinished] = useState(false);
  const [reviewFilter, setReviewFilter] = useState<'all' | 'wrong'>('all');

  const currentQuestion = questions[currentIndex];
  const answeredCount = useMemo(
    () => questions.filter((q) => typeof answersByQuestion[q.id] === 'number').length,
    [questions, answersByQuestion]
  );

  const resultsSummary = useMemo(() => {
    const answered = questions.filter((q) => typeof answersByQuestion[q.id] === 'number');
    let correct = 0;
    const wrongList: PreparedQuestion[] = [];

    for (const q of answered) {
      if (answersByQuestion[q.id] === q.correctOriginalIndex) {
        correct++;
      } else {
        wrongList.push(q);
      }
    }

    const wrong = answered.length - correct;
    const accuracy = answered.length > 0 ? Math.round((correct / answered.length) * 100) : 0;

    return {
      totalPresented: questions.length,
      answeredCount: answered.length,
      correct,
      wrong,
      accuracy,
      wrongList,
    };
  }, [questions, answersByQuestion]);

  const restartWithQuestions = (
    nextQuestions: PreparedQuestion[],
    nextFilterIds: Set<string> | undefined
  ) => {
    startedAtRef.current = Date.now();
    startedAtISORef.current = new Date().toISOString();
    setActiveFilterIds(nextFilterIds);
    setQuestions(nextQuestions);
    setCurrentIndex(0);
    setAnswersByQuestion({});
    setCheckedQuestions({});
    setIsFinished(false);
    setReviewFilter('all');
  };

  const handleToggleShuffleAlternatives = () => {
    const nextShuffle = !shuffleOptions;
    setShuffleOptions(nextShuffle);
    const rebuilt = buildPreparedQuestions(items, nextShuffle, activeFilterIds);
    setQuestions((prev) => {
      // Mantém a mesma ordem de questões atual apenas reembaralhando as alternativas
      const map = new Map(rebuilt.map((q) => [q.id, q]));
      return prev.map((q) => map.get(q.id) ?? q);
    });
  };

  const handleShuffleQuestionOrder = () => {
    setQuestions((prev) => shuffleArray(prev));
    setCurrentIndex(0);
  };

  const handleSelectOption = (questionId: string, originalIndex: number) => {
    if (isFinished || checkedQuestions[questionId]) return;
    setAnswersByQuestion((prev) => ({ ...prev, [questionId]: originalIndex }));
  };

  const handleFinishQuiz = () => {
    setIsFinished(true);

    // Registra apenas resultados efetivamente respondidos pela estudante
    const answered = questions.filter((q) => typeof answersByQuestion[q.id] === 'number');
    if (answered.length === 0) return;

    const totalMinutes = Math.max(1, Math.round((Date.now() - startedAtRef.current) / 60000));
    const bySubject = new Map<
      string,
      {
        questions: PreparedQuestion[];
        correct: number;
        materialIds: Set<string>;
        topicIds: Set<string>;
      }
    >();

    for (const q of answered) {
      const entry = bySubject.get(q.subjectId) ?? {
        questions: [],
        correct: 0,
        materialIds: new Set<string>(),
        topicIds: new Set<string>(),
      };
      entry.questions.push(q);
      if (answersByQuestion[q.id] === q.correctOriginalIndex) {
        entry.correct++;
      }
      entry.materialIds.add(q.materialId);
      entry.topicIds.add(q.topicId);
      bySubject.set(q.subjectId, entry);
    }

    const subjectEntries = Array.from(bySubject.entries());
    const minutesShare = Math.max(1, Math.round(totalMinutes / Math.max(1, subjectEntries.length)));

    for (const [subjectId, data] of subjectEntries) {
      const totalQ = data.questions.length;
      const wrongQ = totalQ - data.correct;
      const accuracy = Math.round((data.correct / totalQ) * 100);
      const topicIds = Array.from(data.topicIds);
      const uniqueTitles = Array.from(new Set(data.questions.map((q) => q.materialTitle)));
      const quizTitle =
        uniqueTitles.length === 1
          ? uniqueTitles[0]
          : `Simulado combinado (${uniqueTitles.length} conjuntos)`;

      onRecordQuizResult({
        subjectId,
        topicId: topicIds.length === 1 ? topicIds[0] : undefined,
        materialIds: Array.from(data.materialIds),
        quizTitle,
        minutes: minutesShare,
        startedAtISO: startedAtISORef.current,
        totalQuestions: totalQ,
        correctAnswers: data.correct,
        wrongAnswers: wrongQ,
        accuracy,
        questionAttempts: data.questions.map((q) => ({
          questionId: q.id,
          topicId: q.topicId,
          materialId: q.materialId,
          isCorrect: answersByQuestion[q.id] === q.correctOriginalIndex,
        })),
      });
    }
  };

  const handleRedoWrongQuestions = () => {
    if (resultsSummary.wrongList.length === 0) return;
    const wrongIds = new Set(resultsSummary.wrongList.map((q) => q.id));
    const rebuilt = buildPreparedQuestions(items, shuffleOptions, wrongIds);
    restartWithQuestions(rebuilt, wrongIds);
  };

  const handleRestartAll = () => {
    const rebuilt = buildPreparedQuestions(items, shuffleOptions, undefined);
    restartWithQuestions(rebuilt, undefined);
  };

  if (questions.length === 0) {
    return (
      <div className="rounded-[10px] bg-white p-8 text-center border border-[#D6DDE6]/70 space-y-4">
        <p className="text-[15px] font-bold text-[#344052]">
          Nenhuma questão disponível nos conjuntos selecionados.
        </p>
        <button type="button" onClick={onExit} className="lt-btn lt-btn--primary">
          Voltar aos materiais
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Barra superior */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-white p-3.5 sm:px-5 rounded-[10px] border border-[#D6DDE6]/70">
        <button
          type="button"
          onClick={onExit}
          className="lt-btn lt-btn--subtle !min-h-[38px] !px-3.5"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Voltar aos materiais</span>
        </button>

        <div className="flex flex-wrap items-center gap-2">
          {!isFinished && (
            <>
              <button
                type="button"
                onClick={handleToggleShuffleAlternatives}
                aria-pressed={shuffleOptions}
                className={`lt-btn lt-btn--subtle !min-h-[38px] !px-3 ${
                  shuffleOptions ? '!bg-[#E4EAF5] !text-[#3B599A]' : ''
                }`}
              >
                <Shuffle className="w-3.5 h-3.5" />
                <span>{shuffleOptions ? 'Alternativas embaralhadas' : 'Ordem original'}</span>
              </button>

              {questions.length > 1 && (
                <button
                  type="button"
                  onClick={handleShuffleQuestionOrder}
                  className="lt-btn lt-btn--subtle !min-h-[38px] !px-3"
                >
                  <Shuffle className="w-3.5 h-3.5" />
                  <span>Embaralhar questões</span>
                </button>
              )}
            </>
          )}

          <button
            type="button"
            onClick={onToggleFocusMode}
            className={`lt-btn !min-h-[38px] !px-4 text-[12.5px] ${
              focusMode ? 'lt-btn--primary' : 'lt-btn--secondary'
            }`}
          >
            {focusMode ? (
              <>
                <Minimize2 className="w-3.5 h-3.5" />
                <span>Sair do modo de concentração</span>
              </>
            ) : (
              <>
                <Maximize2 className="w-3.5 h-3.5" />
                <span>Modo de concentração</span>
              </>
            )}
          </button>
        </div>
      </div>

      {isFinished ? (
        /* Tela de resultado e revisão detalhada */
        <section className="space-y-5">
          <div className="rounded-[10px] bg-white p-5 sm:p-6 border border-[#D6DDE6]/70 space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="text-[20px] font-bold text-[#344052]">Resultado da prática</h2>
                <p className="text-[13px] text-[#526074] mt-0.5 tabular-nums">
                  {resultsSummary.answeredCount} de {resultsSummary.totalPresented} questão(ões) respondida(s)
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {resultsSummary.wrongList.length > 0 && (
                  <button
                    type="button"
                    onClick={handleRedoWrongQuestions}
                    className="lt-btn lt-btn--secondary !min-h-[40px] !px-4 text-[13px]"
                  >
                    <RotateCcw className="w-4 h-4" />
                    <span>Refazer erradas ({resultsSummary.wrongList.length})</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleRestartAll}
                  className="lt-btn lt-btn--primary !min-h-[40px] !px-5 text-[13px]"
                >
                  <RotateCcw className="w-4 h-4" />
                  <span>Refazer todas</span>
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="rounded-[10px] bg-[#E7F4EC] text-[#1D593B] p-4">
                <p className="text-[12px] font-semibold">Acertos</p>
                <p className="text-[24px] font-extrabold tabular-nums mt-1">
                  {resultsSummary.correct}
                </p>
              </div>
              <div className="rounded-[10px] bg-[#FCE8EC] text-[#A52F48] p-4">
                <p className="text-[12px] font-semibold">Erros</p>
                <p className="text-[24px] font-extrabold tabular-nums mt-1">
                  {resultsSummary.wrong}
                </p>
              </div>
              <div className="rounded-[10px] bg-[#EAF0F5] text-[#25354F] p-4">
                <p className="text-[12px] font-semibold">Aproveitamento</p>
                <p className="text-[24px] font-extrabold tabular-nums mt-1">
                  {resultsSummary.answeredCount > 0 ? `${resultsSummary.accuracy}%` : '—'}
                </p>
              </div>
            </div>
          </div>

          {/* Filtro voluntário da revisão comentada */}
          {resultsSummary.wrongList.length > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-2 bg-white p-3 rounded-[10px] border border-[#D6DDE6]/70">
              <span className="text-[12.5px] font-semibold text-[#526074]">
                Revisão voluntária das questões:
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setReviewFilter('all')}
                  className={`px-3 py-1.5 rounded-[8px] text-[12.5px] font-semibold cursor-pointer ${
                    reviewFilter === 'all'
                      ? 'bg-[#3B599A] text-white'
                      : 'bg-[#F6F5FA] text-[#526074] hover:text-[#344052]'
                  }`}
                >
                  Todas ({questions.length})
                </button>
                <button
                  type="button"
                  onClick={() => setReviewFilter('wrong')}
                  className={`px-3 py-1.5 rounded-[8px] text-[12.5px] font-semibold cursor-pointer ${
                    reviewFilter === 'wrong'
                      ? 'bg-[#A52F48] text-white'
                      : 'bg-[#FCE8EC]/70 text-[#A52F48] hover:bg-[#FCE8EC]'
                  }`}
                >
                  Somente erradas ({resultsSummary.wrongList.length})
                </button>
              </div>
            </div>
          )}

          {/* Revisão comentada das questões */}
          <div className="space-y-4">
            {questions
              .filter((q) => {
                if (reviewFilter !== 'wrong') return true;
                const chosen = answersByQuestion[q.id];
                return typeof chosen === 'number' && chosen !== q.correctOriginalIndex;
              })
              .map((q) => {
              const idx = questions.findIndex((item) => item.id === q.id);
              const chosenOriginal = answersByQuestion[q.id];
              const wasAnswered = typeof chosenOriginal === 'number';
              const isCorrect = wasAnswered && chosenOriginal === q.correctOriginalIndex;

              return (
                <article
                  key={q.id}
                  className="rounded-[10px] bg-white p-5 border border-[#D6DDE6]/70 space-y-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[12px] font-semibold text-[#526074]">
                      Questão {idx + 1} · {q.subjectCode} · {q.materialTitle}
                    </span>
                    <span
                      className={`inline-flex items-center gap-1.5 text-[12.5px] font-bold ${
                        !wasAnswered
                          ? 'text-[#526074]'
                          : isCorrect
                            ? 'text-[#26734D]'
                            : 'text-[#A52F48]'
                      }`}
                    >
                      {wasAnswered &&
                        (isCorrect ? (
                          <CheckCircle2 className="w-4 h-4" />
                        ) : (
                          <XCircle className="w-4 h-4" />
                        ))}
                      <span>
                        {!wasAnswered ? 'Não respondida' : isCorrect ? 'Acerto' : 'Incorreta'}
                      </span>
                    </span>
                  </div>

                  <p className="text-[14.5px] font-bold text-[#344052] leading-6">{q.prompt}</p>

                  <div className="space-y-2">
                    {q.options.map((opt, optIdx) => {
                      const isRightOption = opt.originalIndex === q.correctOriginalIndex;
                      const isChosenOption = wasAnswered && opt.originalIndex === chosenOriginal;
                      let optionClass = 'bg-[#F6F5FA] border-[#D6DDE6] text-[#344052]';
                      if (isRightOption) {
                        optionClass = 'bg-[#E7F4EC] border-[#26734D] text-[#1D593B] font-semibold';
                      } else if (isChosenOption && !isRightOption) {
                        optionClass = 'bg-[#FCE8EC] border-[#A52F48] text-[#A52F48]';
                      }

                      return (
                        <div
                          key={optIdx}
                          className={`px-3.5 py-2.5 rounded-[8px] border text-[13.5px] ${optionClass}`}
                        >
                          {opt.text}
                        </div>
                      );
                    })}
                  </div>

                  <div className="rounded-[8px] bg-[#F6F5FA] p-3.5 border border-[#D6DDE6]/70">
                    <p className="text-[12px] font-bold text-[#3B599A] mb-1">Justificativa</p>
                    <p className="text-[13px] text-[#344052] leading-5">{q.explanation}</p>
                  </div>
                </article>
              );
            })}
          </div>
        </section>
      ) : (
        /* Tela interativa questão por questão */
        currentQuestion && (
          <section className="rounded-[10px] bg-white p-5 sm:p-7 border border-[#D6DDE6]/70 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-[#D6DDE6]/70">
              <div>
                <p className="text-[12px] font-semibold text-[#526074]">
                  {currentQuestion.subjectCode} · {currentQuestion.materialTitle}
                  {currentQuestion.isDemo ? ` · ${DEMO_DATA_LABEL}` : ''}
                </p>
                <p className="text-[13.5px] font-bold text-[#344052] mt-1 tabular-nums">
                  Questão {currentIndex + 1} de {questions.length} · {answeredCount} respondida(s)
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                {questions.map((q, idx) => {
                  const isCurrent = idx === currentIndex;
                  const isAnswered = typeof answersByQuestion[q.id] === 'number';
                  return (
                    <button
                      key={q.id}
                      type="button"
                      onClick={() => setCurrentIndex(idx)}
                      aria-label={`Ir para questão ${idx + 1}`}
                      className={`w-8 h-8 rounded-[8px] text-[12px] font-bold tabular-nums transition-colors cursor-pointer ${
                        isCurrent
                          ? 'bg-[#3B599A] text-white'
                          : isAnswered
                            ? 'bg-[#E4EAF5] text-[#25354F]'
                            : 'bg-[#F6F5FA] text-[#526074] hover:bg-[#EAF0F5]'
                      }`}
                    >
                      {idx + 1}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-4">
              <h2 className="text-[16px] font-bold text-[#344052] leading-6">
                {currentQuestion.prompt}
              </h2>

              <div className="space-y-2.5" role="radiogroup" aria-label="Alternativas da questão">
                {currentQuestion.options.map((opt, idx) => {
                  const chosenOriginal = answersByQuestion[currentQuestion.id];
                  const isSelected = chosenOriginal === opt.originalIndex;
                  const isChecked = Boolean(checkedQuestions[currentQuestion.id]);
                  const isRight = opt.originalIndex === currentQuestion.correctOriginalIndex;

                  let style =
                    'bg-[#F6F5FA] border-[#D6DDE6] text-[#344052] hover:bg-[#EAF0F5]';
                  if (isChecked && isRight) {
                    style = 'bg-[#E7F4EC] border-[#26734D] text-[#1D593B] font-semibold';
                  } else if (isChecked && isSelected && !isRight) {
                    style = 'bg-[#FCE8EC] border-[#A52F48] text-[#A52F48]';
                  } else if (isSelected) {
                    style = 'bg-[#E4EAF5] border-[#3B599A] text-[#17263E] font-semibold';
                  }

                  return (
                    <button
                      key={idx}
                      type="button"
                      role="radio"
                      aria-checked={isSelected}
                      onClick={() => handleSelectOption(currentQuestion.id, opt.originalIndex)}
                      className={`w-full text-left px-4 py-3 rounded-[10px] border text-[14px] leading-5 transition-colors cursor-pointer flex items-start gap-3 ${style}`}
                    >
                      <span className="font-bold tabular-nums shrink-0">
                        {String.fromCharCode(65 + idx)})
                      </span>
                      <span>{opt.text}</span>
                    </button>
                  );
                })}
              </div>

              {checkedQuestions[currentQuestion.id] && (
                <div className="rounded-[10px] bg-[#F6F5FA] p-4 border border-[#D6DDE6] space-y-1.5">
                  <p className="text-[12.5px] font-bold text-[#3B599A]">
                    Justificativa da resposta
                  </p>
                  <p className="text-[13.5px] text-[#344052] leading-5">
                    {currentQuestion.explanation}
                  </p>
                </div>
              )}
            </div>

            <div className="pt-4 border-t border-[#D6DDE6]/70 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={currentIndex === 0}
                  onClick={() => setCurrentIndex((i) => Math.max(0, i - 1))}
                  className="lt-btn lt-btn--subtle !min-h-[40px] !px-4 disabled:opacity-50"
                >
                  <ChevronLeft className="w-4 h-4" />
                  <span>Anterior</span>
                </button>

                <button
                  type="button"
                  disabled={currentIndex >= questions.length - 1}
                  onClick={() => setCurrentIndex((i) => Math.min(questions.length - 1, i + 1))}
                  className="lt-btn lt-btn--subtle !min-h-[40px] !px-4 disabled:opacity-50"
                >
                  <span>Próxima</span>
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                {typeof answersByQuestion[currentQuestion.id] === 'number' &&
                  !checkedQuestions[currentQuestion.id] && (
                    <button
                      type="button"
                      onClick={() =>
                        setCheckedQuestions((prev) => ({
                          ...prev,
                          [currentQuestion.id]: true,
                        }))
                      }
                      className="lt-btn lt-btn--secondary !min-h-[40px] !px-4 text-[13px]"
                    >
                      Conferir resposta
                    </button>
                  )}

                <button
                  type="button"
                  onClick={handleFinishQuiz}
                  className="lt-btn lt-btn--primary !min-h-[40px] !px-5 text-[13px]"
                >
                  Finalizar e corrigir
                </button>
              </div>
            </div>
          </section>
        )
      )}
    </div>
  );
}

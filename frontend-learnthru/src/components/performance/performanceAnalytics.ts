import { QuestionAttemptRecord, StudySessionLog, Subject } from '../../types/study';
import { addDaysISO, formatDateDots, formatDateShortPT, getTodayInSaoPauloISO } from '../../utils/date';

export type PerformancePeriodFilter = '7d' | '14d' | '30d' | 'all';
export type AttemptScopeFilter = 'all' | 'first' | 'repeated';
export type DataSourceMode = 'real' | 'demo';

export interface PerformanceFilters {
  period: PerformancePeriodFilter;
  subjectId: string; // 'all' | subject.id
  topicId: string; // 'all' | topic.id
  attemptScope: AttemptScopeFilter;
  dataSourceMode: DataSourceMode;
}

export interface PerformanceSummaryMetrics {
  totalAnswered: number;
  correct: number;
  wrong: number;
  accuracyPct: number | null;
  firstAttemptCount: number;
  firstAttemptCorrect: number;
  firstAttemptAccuracyPct: number | null;
  repeatedCount: number;
  repeatedCorrect: number;
  repeatedAccuracyPct: number | null;
  simulatorsCount: number;
  flashcardsStudied: number;
  flashcardSessionsCount: number;
  flashcardsKnown: number;
  flashcardsReview: number;
  hasDemoData: boolean;
}

export interface TrendPoint {
  dateISO: string;
  label: string;
  fullDate: string;
  accuracy: number;
  totalQuestions: number;
  correct: number;
  wrong: number;
  firstAttemptAccuracy: number | null;
  firstAttemptQuestions: number;
  firstAttemptCorrect: number;
  repeatedQuestions: number;
}

export interface SubjectBreakdownItem {
  subjectId: string;
  code: string;
  name: string;
  total: number;
  correct: number;
  wrong: number;
  accuracy: number;
  firstAttemptTotal: number;
  firstAttemptCorrect: number;
  firstAttemptAccuracy: number | null;
  repeatedTotal: number;
  repeatedCorrect: number;
}

export interface TopicBreakdownItem {
  key: string;
  topicId: string;
  topicTitle: string;
  subjectId: string;
  subjectCode: string;
  subjectName: string;
  total: number;
  correct: number;
  wrong: number;
  accuracy: number;
  firstAttemptTotal: number;
  firstAttemptCorrect: number;
  firstAttemptAccuracy: number | null;
  repeatedTotal: number;
  repeatedCorrect: number;
}

export interface SimulatorHistoryItem {
  sessionId: string;
  dateISO: string;
  dateLabel: string;
  title: string;
  subjectId: string;
  subjectCode: string;
  subjectName: string;
  topicId?: string;
  topicTitle: string;
  totalQuestions: number;
  correct: number;
  wrong: number;
  accuracy: number;
  firstAttemptCount: number;
  firstAttemptCorrect: number;
  repeatedCount: number;
  repeatedCorrect: number;
  isDemo: boolean;
}

export interface FlashcardSessionItem {
  sessionId: string;
  dateISO: string;
  dateLabel: string;
  subjectCode: string;
  subjectName: string;
  topicTitle: string;
  cardsReviewed: number;
  known: number;
  review: number;
  isDemo: boolean;
}

export interface PerformanceAnalyticsResult {
  summary: PerformanceSummaryMetrics;
  trend: TrendPoint[];
  bySubject: SubjectBreakdownItem[];
  byTopic: TopicBreakdownItem[];
  simulators: SimulatorHistoryItem[];
  flashcardSessions: FlashcardSessionItem[];
  periodLabel: string;
}

export function getPeriodLabel(period: PerformancePeriodFilter): string {
  switch (period) {
    case '7d':
      return 'Últimos 7 dias';
    case '14d':
      return 'Últimos 14 dias';
    case '30d':
      return 'Últimos 30 dias';
    case 'all':
    default:
      return 'Todo o período';
  }
}

export function getPeriodCutoffISO(
  period: PerformancePeriodFilter,
  referenceISO: string = getTodayInSaoPauloISO()
): string | null {
  switch (period) {
    case '7d':
      return addDaysISO(referenceISO, -6);
    case '14d':
      return addDaysISO(referenceISO, -13);
    case '30d':
      return addDaysISO(referenceISO, -29);
    case 'all':
    default:
      return null;
  }
}

function resolveTopicTitle(subjects: Subject[], subjectId: string, topicId?: string): string {
  if (!topicId) return 'Geral da disciplina';
  const subject = subjects.find((s) => s.id === subjectId);
  const topic = subject?.topics.find((t) => t.id === topicId);
  return topic?.title ?? 'Tópico removido ou geral';
}

function roundPct(correct: number, total: number): number | null {
  if (total <= 0) return null;
  return Math.round((correct / total) * 100);
}

export function hasRealPerformanceRecords(
  sessions: StudySessionLog[],
  questionAttempts: QuestionAttemptRecord[]
): boolean {
  const hasRealAttempt = questionAttempts.some((a) => !a.isDemo);
  const hasRealSession = sessions.some(
    (s) => !s.isDemo && (s.modality === 'Questões' || s.modality === 'Flashcards')
  );
  return hasRealAttempt || hasRealSession;
}

/**
 * Classifica de forma determinística cada tentativa como 1ª tentativa ou repetição
 * a partir do identificador estável da questão (questionId) em ordem cronológica,
 * garantindo que dados demonstrativos nunca interfiram em registros reais.
 */
function normalizeAttemptsByStableQuestionId(
  attempts: QuestionAttemptRecord[]
): QuestionAttemptRecord[] {
  const sorted = [...attempts].sort((a, b) => {
    const timeA = a.answeredAtISO || `${a.dateISO}T00:00:00Z`;
    const timeB = b.answeredAtISO || `${b.dateISO}T00:00:00Z`;
    if (timeA !== timeB) return timeA.localeCompare(timeB);
    return a.id.localeCompare(b.id);
  });

  const seenCount = new Map<string, number>();
  return sorted.map((attempt) => {
    const prev = seenCount.get(attempt.questionId) ?? 0;
    const nextCount = prev + 1;
    seenCount.set(attempt.questionId, nextCount);
    return {
      ...attempt,
      isFirstAttempt: prev === 0,
      attemptNumber: nextCount,
    };
  });
}

export function buildPerformanceAnalytics(
  subjects: Subject[],
  sessions: StudySessionLog[],
  questionAttempts: QuestionAttemptRecord[],
  filters: PerformanceFilters,
  referenceISO: string = getTodayInSaoPauloISO()
): PerformanceAnalyticsResult {
  const cutoffISO = getPeriodCutoffISO(filters.period, referenceISO);

  const subjectMap = new Map(subjects.map((s) => [s.id, s]));

  // Separação estrita: nunca misturar dados demonstrativos com resultados reais
  const sourceIsolatedAttempts = normalizeAttemptsByStableQuestionId(
    questionAttempts.filter((a) =>
      filters.dataSourceMode === 'demo' ? Boolean(a.isDemo) : !a.isDemo
    )
  );
  const sourceIsolatedSessions = sessions.filter((s) =>
    filters.dataSourceMode === 'demo' ? Boolean(s.isDemo) : !s.isDemo
  );

  // 1. Filtrar tentativas por período, disciplina e tópico (antes de filtrar por escopo 1ª/repetida)
  const baseScopedAttempts = sourceIsolatedAttempts.filter((attempt) => {
    if (cutoffISO && attempt.dateISO < cutoffISO) return false;
    if (filters.subjectId !== 'all' && attempt.subjectId !== filters.subjectId) return false;
    if (filters.topicId !== 'all' && attempt.topicId !== filters.topicId) return false;
    return true;
  });

  // 2. Aplicar filtro de escopo de tentativa (Todas / 1ª tentativa / Repetidas)
  const scopedAttempts = baseScopedAttempts.filter((attempt) => {
    if (filters.attemptScope === 'first') return attempt.isFirstAttempt;
    if (filters.attemptScope === 'repeated') return !attempt.isFirstAttempt;
    return true;
  });

  // 3. Filtrar sessões pelo período, disciplina e tópico
  const scopedSessions = sourceIsolatedSessions.filter((session) => {
    if (cutoffISO && session.dateISO < cutoffISO) return false;
    if (filters.subjectId !== 'all' && session.subjectId !== filters.subjectId) return false;
    if (filters.topicId !== 'all' && session.topicId !== filters.topicId) return false;
    return true;
  });

  const quizSessionsAll = scopedSessions.filter((s) => s.modality === 'Questões');
  const flashcardRawSessions = scopedSessions.filter((s) => s.modality === 'Flashcards');

  // Agrupar tentativas por sessão para compor cada simulado com consistência exata
  const attemptsBySession = new Map<string, QuestionAttemptRecord[]>();
  for (const attempt of scopedAttempts) {
    const existing = attemptsBySession.get(attempt.sessionId);
    if (existing) {
      existing.push(attempt);
    } else {
      attemptsBySession.set(attempt.sessionId, [attempt]);
    }
  }

  const baseAttemptsBySession = new Map<string, QuestionAttemptRecord[]>();
  for (const attempt of baseScopedAttempts) {
    const existing = baseAttemptsBySession.get(attempt.sessionId);
    if (existing) {
      existing.push(attempt);
    } else {
      baseAttemptsBySession.set(attempt.sessionId, [attempt]);
    }
  }

  // Simulados realizados (se escopo de tentativa estiver ativo, considerar simulados que possuam questões naquele escopo)
  const simulators: SimulatorHistoryItem[] = [];
  const sortedQuizSessions = [...quizSessionsAll].sort((a, b) =>
    a.dateISO === b.dateISO ? b.id.localeCompare(a.id) : b.dateISO.localeCompare(a.dateISO)
  );

  for (const session of sortedQuizSessions) {
    const sub = subjectMap.get(session.subjectId);
    const sessionScopedAttempts = attemptsBySession.get(session.id);
    const sessionBaseAttempts = baseAttemptsBySession.get(session.id);

    // Quando há tentativas granulares gravadas para esta sessão, derivar números delas para manter 100% de coerência com o filtro
    if (sessionBaseAttempts && sessionBaseAttempts.length > 0) {
      const targetAttempts = sessionScopedAttempts ?? [];
      if (targetAttempts.length === 0) {
        // Sessão não tem questões correspondentes ao escopo selecionado (ex.: simulado sem questões repetidas)
        continue;
      }
      const totalQ = targetAttempts.length;
      const correctQ = targetAttempts.filter((a) => a.isCorrect).length;
      const wrongQ = totalQ - correctQ;
      const firstList = targetAttempts.filter((a) => a.isFirstAttempt);
      const repList = targetAttempts.filter((a) => !a.isFirstAttempt);

      simulators.push({
        sessionId: session.id,
        dateISO: session.dateISO,
        dateLabel: formatDateDots(session.dateISO),
        title: session.quizTitle ?? 'Simulado de questões',
        subjectId: session.subjectId,
        subjectCode: sub?.code ?? 'DISC',
        subjectName: sub?.name ?? 'Disciplina',
        topicId: session.topicId,
        topicTitle: resolveTopicTitle(subjects, session.subjectId, session.topicId),
        totalQuestions: totalQ,
        correct: correctQ,
        wrong: wrongQ,
        accuracy: Math.round((correctQ / totalQ) * 100),
        firstAttemptCount: firstList.length,
        firstAttemptCorrect: firstList.filter((a) => a.isCorrect).length,
        repeatedCount: repList.length,
        repeatedCorrect: repList.filter((a) => a.isCorrect).length,
        isDemo: Boolean(session.isDemo),
      });
    } else if (typeof session.totalQuestions === 'number' && session.totalQuestions > 0) {
      // Fallback caso exista alguma sessão sem array granular de tentativas
      const firstQ = session.firstAttemptQuestions ?? session.totalQuestions;
      const firstCorrect = session.firstAttemptCorrect ?? session.correctAnswers ?? 0;
      const repQ = session.repeatedQuestions ?? 0;
      const repCorrect = session.repeatedCorrect ?? 0;

      let totalQ = session.totalQuestions;
      let correctQ = session.correctAnswers ?? 0;

      if (filters.attemptScope === 'first') {
        totalQ = firstQ;
        correctQ = firstCorrect;
      } else if (filters.attemptScope === 'repeated') {
        totalQ = repQ;
        correctQ = repCorrect;
      }

      if (totalQ <= 0) continue;

      simulators.push({
        sessionId: session.id,
        dateISO: session.dateISO,
        dateLabel: formatDateDots(session.dateISO),
        title: session.quizTitle ?? 'Simulado de questões',
        subjectId: session.subjectId,
        subjectCode: sub?.code ?? 'DISC',
        subjectName: sub?.name ?? 'Disciplina',
        topicId: session.topicId,
        topicTitle: resolveTopicTitle(subjects, session.subjectId, session.topicId),
        totalQuestions: totalQ,
        correct: correctQ,
        wrong: Math.max(0, totalQ - correctQ),
        accuracy: Math.round((correctQ / totalQ) * 100),
        firstAttemptCount: filters.attemptScope === 'repeated' ? 0 : firstQ,
        firstAttemptCorrect: filters.attemptScope === 'repeated' ? 0 : firstCorrect,
        repeatedCount: filters.attemptScope === 'first' ? 0 : repQ,
        repeatedCorrect: filters.attemptScope === 'first' ? 0 : repCorrect,
        isDemo: Boolean(session.isDemo),
      });
    }
  }

  // 4. Métricas principais estritamente baseadas nas respostas registradas
  const totalAnswered = scopedAttempts.length;
  const correct = scopedAttempts.filter((a) => a.isCorrect).length;
  const wrong = totalAnswered - correct;
  const accuracyPct = roundPct(correct, totalAnswered);

  const firstAttemptBase = baseScopedAttempts.filter((a) => a.isFirstAttempt);
  const repeatedBase = baseScopedAttempts.filter((a) => !a.isFirstAttempt);

  const firstAttemptCount =
    filters.attemptScope === 'repeated' ? 0 : firstAttemptBase.length;
  const firstAttemptCorrect =
    filters.attemptScope === 'repeated'
      ? 0
      : firstAttemptBase.filter((a) => a.isCorrect).length;

  const repeatedCount = filters.attemptScope === 'first' ? 0 : repeatedBase.length;
  const repeatedCorrect =
    filters.attemptScope === 'first'
      ? 0
      : repeatedBase.filter((a) => a.isCorrect).length;

  // 5. Flashcards estudados (autoavaliação mantida estritamente separada)
  const flashcardSessions: FlashcardSessionItem[] = [...flashcardRawSessions]
    .sort((a, b) => b.dateISO.localeCompare(a.dateISO))
    .map((s) => {
      const sub = subjectMap.get(s.subjectId);
      return {
        sessionId: s.id,
        dateISO: s.dateISO,
        dateLabel: formatDateDots(s.dateISO),
        subjectCode: sub?.code ?? 'DISC',
        subjectName: sub?.name ?? 'Disciplina',
        topicTitle: resolveTopicTitle(subjects, s.subjectId, s.topicId),
        cardsReviewed: s.cardsReviewed ?? 0,
        known: s.selfAssessedKnown ?? 0,
        review: s.selfAssessedReview ?? 0,
        isDemo: Boolean(s.isDemo),
      };
    });

  const flashcardsStudied = flashcardSessions.reduce((sum, s) => sum + s.cardsReviewed, 0);
  const flashcardsKnown = flashcardSessions.reduce((sum, s) => sum + s.known, 0);
  const flashcardsReview = flashcardSessions.reduce((sum, s) => sum + s.review, 0);

  const hasDemoData =
    scopedAttempts.some((a) => a.isDemo) ||
    simulators.some((s) => s.isDemo) ||
    flashcardSessions.some((s) => s.isDemo);

  // 6. Série temporal diária para gráfico de linha
  const attemptsByDate = new Map<string, QuestionAttemptRecord[]>();
  for (const attempt of scopedAttempts) {
    const arr = attemptsByDate.get(attempt.dateISO);
    if (arr) arr.push(attempt);
    else attemptsByDate.set(attempt.dateISO, [attempt]);
  }

  const trendDates = Array.from(attemptsByDate.keys()).sort((a, b) => a.localeCompare(b));
  const trend: TrendPoint[] = trendDates.map((dateISO) => {
    const dayAttempts = attemptsByDate.get(dateISO) ?? [];
    const totalQ = dayAttempts.length;
    const correctQ = dayAttempts.filter((a) => a.isCorrect).length;
    const firstList = dayAttempts.filter((a) => a.isFirstAttempt);
    const firstCorrect = firstList.filter((a) => a.isCorrect).length;
    const repCount = dayAttempts.length - firstList.length;

    return {
      dateISO,
      label: formatDateShortPT(dateISO),
      fullDate: formatDateDots(dateISO),
      accuracy: Math.round((correctQ / totalQ) * 100),
      totalQuestions: totalQ,
      correct: correctQ,
      wrong: totalQ - correctQ,
      firstAttemptAccuracy: roundPct(firstCorrect, firstList.length),
      firstAttemptQuestions: firstList.length,
      firstAttemptCorrect: firstCorrect,
      repeatedQuestions: repCount,
    };
  });

  // 7. Agregação por disciplina
  const attemptsBySubject = new Map<string, QuestionAttemptRecord[]>();
  for (const attempt of scopedAttempts) {
    const arr = attemptsBySubject.get(attempt.subjectId);
    if (arr) arr.push(attempt);
    else attemptsBySubject.set(attempt.subjectId, [attempt]);
  }

  const bySubject: SubjectBreakdownItem[] = [];
  for (const [subjectId, list] of attemptsBySubject.entries()) {
    const sub = subjectMap.get(subjectId);
    const total = list.length;
    const corr = list.filter((a) => a.isCorrect).length;
    const firstList = list.filter((a) => a.isFirstAttempt);
    const firstCorr = firstList.filter((a) => a.isCorrect).length;
    const repList = list.filter((a) => !a.isFirstAttempt);
    const repCorr = repList.filter((a) => a.isCorrect).length;

    bySubject.push({
      subjectId,
      code: sub?.code ?? 'DISC',
      name: sub?.name ?? 'Disciplina',
      total,
      correct: corr,
      wrong: total - corr,
      accuracy: Math.round((corr / total) * 100),
      firstAttemptTotal: firstList.length,
      firstAttemptCorrect: firstCorr,
      firstAttemptAccuracy: roundPct(firstCorr, firstList.length),
      repeatedTotal: repList.length,
      repeatedCorrect: repCorr,
    });
  }
  bySubject.sort((a, b) => a.code.localeCompare(b.code));

  // 8. Agregação por tópico
  const attemptsByTopic = new Map<string, QuestionAttemptRecord[]>();
  for (const attempt of scopedAttempts) {
    const key = `${attempt.subjectId}::${attempt.topicId ?? 'geral'}`;
    const arr = attemptsByTopic.get(key);
    if (arr) arr.push(attempt);
    else attemptsByTopic.set(key, [attempt]);
  }

  const byTopic: TopicBreakdownItem[] = [];
  for (const [key, list] of attemptsByTopic.entries()) {
    const sample = list[0];
    const sub = subjectMap.get(sample.subjectId);
    const total = list.length;
    const corr = list.filter((a) => a.isCorrect).length;
    const firstList = list.filter((a) => a.isFirstAttempt);
    const firstCorr = firstList.filter((a) => a.isCorrect).length;
    const repList = list.filter((a) => !a.isFirstAttempt);
    const repCorr = repList.filter((a) => a.isCorrect).length;

    byTopic.push({
      key,
      topicId: sample.topicId ?? 'geral',
      topicTitle: resolveTopicTitle(subjects, sample.subjectId, sample.topicId),
      subjectId: sample.subjectId,
      subjectCode: sub?.code ?? 'DISC',
      subjectName: sub?.name ?? 'Disciplina',
      total,
      correct: corr,
      wrong: total - corr,
      accuracy: Math.round((corr / total) * 100),
      firstAttemptTotal: firstList.length,
      firstAttemptCorrect: firstCorr,
      firstAttemptAccuracy: roundPct(firstCorr, firstList.length),
      repeatedTotal: repList.length,
      repeatedCorrect: repCorr,
    });
  }
  byTopic.sort((a, b) =>
    a.subjectCode === b.subjectCode
      ? a.topicTitle.localeCompare(b.topicTitle)
      : a.subjectCode.localeCompare(b.subjectCode)
  );

  return {
    summary: {
      totalAnswered,
      correct,
      wrong,
      accuracyPct,
      firstAttemptCount,
      firstAttemptCorrect,
      firstAttemptAccuracyPct: roundPct(firstAttemptCorrect, firstAttemptCount),
      repeatedCount,
      repeatedCorrect,
      repeatedAccuracyPct: roundPct(repeatedCorrect, repeatedCount),
      simulatorsCount: simulators.length,
      flashcardsStudied,
      flashcardSessionsCount: flashcardSessions.length,
      flashcardsKnown,
      flashcardsReview,
      hasDemoData,
    },
    trend,
    bySubject,
    byTopic,
    simulators,
    flashcardSessions,
    periodLabel: getPeriodLabel(filters.period),
  };
}

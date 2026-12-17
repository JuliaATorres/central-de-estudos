import { useEffect, useMemo, useState } from 'react';
import {
  BookOpen,
  CheckCircle2,
  ClipboardCheck,
  Filter,
  HelpCircle,
  Info,
  Layers,
  RotateCcw,
} from 'lucide-react';
import { useStudy } from '../context/StudyContext';
import { DEMO_DATA_LABEL } from '../data/initialData';
import {
  AccuracyTrendChart,
  HitsErrorsDistributionChart,
  SubjectAccuracyBarChart,
} from '../components/performance/PerformanceCharts';
import {
  AttemptScopeFilter,
  buildPerformanceAnalytics,
  DataSourceMode,
  hasRealPerformanceRecords,
  PerformancePeriodFilter,
} from '../components/performance/performanceAnalytics';

export function PerformanceView() {
  const { state, setActiveRoute, remote } = useStudy();
  const hasRealRecords = useMemo(
    () => hasRealPerformanceRecords(state.sessions, state.questionAttempts),
    [state.sessions, state.questionAttempts]
  );
  const hasDemoRecords = useMemo(
    () =>
      state.questionAttempts.some((a) => Boolean(a.isDemo)) ||
      state.sessions.some((s) => Boolean(s.isDemo)),
    [state.sessions, state.questionAttempts]
  );

  const [dataSourceMode, setDataSourceMode] = useState<DataSourceMode>(() =>
    remote || hasRealPerformanceRecords(state.sessions, state.questionAttempts) ? 'real' : 'demo'
  );
  const [period, setPeriod] = useState<PerformancePeriodFilter>('all');
  const [subjectId, setSubjectId] = useState<string>('all');
  const [topicId, setTopicId] = useState<string>('all');
  const [attemptScope, setAttemptScope] = useState<AttemptScopeFilter>('all');

  useEffect(() => {
    if (hasRealRecords) {
      setDataSourceMode((prev) => (remote || prev !== 'demo' ? 'real' : prev));
    } else if (hasDemoRecords) {
      setDataSourceMode('demo');
    }
  }, [hasRealRecords, hasDemoRecords, remote]);

  const activeSourceAttempts = useMemo(
    () =>
      state.questionAttempts.filter((a) =>
        dataSourceMode === 'demo' ? Boolean(a.isDemo) : !a.isDemo
      ),
    [state.questionAttempts, dataSourceMode]
  );
  const activeSourceSessions = useMemo(
    () =>
      state.sessions.filter((s) =>
        dataSourceMode === 'demo' ? Boolean(s.isDemo) : !s.isDemo
      ),
    [state.sessions, dataSourceMode]
  );

  const availableSubjects = useMemo(
    () =>
      state.subjects.filter(
        (sub) =>
          !sub.archived ||
          activeSourceAttempts.some((a) => a.subjectId === sub.id) ||
          activeSourceSessions.some((s) => s.subjectId === sub.id)
      ),
    [state.subjects, activeSourceAttempts, activeSourceSessions]
  );

  const availableTopics = useMemo(() => {
    if (subjectId === 'all') return [];
    const subject = state.subjects.find((s) => s.id === subjectId);
    if (!subject) return [];
    return subject.topics.filter(
      (t) =>
        !t.archived ||
        activeSourceAttempts.some((a) => a.subjectId === subjectId && a.topicId === t.id) ||
        activeSourceSessions.some((s) => s.subjectId === subjectId && s.topicId === t.id)
    );
  }, [state.subjects, activeSourceAttempts, activeSourceSessions, subjectId]);

  const analytics = useMemo(
    () =>
      buildPerformanceAnalytics(
        state.subjects,
        state.sessions,
        state.questionAttempts,
        {
          period,
          subjectId,
          topicId,
          attemptScope,
          dataSourceMode,
        }
      ),
    [
      state.subjects,
      state.sessions,
      state.questionAttempts,
      period,
      subjectId,
      topicId,
      attemptScope,
      dataSourceMode,
    ]
  );

  const handleSubjectChange = (nextSubjectId: string) => {
    setSubjectId(nextSubjectId);
    setTopicId('all');
  };

  const resetFilters = () => {
    setPeriod('all');
    setSubjectId('all');
    setTopicId('all');
    setAttemptScope('all');
  };

  const hasActiveFilters =
    period !== 'all' || subjectId !== 'all' || topicId !== 'all' || attemptScope !== 'all';

  const { summary } = analytics;
  const hasAnyQuizData = summary.totalAnswered > 0 || summary.simulatorsCount > 0;

  return (
    <div className="space-y-6">
      {/* Cabeçalho */}
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-3">
        <div>
          <h1 className="text-[24px] font-bold text-[#344052] leading-8">Desempenho</h1>
          <p className="text-[13.5px] text-[#526074] mt-0.5">
            Análise objetiva das suas respostas em questões e simulados, no seu próprio ritmo.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setActiveRoute('study')}
          className="lt-btn lt-btn--primary self-start sm:self-auto"
        >
          <BookOpen className="w-4 h-4" />
          <span>Ir para Estudar</span>
        </button>
      </div>

      {/* Identificação transparente no topo da página + separação estrita entre real e demonstrativo */}
      {(dataSourceMode === 'demo' || (hasRealRecords && hasDemoRecords)) && (
        <section
          aria-label="Origem dos dados exibidos"
          className={`rounded-[10px] border px-4 py-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 ${
            dataSourceMode === 'demo'
              ? 'bg-[#EAF0F5] border-[#9EACC9] text-[#25354F]'
              : 'bg-white border-[#D6DDE6]/80 text-[#344052]'
          }`}
        >
          <div className="flex items-start gap-2.5 text-[13px]">
            <Info className="w-4 h-4 text-[#3B599A] shrink-0 mt-0.5" />
            <div>
              {dataSourceMode === 'demo' ? (
                <p>
                  <span className="font-bold">{DEMO_DATA_LABEL}:</span> os indicadores e gráficos
                  abaixo ilustram um exemplo de histórico e nunca são misturados com seus
                  resultados reais.
                </p>
              ) : (
                <p>
                  <span className="font-bold">Resultados reais:</span> todas as estatísticas abaixo
                  consideram exclusivamente suas sessões registradas, sem mistura com dados
                  demonstrativos.
                </p>
              )}
            </div>
          </div>

          {hasRealRecords && hasDemoRecords && (
            <div
              role="group"
              aria-label="Selecionar conjunto de dados exibido"
              className="inline-flex items-center gap-1 p-1 rounded-[10px] bg-white/80 border border-[#D6DDE6] shrink-0 self-start sm:self-auto"
            >
              <button
                type="button"
                onClick={() => setDataSourceMode('real')}
                className={`px-3 py-1 rounded-[7px] text-[12px] font-semibold transition-colors cursor-pointer ${
                  dataSourceMode === 'real'
                    ? 'bg-[#3B599A] text-white'
                    : 'text-[#526074] hover:text-[#344052]'
                }`}
              >
                Resultados reais
              </button>
              <button
                type="button"
                onClick={() => setDataSourceMode('demo')}
                className={`px-3 py-1 rounded-[7px] text-[12px] font-semibold transition-colors cursor-pointer ${
                  dataSourceMode === 'demo'
                    ? 'bg-[#3B599A] text-white'
                    : 'text-[#526074] hover:text-[#344052]'
                }`}
              >
                Exemplo demonstrativo
              </button>
            </div>
          )}
        </section>
      )}

      {/* Filtros */}
      <section
        aria-label="Filtros de desempenho"
        className="rounded-[10px] bg-white border border-[#D6DDE6]/70 p-4 sm:p-5 space-y-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-[#344052]">
            <Filter className="w-4 h-4 text-[#3B599A]" />
            <h2 className="text-[14px] font-bold">Filtros da análise</h2>
          </div>

          {hasActiveFilters && (
            <button
              type="button"
              onClick={resetFilters}
              className="lt-btn lt-btn--subtle"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Limpar filtros</span>
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div>
            <label htmlFor="perf-filter-period" className="block text-[12px] font-semibold text-[#526074] mb-1">
              Período
            </label>
            <select
              id="perf-filter-period"
              value={period}
              onChange={(e) => setPeriod(e.target.value as PerformancePeriodFilter)}
              className="w-full min-h-[42px] px-3 py-2 rounded-[10px] border border-[#D6DDE6] bg-[#F6F5FA] text-[13.5px] font-medium text-[#344052]"
            >
              <option value="all">Todo o período</option>
              <option value="7d">Últimos 7 dias</option>
              <option value="14d">Últimos 14 dias</option>
              <option value="30d">Últimos 30 dias</option>
            </select>
          </div>

          <div>
            <label htmlFor="perf-filter-subject" className="block text-[12px] font-semibold text-[#526074] mb-1">
              Disciplina
            </label>
            <select
              id="perf-filter-subject"
              value={subjectId}
              onChange={(e) => handleSubjectChange(e.target.value)}
              className="w-full min-h-[42px] px-3 py-2 rounded-[10px] border border-[#D6DDE6] bg-[#F6F5FA] text-[13.5px] font-medium text-[#344052]"
            >
              <option value="all">Todas as disciplinas</option>
              {availableSubjects.map((sub) => (
                <option key={sub.id} value={sub.id}>
                  {sub.code} — {sub.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="perf-filter-topic" className="block text-[12px] font-semibold text-[#526074] mb-1">
              Tópico
            </label>
            <select
              id="perf-filter-topic"
              value={topicId}
              onChange={(e) => setTopicId(e.target.value)}
              disabled={subjectId === 'all' || availableTopics.length === 0}
              className="w-full min-h-[42px] px-3 py-2 rounded-[10px] border border-[#D6DDE6] bg-[#F6F5FA] text-[13.5px] font-medium text-[#344052] disabled:opacity-60 disabled:cursor-not-allowed"
            >
              <option value="all">
                {subjectId === 'all'
                  ? 'Selecione uma disciplina'
                  : availableTopics.length === 0
                    ? 'Sem tópicos cadastrados'
                    : 'Todos os tópicos'}
              </option>
              {availableTopics.map((topic) => (
                <option key={topic.id} value={topic.id}>
                  {topic.title}
                </option>
              ))}
            </select>
          </div>

          <div>
            <span className="block text-[12px] font-semibold text-[#526074] mb-1">
              Tipo de tentativa (questões)
            </span>
            <div
              role="group"
              aria-label="Filtrar por tipo de tentativa"
              className="grid grid-cols-3 gap-1 p-1 rounded-[10px] bg-[#F6F5FA] border border-[#D6DDE6] min-h-[42px]"
            >
              {[
                { id: 'all' as const, label: 'Todas' },
                { id: 'first' as const, label: '1ª tent.' },
                { id: 'repeated' as const, label: 'Repetidas' },
              ].map((opt) => {
                const active = attemptScope === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setAttemptScope(opt.id)}
                    className={`rounded-[7px] px-2 py-1 text-[12px] font-semibold transition-colors cursor-pointer ${
                      active
                        ? 'bg-[#3B599A] text-white shadow-xs'
                        : 'text-[#526074] hover:text-[#344052]'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </section>

      {/* Indicadores principais (KPIs) */}
      <section aria-label="Indicadores de desempenho" className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3.5">
        <div className="rounded-[10px] bg-[#3B599A] text-white p-4 flex flex-col justify-between">
          <div className="flex items-center justify-between gap-2">
            <p className="text-[12px] text-white/85 font-semibold">Questões respondidas</p>
            <HelpCircle className="w-4 h-4 text-white/80 shrink-0" />
          </div>
          <p className="text-[24px] font-extrabold tabular-nums mt-2">{summary.totalAnswered}</p>
          <p className="text-[11.5px] text-white/85 mt-1 tabular-nums">
            {summary.firstAttemptCount} em 1ª tent. · {summary.repeatedCount} repetidas
          </p>
        </div>

        <div className="rounded-[10px] bg-[#7C90BC] text-[#17263E] p-4 flex flex-col justify-between">
          <div className="flex items-center justify-between gap-2">
            <p className="text-[12px] font-semibold">Acertos e erros</p>
            <CheckCircle2 className="w-4 h-4 text-[#17263E]/80 shrink-0" />
          </div>
          <p className="text-[22px] font-extrabold tabular-nums mt-2">
            {summary.correct} / {summary.wrong}
          </p>
          <p className="text-[11.5px] mt-1 tabular-nums">
            {summary.correct} acertos · {summary.wrong} erros (objetivas)
          </p>
        </div>

        <div className="rounded-[10px] bg-[#A3B1D5] text-[#25354F] p-4 flex flex-col justify-between">
          <div className="flex items-center justify-between gap-2">
            <p className="text-[12px] font-semibold">Aproveitamento</p>
          </div>
          <p className="text-[24px] font-extrabold tabular-nums mt-2">
            {summary.accuracyPct !== null ? `${summary.accuracyPct}%` : '—'}
          </p>
          <p className="text-[11.5px] mt-1 tabular-nums">
            Base: {summary.totalAnswered} {summary.totalAnswered === 1 ? 'questão' : 'questões'}
            {summary.firstAttemptAccuracyPct !== null && attemptScope === 'all'
              ? ` · 1ª tent.: ${summary.firstAttemptAccuracyPct}%`
              : ''}
          </p>
        </div>

        <div className="rounded-[10px] bg-white border border-[#D6DDE6]/70 text-[#344052] p-4 flex flex-col justify-between">
          <div className="flex items-center justify-between gap-2">
            <p className="text-[12px] text-[#526074] font-semibold">Simulados realizados</p>
            <ClipboardCheck className="w-4 h-4 text-[#3B599A] shrink-0" />
          </div>
          <p className="text-[24px] font-extrabold tabular-nums mt-2">{summary.simulatorsCount}</p>
          <p className="text-[11.5px] text-[#526074] mt-1">{analytics.periodLabel}</p>
        </div>

        <div className="rounded-[10px] bg-white border border-[#D6DDE6]/70 text-[#344052] p-4 flex flex-col justify-between">
          <div className="flex items-center justify-between gap-2">
            <p className="text-[12px] text-[#526074] font-semibold">Flashcards estudados</p>
            <Layers className="w-4 h-4 text-[#7C90BC] shrink-0" />
          </div>
          <p className="text-[24px] font-extrabold tabular-nums mt-2">{summary.flashcardsStudied}</p>
          <p className="text-[11.5px] text-[#526074] mt-1 tabular-nums">
            {summary.flashcardSessionsCount}{' '}
            {summary.flashcardSessionsCount === 1 ? 'sessão' : 'sessões'} (autoavaliação)
          </p>
        </div>
      </section>

      {/* Estado vazio global quando não há questões nem simulados no recorte */}
      {!hasAnyQuizData && summary.flashcardsStudied === 0 && (
        <section className="rounded-[10px] bg-white border border-[#D6DDE6]/70 p-8 text-center space-y-3">
          <p className="text-[16px] font-bold text-[#344052]">
            Nenhum registro encontrado para este filtro
          </p>
          <p className="text-[13.5px] text-[#526074] max-w-lg mx-auto">
            As métricas aparecem automaticamente conforme você conclui simulados de questões ou sessões
            de flashcards na aba Estudar.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
            {hasActiveFilters && (
              <button
                type="button"
                onClick={resetFilters}
                className="lt-btn lt-btn--secondary"
              >
                Limpar filtros
              </button>
            )}
            <button
              type="button"
              onClick={() => setActiveRoute('study')}
              className="lt-btn lt-btn--primary"
            >
              Explorar simulados em Estudar
            </button>
          </div>
        </section>
      )}

      {/* Gráficos de evolução e distribuição */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <section className="lg:col-span-8 min-w-0 rounded-[10px] bg-white p-5 sm:p-6 border border-[#D6DDE6]/70">
          <div className="flex flex-wrap items-start justify-between gap-2 mb-4">
            <div>
              <h2 className="text-[16px] font-bold text-[#344052]">
                Evolução do aproveitamento
              </h2>
              <p className="text-[12.5px] text-[#526074]">
                Percentual de acertos por data · Base considerada: {summary.totalAnswered}{' '}
                {summary.totalAnswered === 1 ? 'questão' : 'questões'}
              </p>
            </div>
            {summary.firstAttemptAccuracyPct !== null && summary.repeatedCount > 0 && (
              <span className="text-[12px] font-semibold text-[#526074] bg-[#F6F5FA] border border-[#D6DDE6]/70 rounded-[8px] px-2.5 py-1 tabular-nums">
                1ª tentativa: {summary.firstAttemptAccuracyPct}% ({summary.firstAttemptCorrect}/
                {summary.firstAttemptCount}) · Repetidas: {summary.repeatedAccuracyPct}% (
                {summary.repeatedCorrect}/{summary.repeatedCount})
              </span>
            )}
          </div>

          <AccuracyTrendChart data={analytics.trend} attemptScope={attemptScope} />
        </section>

        <section className="lg:col-span-4 min-w-0 rounded-[10px] bg-white p-5 sm:p-6 border border-[#D6DDE6]/70 flex flex-col">
          <div className="mb-3">
            <h2 className="text-[16px] font-bold text-[#344052]">
              Distribuição de acertos e erros
            </h2>
            <p className="text-[12.5px] text-[#526074] tabular-nums">
              Base: {summary.totalAnswered} {summary.totalAnswered === 1 ? 'questão' : 'questões'}
            </p>
          </div>

          <div className="flex-1">
            <HitsErrorsDistributionChart
              correct={summary.correct}
              wrong={summary.wrong}
              total={summary.totalAnswered}
            />
          </div>
        </section>
      </div>

      {/* Gráfico de barras por disciplina */}
      <section className="rounded-[10px] bg-white p-5 sm:p-6 border border-[#D6DDE6]/70">
        <div className="flex flex-wrap items-start justify-between gap-2 mb-4">
          <div>
            <h2 className="text-[16px] font-bold text-[#344052]">
              Aproveitamento por disciplina
            </h2>
            <p className="text-[12.5px] text-[#526074]">
              Comparação entre disciplinas com base nas questões respondidas ({analytics.periodLabel})
            </p>
          </div>
          <span className="text-[12px] font-semibold text-[#526074] tabular-nums">
            Total considerado: {summary.totalAnswered}{' '}
            {summary.totalAnswered === 1 ? 'questão' : 'questões'}
          </span>
        </div>

        <SubjectAccuracyBarChart data={analytics.bySubject} />
      </section>

      {/* Desempenho por tópico */}
      <section className="rounded-[10px] bg-white p-5 sm:p-6 border border-[#D6DDE6]/70">
        <div className="flex flex-wrap items-start justify-between gap-2 mb-4">
          <div>
            <h2 className="text-[16px] font-bold text-[#344052]">Desempenho por tópico</h2>
            <p className="text-[12.5px] text-[#526074]">
              Detalhamento por assunto, separando primeiras tentativas de questões repetidas.
            </p>
          </div>
          <span className="text-[12px] font-semibold text-[#526074] tabular-nums">
            {analytics.byTopic.length}{' '}
            {analytics.byTopic.length === 1 ? 'tópico com registros' : 'tópicos com registros'}
          </span>
        </div>

        {analytics.byTopic.length === 0 ? (
          <div className="rounded-[10px] bg-[#F6F5FA] border border-dashed border-[#D6DDE6] p-6 text-center text-[13px] text-[#526074]">
            Nenhum tópico possui questões respondidas para o filtro selecionado.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse min-w-[640px]">
              <thead>
                <tr className="border-b border-[#D6DDE6] text-[12px] font-bold text-[#526074]">
                  <th className="py-2.5 pr-4">Disciplina / Tópico</th>
                  <th className="py-2.5 px-3 text-right">1ª tentativa</th>
                  <th className="py-2.5 px-3 text-right">Repetidas</th>
                  <th className="py-2.5 px-3 text-right">Acertos / Base</th>
                  <th className="py-2.5 pl-3 text-right">Aproveitamento</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#D6DDE6]/60 text-[13px]">
                {analytics.byTopic.map((item) => (
                  <tr key={item.key} className="hover:bg-[#F6F5FA]/70 transition-colors">
                    <td className="py-3 pr-4">
                      <p className="font-bold text-[#344052]">{item.topicTitle}</p>
                      <p className="text-[12px] text-[#526074]">
                        {item.subjectCode} — {item.subjectName}
                      </p>
                    </td>
                    <td className="py-3 px-3 text-right tabular-nums text-[#344052]">
                      {item.firstAttemptTotal > 0 ? (
                        <span>
                          {item.firstAttemptCorrect}/{item.firstAttemptTotal}{' '}
                          <span className="text-[#526074]">({item.firstAttemptAccuracy}%)</span>
                        </span>
                      ) : (
                        <span className="text-[#526074]">—</span>
                      )}
                    </td>
                    <td className="py-3 px-3 text-right tabular-nums text-[#344052]">
                      {item.repeatedTotal > 0 ? (
                        <span>
                          {item.repeatedCorrect}/{item.repeatedTotal}
                        </span>
                      ) : (
                        <span className="text-[#526074]">0</span>
                      )}
                    </td>
                    <td className="py-3 px-3 text-right tabular-nums font-semibold text-[#344052]">
                      {item.correct}/{item.total}{' '}
                      <span className="text-[#526074] font-normal">
                        ({item.total} {item.total === 1 ? 'q.' : 'qs.'})
                      </span>
                    </td>
                    <td className="py-3 pl-3 text-right tabular-nums">
                      <span className="inline-flex items-center justify-end gap-2 font-bold text-[#3B599A]">
                        {item.accuracy}%
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Histórico dos simulados realizados */}
      <section className="rounded-[10px] bg-white p-5 sm:p-6 border border-[#D6DDE6]/70">
        <div className="flex flex-wrap items-start justify-between gap-2 mb-4">
          <div>
            <h2 className="text-[16px] font-bold text-[#344052]">
              Histórico dos simulados realizados
            </h2>
            <p className="text-[12.5px] text-[#526074]">
              Sessões concluídas na modalidade Questões com contagem exata de acertos e tentativas.
            </p>
          </div>
          <span className="text-[12px] font-semibold text-[#526074] tabular-nums">
            {analytics.simulators.length}{' '}
            {analytics.simulators.length === 1 ? 'simulado' : 'simulados'}
          </span>
        </div>

        {analytics.simulators.length === 0 ? (
          <div className="rounded-[10px] bg-[#F6F5FA] border border-dashed border-[#D6DDE6] p-6 text-center text-[13px] text-[#526074]">
            Nenhum simulado concluído para os filtros selecionados.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse min-w-[680px]">
              <thead>
                <tr className="border-b border-[#D6DDE6] text-[12px] font-bold text-[#526074]">
                  <th className="py-2.5 pr-4">Data</th>
                  <th className="py-2.5 px-3">Simulado</th>
                  <th className="py-2.5 px-3">Disciplina / Tópico</th>
                  <th className="py-2.5 px-3 text-right">Questões (1ª / rep.)</th>
                  <th className="py-2.5 px-3 text-right">Acertos / Erros</th>
                  <th className="py-2.5 pl-3 text-right">Aproveitamento</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#D6DDE6]/60 text-[13px]">
                {analytics.simulators.map((sim) => (
                  <tr key={sim.sessionId} className="hover:bg-[#F6F5FA]/70 transition-colors">
                    <td className="py-3 pr-4 whitespace-nowrap text-[#526074] tabular-nums font-medium">
                      {sim.dateLabel}
                    </td>
                    <td className="py-3 px-3">
                      <span className="font-bold text-[#344052]">{sim.title}</span>
                      {sim.isDemo && (
                        <span className="ml-2 text-[11px] font-semibold text-[#526074] bg-[#F6F5FA] border border-[#D6DDE6] rounded-[6px] px-1.5 py-0.5">
                          Demo
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-3">
                      <p className="font-semibold text-[#344052]">{sim.subjectCode}</p>
                      <p className="text-[12px] text-[#526074]">{sim.topicTitle}</p>
                    </td>
                    <td className="py-3 px-3 text-right tabular-nums text-[#344052]">
                      {sim.totalQuestions}{' '}
                      <span className="text-[#526074]">
                        ({sim.firstAttemptCount} / {sim.repeatedCount})
                      </span>
                    </td>
                    <td className="py-3 px-3 text-right tabular-nums">
                      <span className="font-semibold text-[#3B599A]">{sim.correct}</span>
                      <span className="text-[#526074]"> / </span>
                      <span className="font-semibold text-[#A52F48]">{sim.wrong}</span>
                    </td>
                    <td className="py-3 pl-3 text-right tabular-nums font-extrabold text-[#3B599A]">
                      {sim.accuracy}%
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Flashcards estudados (autoavaliação separada das questões objetivas) */}
      <section className="rounded-[10px] bg-white p-5 sm:p-6 border border-[#D6DDE6]/70 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <h2 className="text-[16px] font-bold text-[#344052]">
              Flashcards estudados (autoavaliação)
            </h2>
            <p className="text-[12.5px] text-[#526074]">
              A marcação voluntária de revisão em flashcards é contabilizada separadamente e não
              altera seu percentual de acertos em questões objetivas.
            </p>
          </div>
          <span className="text-[12px] font-semibold text-[#526074] tabular-nums">
            Total: {summary.flashcardsStudied}{' '}
            {summary.flashcardsStudied === 1 ? 'cartão' : 'cartões'}
          </span>
        </div>

        {analytics.flashcardSessions.length === 0 ? (
          <div className="rounded-[10px] bg-[#F6F5FA] border border-dashed border-[#D6DDE6] p-5 text-center text-[13px] text-[#526074]">
            Nenhuma sessão de flashcards registrada para os filtros selecionados.
          </div>
        ) : (
          <div className="space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="rounded-[10px] bg-[#F6F5FA] px-4 py-3">
                <p className="text-[12px] text-[#526074] font-semibold">Cartões revisados</p>
                <p className="text-[18px] font-extrabold text-[#344052] tabular-nums mt-0.5">
                  {summary.flashcardsStudied}
                </p>
              </div>
              <div className="rounded-[10px] bg-[#F6F5FA] px-4 py-3">
                <p className="text-[12px] text-[#526074] font-semibold">Marcados como "Compreendi"</p>
                <p className="text-[18px] font-extrabold text-[#3B599A] tabular-nums mt-0.5">
                  {summary.flashcardsKnown}
                </p>
              </div>
              <div className="rounded-[10px] bg-[#F6F5FA] px-4 py-3">
                <p className="text-[12px] text-[#526074] font-semibold">Marcados para "Rever depois"</p>
                <p className="text-[18px] font-extrabold text-[#526074] tabular-nums mt-0.5">
                  {summary.flashcardsReview}
                </p>
              </div>
            </div>

            <div className="divide-y divide-[#D6DDE6]/60 border-t border-[#D6DDE6]/60">
              {analytics.flashcardSessions.map((fc) => (
                <div
                  key={fc.sessionId}
                  className="py-2.5 flex flex-wrap items-center justify-between gap-2 text-[13px]"
                >
                  <div className="min-w-0">
                    <span className="font-bold text-[#344052]">{fc.subjectCode}</span>
                    <span className="text-[#526074]"> · {fc.topicTitle}</span>
                    {fc.isDemo && (
                      <span className="ml-2 text-[11px] font-semibold text-[#526074] bg-[#F6F5FA] border border-[#D6DDE6] rounded-[6px] px-1.5 py-0.5">
                        Demo
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-4 text-[12.5px] text-[#526074] tabular-nums">
                    <span>{fc.dateLabel}</span>
                    <span className="font-semibold text-[#344052]">
                      {fc.cardsReviewed} {fc.cardsReviewed === 1 ? 'cartão' : 'cartões'}
                    </span>
                    <span>
                      ({fc.known} compreendidos · {fc.review} rever)
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </section>

      {/* Nota transparente sobre dados demonstrativos e estrutura de persistência */}
      <footer className="rounded-[10px] bg-[#F6F5FA] border border-[#D6DDE6]/70 px-4 py-3 flex items-start gap-2.5 text-[12px] text-[#526074]">
        <Info className="w-4 h-4 text-[#3B599A] shrink-0 mt-0.5" />
        <p>
          {summary.hasDemoData
            ? 'Parte dos registros exibidos corresponde a dados demonstrativos fictícios para ilustrar a análise. '
            : ''}
          Todos os percentuais são calculados exclusivamente sobre questões efetivamente respondidas,
          sem estimativas artificiais de horas de estudo.
        </p>
      </footer>
    </div>
  );
}

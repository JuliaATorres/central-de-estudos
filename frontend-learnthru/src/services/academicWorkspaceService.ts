import {
  QuestionAttemptRecord,
  StudySessionLog,
  Subject,
  SubjectTopic,
  TopicMaterialKind,
  TopicSource,
  TopicStudyMaterial,
} from '../types/study';

/**
 * Contratos preparados para integração com o backend existente:
 * - FastAPI (orquestração REST)
 * - Neon PostgreSQL (persistência relacional de coleções, notebooks, fontes, materiais, sessões e tentativas)
 * - Google Drive (armazenamento dos PDFs originais)
 * - NotebookLM (coleção por disciplina, notebook por tópico e geração sob demanda)
 */
export interface BackendIntegrationEndpoints {
  apiBaseUrl: string;
  disciplinesPath: string;
  topicsPath: string;
  driveSourcesPath: string;
  notebookGeneratePath: string;
  studySessionsPath: string;
  questionAttemptsPath: string;
  performanceHistoryPath: string;
}

export const ACADEMIC_BACKEND_CONFIG: BackendIntegrationEndpoints = {
  apiBaseUrl: import.meta.env.VITE_ACADEMIC_API_URL ?? '/api',
  disciplinesPath: '/disciplines',
  topicsPath: '/topics',
  driveSourcesPath: '/sources/drive-upload',
  notebookGeneratePath: '/notebooklm/generate',
  studySessionsPath: '/study-sessions',
  questionAttemptsPath: '/performance/question-attempts',
  performanceHistoryPath: '/performance/history',
};

/**
 * Esquemas relacionais preparados para persistência futura no Neon PostgreSQL.
 */
export interface NeonStudySessionRow {
  id: string;
  student_email?: string;
  subject_id: string;
  topic_id: string | null;
  modality: string;
  quiz_title: string | null;
  studied_date: string;
  started_at: string | null;
  completed_at: string | null;
  recorded_minutes: number;
  total_questions: number | null;
  correct_answers: number | null;
  wrong_answers: number | null;
  first_attempt_questions: number | null;
  first_attempt_correct: number | null;
  repeated_questions: number | null;
  repeated_correct: number | null;
  cards_reviewed: number | null;
  self_assessed_known: number | null;
  self_assessed_review: number | null;
}

export interface NeonQuestionAttemptRow {
  id: string;
  session_id: string;
  question_id: string;
  subject_id: string;
  topic_id: string | null;
  material_id: string | null;
  answered_date: string;
  answered_at: string;
  is_correct: boolean;
  is_first_attempt: boolean;
  attempt_number: number;
}

export interface NeonPerformanceHistoryPayload {
  sessions: NeonStudySessionRow[];
  questionAttempts: NeonQuestionAttemptRow[];
  targetDatabase: 'neon_postgresql';
  preparedAtISO: string;
}

export interface GenerateMaterialRequest {
  subject: Subject;
  topic: SubjectTopic;
  kind: TopicMaterialKind;
  selectedSources: TopicSource[];
  focusNote?: string;
}

export interface AcademicWorkspaceAdapter {
  readonly mode: 'local_demo' | 'remote_fastapi';
  uploadPdfSource(topicId: string, file: File): Promise<TopicSource>;
  generateMaterialOnDemand(req: GenerateMaterialRequest): Promise<TopicStudyMaterial>;
  saveStudySession(session: StudySessionLog): Promise<StudySessionLog>;
  saveQuestionAttempts(attempts: QuestionAttemptRecord[]): Promise<QuestionAttemptRecord[]>;
  mapSessionToNeonRow(session: StudySessionLog, studentEmail?: string): NeonStudySessionRow;
  mapAttemptToNeonRow(attempt: QuestionAttemptRecord): NeonQuestionAttemptRow;
  buildNeonPerformancePayload(
    sessions: StudySessionLog[],
    attempts: QuestionAttemptRecord[],
    studentEmail?: string
  ): NeonPerformanceHistoryPayload;
}

function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return 'PDF local';
  if (bytes < 1024 * 1024) {
    return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function stripPdfExtension(fileName: string): string {
  return fileName.replace(/\.pdf$/i, '').trim() || 'Documento PDF';
}

/**
 * Adaptador demonstrativo local que preserva os contratos do backend.
 * O envio de PDF apenas registra a fonte original, sem iniciar geração automática de materiais.
 */
class LocalDemonstrativeWorkspaceAdapter implements AcademicWorkspaceAdapter {
  readonly mode = 'local_demo' as const;

  async uploadPdfSource(topicId: string, file: File): Promise<TopicSource> {
    const cleanTitle = stripPdfExtension(file.name);
    const localObjectUrl =
      typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function'
        ? URL.createObjectURL(file)
        : undefined;

    return {
      id: `src-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      topicId,
      title: cleanTitle,
      fileName: file.name,
      mimeType: 'application/pdf',
      sizeLabel: formatFileSize(file.size),
      uploadedAt: '2026-12-17',
      previewText:
        `Arquivo PDF "${file.name}" adicionado às fontes originais deste tópico. ` +
        'Disponível para consulta e para uso quando você decidir gerar materiais.',
      driveFileId: `drive-pendente-${Date.now()}`,
      localObjectUrl,
      isDemo: false,
    };
  }

  async generateMaterialOnDemand(req: GenerateMaterialRequest): Promise<TopicStudyMaterial> {
    const sourceIds = req.selectedSources.map((s) => s.id);
    const sourceTitles = req.selectedSources.map((s) => s.title);
    const sourcesSummary = sourceTitles.join(', ');
    const focusSuffix = req.focusNote?.trim() ? ` (${req.focusNote.trim()})` : '';

    if (req.kind === 'Resumo') {
      return {
        id: `tmat-${Date.now()}`,
        topicId: req.topic.id,
        kind: 'Resumo',
        title: `Resumo demonstrativo: ${req.topic.title}${focusSuffix}`,
        createdAt: '2026-12-17',
        sourceIds,
        sourceTitles,
        focusNote: req.focusNote?.trim() || undefined,
        summaryBody:
          `# ${req.topic.title}\n\n` +
          `Resumo demonstrativo fictício produzido a partir das fontes selecionadas (**${sourcesSummary}**) na disciplina **${req.subject.name}**.\n\n` +
          `## Pontos principais\n\n` +
          `- Base documental utilizada: ${sourcesSummary}\n` +
          `- Conceitos centrais de ${req.topic.title} organizados para leitura direta\n` +
          (req.focusNote?.trim()
            ? `- Direcionamento escolhido: ${req.focusNote.trim()}\n`
            : `- Correlação entre mecanismos básicos e interpretação clínica\n`),
        summaryPoints: [
          `Base documental utilizada: ${sourcesSummary}`,
          `Conceitos essenciais de ${req.topic.title} organizados para leitura direta`,
          req.focusNote?.trim()
            ? `Direcionamento escolhido por você: ${req.focusNote.trim()}`
            : 'Correlação entre fisiopatologia, achados clínicos e conduta acadêmica',
        ],
        notebookArtifactId: `nb-art-${Date.now()}`,
        isDemo: true,
      };
    }

    if (req.kind === 'Questões') {
      return {
        id: `tmat-${Date.now()}`,
        topicId: req.topic.id,
        kind: 'Questões',
        title: `Questões demonstrativas: ${req.topic.title}${focusSuffix}`,
        createdAt: '2026-12-17',
        sourceIds,
        sourceTitles,
        focusNote: req.focusNote?.trim() || undefined,
        questions: [
          {
            id: `q-${Date.now()}-1`,
            prompt: `(Demonstrativo fictício · ${sourcesSummary}) Em relação a "${req.topic.title}" na disciplina ${req.subject.name}, qual aspecto descreve corretamente a integração principal abordada nas fontes selecionadas?`,
            options: [
              'Correlação direta entre estrutura anatômica, mecanismo fisiológico e apresentação clínica descrita no material-base.',
              'Ausência de relação entre os achados laboratoriais e o quadro evolutivo apresentado nas fontes.',
              'Substituição integral da avaliação clínica por critérios exclusivamente estatísticos.',
            ],
            correctIndex: 0,
            explanation: `Baseado exclusivamente nas fontes escolhidas (${sourcesSummary}).`,
          },
          {
            id: `q-${Date.now()}-2`,
            prompt: `(Demonstrativo fictício) Considerando os documentos selecionados para "${req.topic.title}", qual conduta de estudo favorece melhor interpretação de casos clínicos?`,
            options: [
              'Memorizar termos isolados sem relacioná-los ao contexto funcional.',
              'Relacionar os pontos-chave das fontes originais com hipóteses diferenciais.',
              'Ignorar os critérios diagnósticos primários descritos no documento.',
            ],
            correctIndex: 1,
            explanation: 'A associação entre fundamentos teóricos e hipóteses clínicas sintetiza o conteúdo das fontes.',
          },
        ],
        notebookArtifactId: `nb-art-${Date.now()}`,
        isDemo: true,
      };
    }

    return {
      id: `tmat-${Date.now()}`,
      topicId: req.topic.id,
      kind: 'Flashcards',
      title: `Flashcards demonstrativos: ${req.topic.title}${focusSuffix}`,
      createdAt: '2026-12-17',
      sourceIds,
      sourceTitles,
      focusNote: req.focusNote?.trim() || undefined,
      flashcards: [
        {
          id: `fc-${Date.now()}-1`,
          front: `${req.topic.title} — Conceito central (${sourceTitles[0] ?? 'Fonte'})`,
          back: `Conteúdo demonstrativo fictício baseado em ${sourcesSummary}: descreve o mecanismo principal e os marcadores-chave destacados no material selecionado.`,
        },
        {
          id: `fc-${Date.now()}-2`,
          front: `Aplicação clínica em ${req.subject.name}`,
          back: req.focusNote?.trim()
            ? `Foco selecionado (${req.focusNote.trim()}): integração dos achados descritos nas fontes escolhidas.`
            : `Integração dos principais achados e sinais descritos nas fontes (${sourcesSummary}).`,
        },
      ],
      notebookArtifactId: `nb-art-${Date.now()}`,
      isDemo: true,
    };
  }

  async saveStudySession(session: StudySessionLog): Promise<StudySessionLog> {
    // Ponto de extensão para envio de sessão real ao endpoint FastAPI / Neon
    return session;
  }

  async saveQuestionAttempts(attempts: QuestionAttemptRecord[]): Promise<QuestionAttemptRecord[]> {
    // Ponto de extensão para envio de respostas individuais ao endpoint FastAPI / Neon
    return attempts;
  }

  mapSessionToNeonRow(session: StudySessionLog, studentEmail?: string): NeonStudySessionRow {
    return {
      id: session.id,
      student_email: studentEmail,
      subject_id: session.subjectId,
      topic_id: session.topicId ?? null,
      modality: session.modality ?? 'Livre',
      quiz_title: session.quizTitle ?? null,
      studied_date: session.dateISO,
      started_at: session.startedAtISO ?? null,
      completed_at: session.completedAtISO ?? null,
      recorded_minutes: session.minutes,
      total_questions: session.totalQuestions ?? null,
      correct_answers: session.correctAnswers ?? null,
      wrong_answers: session.wrongAnswers ?? null,
      first_attempt_questions: session.firstAttemptQuestions ?? null,
      first_attempt_correct: session.firstAttemptCorrect ?? null,
      repeated_questions: session.repeatedQuestions ?? null,
      repeated_correct: session.repeatedCorrect ?? null,
      cards_reviewed: session.cardsReviewed ?? null,
      self_assessed_known: session.selfAssessedKnown ?? null,
      self_assessed_review: session.selfAssessedReview ?? null,
    };
  }

  mapAttemptToNeonRow(attempt: QuestionAttemptRecord): NeonQuestionAttemptRow {
    return {
      id: attempt.id,
      session_id: attempt.sessionId,
      question_id: attempt.questionId,
      subject_id: attempt.subjectId,
      topic_id: attempt.topicId ?? null,
      material_id: attempt.materialId ?? null,
      answered_date: attempt.dateISO,
      answered_at: attempt.answeredAtISO,
      is_correct: attempt.isCorrect,
      is_first_attempt: attempt.isFirstAttempt,
      attempt_number: attempt.attemptNumber,
    };
  }

  buildNeonPerformancePayload(
    sessions: StudySessionLog[],
    attempts: QuestionAttemptRecord[],
    studentEmail?: string
  ): NeonPerformanceHistoryPayload {
    const realSessions = sessions.filter((s) => !s.isDemo);
    const realAttempts = attempts.filter((a) => !a.isDemo);
    return {
      sessions: realSessions.map((s) => this.mapSessionToNeonRow(s, studentEmail)),
      questionAttempts: realAttempts.map((a) => this.mapAttemptToNeonRow(a)),
      targetDatabase: 'neon_postgresql',
      preparedAtISO: new Date().toISOString(),
    };
  }
}

export const academicWorkspaceService: AcademicWorkspaceAdapter =
  new LocalDemonstrativeWorkspaceAdapter();

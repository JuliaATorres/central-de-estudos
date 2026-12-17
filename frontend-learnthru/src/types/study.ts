export type NavRoute =
  | 'dashboard'
  | 'subjects'
  | 'study'
  | 'agenda'
  | 'library'
  | 'performance'
  | 'settings';

export type CardVariant = 'strong' | 'medium' | 'soft';

export type TaskStatus = 'done' | 'pending';

export type MaterialType =
  | 'PDF'
  | 'Resumo'
  | 'Questões'
  | 'Flashcards'
  | 'Vídeo'
  | 'Lista'
  | 'Mapa Mental';

export type TopicMaterialKind = 'Resumo' | 'Questões' | 'Flashcards';

export type AppointmentCategory =
  | 'Prova'
  | 'Aula'
  | 'Trabalho'
  | 'Sessão de estudo'
  | 'Compromisso pessoal';

export interface AppointmentReminderConfig {
  id: string;
  minutesBefore: number;
  method: 'notification' | 'email';
}

export type StudyTextSize = 'sm' | 'md' | 'lg';

export type DefaultAgendaViewMode = 'month' | 'week' | 'list';

export type IntegrationConnectionState =
  | 'connected'
  | 'disconnected'
  | 'unavailable'
  | 'awaiting_config';

export interface StudyPreferences {
  language: 'pt-BR';
  timezone: string;
  notificationsEnabled: boolean;
  upcomingExamsAlerts: boolean;
  defaultReminderMinutes: number;
  studyTextSize: StudyTextSize;
  defaultAgendaView: DefaultAgendaViewMode;
}

export interface StudentProfile {
  name: string;
  role: string;
  course: string;
  semester: string;
  institution?: string;
  email: string;
  avatar: string;
  studyPeriod: 'Manhã' | 'Tarde' | 'Noite';
  notificationsEnabled: boolean;
}

export interface TopicSource {
  id: string;
  topicId: string;
  title: string;
  fileName: string;
  mimeType: 'application/pdf';
  sizeLabel: string;
  pageCount?: number;
  uploadedAt: string;
  previewText: string;
  favorite?: boolean;
  completed?: boolean;
  /** Referência preparada para armazenamento no Google Drive / FastAPI */
  driveFileId?: string;
  /** Blob URL ou Data URL local quando enviado na sessão */
  localObjectUrl?: string;
  isDemo?: boolean;
}

export interface TopicQuestionItem {
  id: string;
  prompt: string;
  options: string[];
  correctIndex: number;
  explanation: string;
}

export interface TopicFlashcardItem {
  id: string;
  front: string;
  back: string;
}

export interface TopicStudyMaterial {
  id: string;
  topicId: string;
  kind: TopicMaterialKind;
  title: string;
  createdAt: string;
  sourceIds: string[];
  sourceTitles: string[];
  focusNote?: string;
  summaryBody?: string;
  summaryPoints?: string[];
  questions?: TopicQuestionItem[];
  flashcards?: TopicFlashcardItem[];
  favorite?: boolean;
  completed?: boolean;
  /** Identificador preparado para artefato gerado via NotebookLM */
  notebookArtifactId?: string;
  isDemo?: boolean;
}

export interface SubjectTopic {
  id: string;
  title: string;
  completed: boolean;
  notes: string;
  archived?: boolean;
  /** Corresponde a um notebook no NotebookLM */
  notebookId?: string;
  sources?: TopicSource[];
  generatedMaterials?: TopicStudyMaterial[];
}

export interface Subject {
  id: string;
  code: string;
  name: string;
  unit: string;
  subtitle: string;
  variant: CardVariant;
  studiedHours: number;
  archived?: boolean;
  /** Corresponde a uma coleção no NotebookLM */
  notebookCollectionId?: string;
  topics: SubjectTopic[];
}

export interface StudyMaterial {
  id: string;
  subjectId: string;
  topicId?: string;
  title: string;
  type: MaterialType;
  durationOrSize: string;
  updatedAt: string;
  favorite: boolean;
  completed: boolean;
  description: string;
  contentSnippet: string;
  externalUrl?: string;
  isDemo?: boolean;
}

export type EventSource = 'local' | 'google_calendar';

export interface StudyTask {
  id: string;
  subjectId: string;
  subjectCode: string;
  title: string;
  description?: string;
  dateISO: string;
  endDateISO?: string;
  time: string;
  endTime?: string;
  allDay?: boolean;
  durationMinutes: number;
  materialLabel: string;
  status: TaskStatus;
  category?: AppointmentCategory;
  type: 'Aula' | 'Leitura' | 'Questões' | 'Prática';
  reminders?: AppointmentReminderConfig[];
  timezone?: string;
  source?: EventSource;
  externalEventId?: string;
}

export interface Reminder {
  id: string;
  title: string;
  dateISO: string;
  time: string;
  subjectId: string;
  category: 'Prova' | 'Entrega' | 'Estudo' | 'Aula';
  completed: boolean;
  source?: EventSource;
  externalEventId?: string;
}

export type StudyModality = 'Resumo' | 'Questões' | 'Flashcards' | 'Livre';

export interface QuestionAttemptRecord {
  id: string;
  sessionId: string;
  questionId: string;
  subjectId: string;
  topicId?: string;
  materialId?: string;
  dateISO: string;
  answeredAtISO: string;
  isCorrect: boolean;
  isFirstAttempt: boolean;
  attemptNumber: number;
  isDemo?: boolean;
}

export interface StudySessionLog {
  id: string;
  subjectId: string;
  topicId?: string;
  materialIds?: string[];
  quizTitle?: string;
  modality?: StudyModality;
  dateISO: string;
  startedAtISO?: string;
  completedAtISO?: string;
  minutes: number;
  totalQuestions?: number;
  correctAnswers?: number;
  wrongAnswers?: number;
  firstAttemptQuestions?: number;
  firstAttemptCorrect?: number;
  repeatedQuestions?: number;
  repeatedCorrect?: number;
  accuracy?: number;
  cardsReviewed?: number;
  selfAssessedKnown?: number;
  selfAssessedReview?: number;
  isDemo?: boolean;
}

export interface StudyAppState {
  materialMarks?: Record<string,{completed:boolean;favorite:boolean}>;
  profile: StudentProfile;
  preferences: StudyPreferences;
  subjects: Subject[];
  materials: StudyMaterial[];
  tasks: StudyTask[];
  reminders: Reminder[];
  sessions: StudySessionLog[];
  questionAttempts: QuestionAttemptRecord[];
  isDemoData?: boolean;
}

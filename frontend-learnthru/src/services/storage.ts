import { DEFAULT_PREFERENCES, INITIAL_STUDY_STATE } from '../data/initialData';
import {
  AppointmentCategory,
  Reminder,
  StudyAppState,
  StudyMaterial,
  StudyTask,
  Subject,
} from '../types/study';
import { SAO_PAULO_TIMEZONE } from '../utils/date';

const STORAGE_KEY = 'learnthru.study.state.v2';

function hydrateSubjects(subjects: Subject[]): Subject[] {
  const demoSubjectsMap = new Map(INITIAL_STUDY_STATE.subjects.map((s) => [s.id, s]));

  return subjects.map((sub) => {
    const demoSub = demoSubjectsMap.get(sub.id);
    const demoTopicsMap = new Map((demoSub?.topics ?? []).map((t) => [t.id, t]));

    return {
      ...sub,
      archived: sub.archived ?? false,
      notebookCollectionId: sub.notebookCollectionId ?? demoSub?.notebookCollectionId,
      topics: (sub.topics ?? []).map((topic) => {
        const demoTopic = demoTopicsMap.get(topic.id);
        const rawMaterials = topic.generatedMaterials ?? demoTopic?.generatedMaterials ?? [];
        const hydratedMaterials = rawMaterials.map((mat) => {
          const demoMat = demoTopic?.generatedMaterials?.find((d) => d.id === mat.id);
          if (
            demoMat &&
            mat.isDemo &&
            mat.kind === 'Resumo' &&
            demoMat.summaryBody?.startsWith('#') &&
            !mat.summaryBody?.startsWith('#')
          ) {
            return { ...mat, summaryBody: demoMat.summaryBody };
          }
          return mat;
        });

        return {
          ...topic,
          archived: topic.archived ?? false,
          notebookId: topic.notebookId ?? demoTopic?.notebookId,
          sources: topic.sources ?? demoTopic?.sources ?? [],
          generatedMaterials: hydratedMaterials,
        };
      }),
    };
  });
}

function mapLegacyReminderCategory(cat: Reminder['category']): AppointmentCategory {
  switch (cat) {
    case 'Prova':
      return 'Prova';
    case 'Entrega':
      return 'Trabalho';
    case 'Aula':
      return 'Aula';
    case 'Estudo':
    default:
      return 'Sessão de estudo';
  }
}

function mapTaskTypeToCategory(type: StudyTask['type']): AppointmentCategory {
  switch (type) {
    case 'Aula':
      return 'Aula';
    case 'Questões':
      return 'Sessão de estudo';
    case 'Prática':
      return 'Aula';
    case 'Leitura':
    default:
      return 'Sessão de estudo';
  }
}

function hydrateTasksAndReminders(
  tasks: StudyTask[],
  reminders: Reminder[],
  subjects: Subject[]
): StudyTask[] {
  const subjectMap = new Map(subjects.map((s) => [s.id, s]));

  const normalizedTasks: StudyTask[] = tasks.map((t) => ({
    ...t,
    endDateISO: t.endDateISO ?? t.dateISO,
    endTime: t.endTime ?? t.time,
    allDay: t.allDay ?? false,
    category: t.category ?? mapTaskTypeToCategory(t.type),
    timezone: t.timezone ?? SAO_PAULO_TIMEZONE,
    reminders:
      t.reminders ?? [{ id: `rem-${t.id}`, minutesBefore: 15, method: 'notification' }],
  }));

  // Migra eventuais lembretes legados avulsos para a fonte única de compromissos
  const existingIds = new Set(normalizedTasks.map((t) => t.id));
  const legacyDemoIds = new Set(['rem-1', 'rem-2', 'rem-3', 'rem-4']);

  for (const rem of reminders) {
    if (legacyDemoIds.has(rem.id)) continue;
    if (existingIds.has(rem.id) || existingIds.has(`migrated-${rem.id}`)) continue;
    const sub = subjectMap.get(rem.subjectId);
    normalizedTasks.push({
      id: `migrated-${rem.id}`,
      subjectId: rem.subjectId || '',
      subjectCode: sub?.code ?? 'Geral',
      title: rem.title,
      dateISO: rem.dateISO,
      endDateISO: rem.dateISO,
      time: rem.time || '09:00',
      endTime: rem.time || '10:00',
      allDay: false,
      durationMinutes: 60,
      materialLabel: 'Agenda',
      status: rem.completed ? 'done' : 'pending',
      category: mapLegacyReminderCategory(rem.category),
      type: rem.category === 'Aula' ? 'Aula' : 'Leitura',
      timezone: SAO_PAULO_TIMEZONE,
      reminders: [{ id: `rem-cfg-${rem.id}`, minutesBefore: 15, method: 'notification' }],
      source: rem.source,
      externalEventId: rem.externalEventId,
    });
  }

  return normalizedTasks;
}

function hydrateOptionalMaterials(materials: StudyMaterial[]): StudyMaterial[] {
  const duplicateDemoIds = new Set(['mat-1', 'mat-3', 'mat-6']);
  return materials.filter((m) => !duplicateDemoIds.has(m.id));
}

export interface StudyRepository {
  load(): StudyAppState;
  save(state: StudyAppState): void;
  reset(): StudyAppState;
}

class LocalStudyRepository implements StudyRepository {
  load(): StudyAppState {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (!raw) {
        this.save(INITIAL_STUDY_STATE);
        return INITIAL_STUDY_STATE;
      }
      const parsed = JSON.parse(raw) as Partial<StudyAppState>;
      const subjects = Array.isArray(parsed.subjects)
        ? hydrateSubjects(parsed.subjects)
        : INITIAL_STUDY_STATE.subjects;
      const tasks = Array.isArray(parsed.tasks)
        ? hydrateTasksAndReminders(
            parsed.tasks,
            Array.isArray(parsed.reminders) ? parsed.reminders : [],
            subjects
          )
        : INITIAL_STUDY_STATE.tasks;
      const materials = Array.isArray(parsed.materials)
        ? hydrateOptionalMaterials(parsed.materials)
        : INITIAL_STUDY_STATE.materials;

      const legacyDemoSessionIds = new Set([
        'ses-1',
        'ses-2',
        'ses-3',
        'ses-4',
        'ses-5',
        'ses-6',
        'ses-7',
      ]);
      const rawSessions = Array.isArray(parsed.sessions) ? parsed.sessions : null;
      const hasLegacyOnly =
        rawSessions !== null &&
        rawSessions.length > 0 &&
        rawSessions.every((s) => legacyDemoSessionIds.has(s.id));

      const sessions =
        rawSessions === null || hasLegacyOnly
          ? INITIAL_STUDY_STATE.sessions
          : rawSessions;

      const questionAttempts = Array.isArray(parsed.questionAttempts)
        ? parsed.questionAttempts
        : INITIAL_STUDY_STATE.questionAttempts;

      const rawProfile = parsed.profile ?? INITIAL_STUDY_STATE.profile;
      const sanitizedEmail =
        rawProfile.email === 'julia@medicina.edu.br' ? '' : (rawProfile.email ?? '');
      const sanitizedSemester =
        !parsed.preferences && rawProfile.semester === '4º Período'
          ? ''
          : (rawProfile.semester ?? '');
      const preferences = {
        ...DEFAULT_PREFERENCES,
        ...(parsed.preferences ?? {}),
        notificationsEnabled:
          parsed.preferences?.notificationsEnabled ??
          rawProfile.notificationsEnabled ??
          DEFAULT_PREFERENCES.notificationsEnabled,
      };

      return {
        profile: {
          ...INITIAL_STUDY_STATE.profile,
          ...rawProfile,
          email: sanitizedEmail,
          semester: sanitizedSemester,
          institution: rawProfile.institution ?? '',
          notificationsEnabled: preferences.notificationsEnabled,
        },
        preferences,
        subjects,
        materials,
        tasks,
        reminders: [],
        sessions,
        questionAttempts,
        isDemoData: parsed.isDemoData ?? INITIAL_STUDY_STATE.isDemoData,
      };
    } catch {
      return INITIAL_STUDY_STATE;
    }
  }

  save(state: StudyAppState): void {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Ignora falhas de cota em modo privado
    }
  }

  reset(): StudyAppState {
    this.save(INITIAL_STUDY_STATE);
    return INITIAL_STUDY_STATE;
  }
}

export const studyRepository: StudyRepository = new LocalStudyRepository();

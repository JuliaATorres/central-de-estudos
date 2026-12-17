/** Study mode utilities - Quiz and Flashcards */

export interface QuizAnswerOption {
  text: string;
  isCorrect: boolean;
  rationale?: string;
}

export interface QuizQuestion {
  question: string;
  answerOptions: QuizAnswerOption[];
}

export interface Flashcard {
  front: string;
  back: string;
}

function mapQuizQuestion(q: unknown): QuizQuestion | null {
  const v = q as { question?: unknown; answerOptions?: unknown };
  if (typeof v?.question !== 'string') return null;
  if (!Array.isArray(v?.answerOptions)) return null;
  
  const options: QuizAnswerOption[] = [];
  for (const o of v.answerOptions) {
    const ov = o as { text?: unknown; isCorrect?: unknown; rationale?: unknown };
    if (typeof ov?.text !== 'string') continue;
    options.push({
      text: ov.text,
      isCorrect: ov?.isCorrect === true,
      rationale: typeof ov?.rationale === 'string' ? ov.rationale : undefined,
    });
  }
  
  if (options.length === 0) return null;
  
  return { question: v.question, answerOptions: options };
}

export function parseQuiz(data: unknown): QuizQuestion[] | null {
  if (!data || typeof data !== 'object') return null;
  const obj = data as { questions?: unknown };
  if (!Array.isArray(obj.questions)) return null;
  
  const result: QuizQuestion[] = [];
  for (const q of obj.questions) {
    const mapped = mapQuizQuestion(q);
    if (mapped) result.push(mapped);
  }
  return result.length > 0 ? result : null;
}

export function parseCards(data: unknown): Flashcard[] | null {
  if (!data || typeof data !== 'object') return null;
  const obj = data as { cards?: unknown };
  if (!Array.isArray(obj.cards)) return null;
  
  const readContent = (s: unknown): string => {
    if (typeof s === 'string') return s;
    if (s && typeof s === 'object' && 'flashcardContentBlock' in s && Array.isArray((s as any).flashcardContentBlock)) {
      return (s as any).flashcardContentBlock
        .map((b: any) => typeof b?.content === 'string' ? b.content : '')
        .filter(Boolean)
        .join(' ');
    }
    return JSON.stringify(s, null, 2);
  };
  
  const result: Flashcard[] = [];
  for (const c of obj.cards) {
    const v = c as { front?: unknown; back?: unknown };
    const front = readContent(v?.front);
    const back = readContent(v?.back);
    if (front && back) {
      result.push({ front, back });
    }
  }
  return result.length > 0 ? result : null;
}

export function makeAttempt(questions: QuizQuestion[]): QuizQuestion[] {
  return questions.map(q => ({
    ...q,
    answerOptions: [...q.answerOptions].sort(() => Math.random() - 0.5),
  }));
}

export function scoreAttempt(questions: QuizQuestion[], answers: (number | null)[]): {
  correct: number;
  incorrect: number;
  total: number;
  percentage: number;
} {
  let correct = 0;
  let incorrect = 0;
  
  questions.forEach((q, i) => {
    const answer = answers[i];
    if (answer === null) return;
    if (q.answerOptions[answer]?.isCorrect) {
      correct++;
    } else {
      incorrect++;
    }
  });
  
  const total = correct + incorrect;
  return {
    correct,
    incorrect,
    total,
    percentage: total > 0 ? Math.round((correct / total) * 100) : 0,
  };
}
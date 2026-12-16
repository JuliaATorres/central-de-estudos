export type Option = { text: string; isCorrect: boolean; rationale: string }
export type QuizQuestion = { question: string; answerOptions: Option[] }
export type Flashcard = { front: string; back: string }
type Obj = Record<string, unknown>
const obj = (v: unknown): Obj | null => v !== null && typeof v === 'object' && !Array.isArray(v) ? v as Obj : null
const clean = (v: unknown) => typeof v === 'string' ? v.trim() : ''
// Reject the entire interactive quiz if any answer key is incomplete. Never invent a correct answer.
export function parseQuiz(data: unknown): QuizQuestion[] | null {
  const raw = obj(data)?.questions
  if (!Array.isArray(raw) || !raw.length) return null
  const result: QuizQuestion[] = []
  for (const item of raw) {
    const q = obj(item)
    const question = clean(q?.question)
    if (!question || (q?.type !== undefined && q.type !== 'multiple_choice') || !Array.isArray(q?.answerOptions) || q.answerOptions.length < 2) return null
    const answerOptions: Option[] = []
    for (const item of q.answerOptions) {
      const o = obj(item), text = clean(o?.text)
      if (!text || typeof o?.isCorrect !== 'boolean') return null
      answerOptions.push({text, isCorrect: o.isCorrect, rationale: clean(o.rationale)})
    }
    if (answerOptions.filter(o => o.isCorrect).length !== 1) return null
    if (new Set(answerOptions.map(o => o.text)).size !== answerOptions.length) return null
    result.push({question, answerOptions})
  }
  return result
}
function side(data: unknown): string {
  if (typeof data === 'string') return clean(data)
  const blocks = obj(data)?.flashcardContentBlock
  if (!Array.isArray(blocks) || !blocks.length) return ''
  if (blocks.some(b => !obj(b) || (obj(b)?.type !== undefined && obj(b)?.type !== 'text') || !clean(obj(b)?.content))) return ''
  return blocks.map(b => clean(obj(b)?.content)).join('\n\n')
}
export function parseCards(data: unknown): Flashcard[] | null {
  const raw = obj(data)?.cards
  if (!Array.isArray(raw) || !raw.length) return null
  const result = raw.map(c => ({front:side(obj(c)?.front),back:side(obj(c)?.back)}))
  return result.every(c => c.front && c.back) ? result : null
}
export function shuffle<T>(items: readonly T[], random = Math.random): T[] {
  const result = [...items]
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1))
    ;[result[i], result[j]] = [result[j], result[i]]
  }
  return result
}
export function makeAttempt(questions: readonly QuizQuestion[], random = Math.random): QuizQuestion[] {
  return shuffle(questions,random).map(q => ({...q,answerOptions:shuffle(q.answerOptions,random)}))
}
export function scoreAttempt(questions: readonly QuizQuestion[], answers: readonly (number | null)[]) {
  let correct=0, incorrect=0, unanswered=0
  questions.forEach((q,i)=>{
    const answer=answers[i]
    if (answer===null || answer===undefined || !Number.isInteger(answer) || !q.answerOptions[answer]) unanswered++
    else if (q.answerOptions[answer].isCorrect) correct++
    else incorrect++
  })
  return {correct,incorrect,unanswered,total:questions.length,percentage:questions.length?Math.round(100*correct/questions.length):0}
}

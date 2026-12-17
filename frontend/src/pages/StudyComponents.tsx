import { useState, useMemo } from 'react';
import { CheckCircle2, XCircle, RotateCcw, ArrowRight, ArrowLeft } from 'lucide-react';
import type { QuizQuestion, Flashcard } from '../study';
import { makeAttempt, scoreAttempt, parseQuiz, parseCards } from '../study';

interface QuizStudyProps {
  questions: QuizQuestion[] | null;
}

export function QuizStudy({ questions }: QuizStudyProps) {
  const parsedQuestions = useMemo(() => questions || [], [questions]);
  const [attempt, setAttempt] = useState(() => makeAttempt(parsedQuestions));
  const [answers, setAnswers] = useState<(number | null)[]>(() => attempt.map(() => null));
  const [index, setIndex] = useState(0);
  const [finished, setFinished] = useState(false);
  const [review, setReview] = useState(false);

  const current = attempt[index];
  const answer = answers[index];
  const score = scoreAttempt(attempt, answers);

  const reset = (retryQuestions: QuizQuestion[] = parsedQuestions) => {
    const next = makeAttempt(retryQuestions);
    setAttempt(next);
    setAnswers(next.map(() => null));
    setIndex(0);
    setFinished(false);
    setReview(false);
  };

  if (finished) {
    return (
      <section className="study-panel space-y-4" style={{ color: '#382A34' }}>
        <div className="text-center mb-6">
          <h3 className="text-xl font-bold text-text mb-2">Simulado concluído</h3>
          <div className="study-score inline-flex items-center gap-4 p-4 rounded-xl bg-rosa-suave">
            <span className="text-3xl font-bold text-primary">{score.percentage}%</span>
            <span className="text-gray-600">{score.correct} de {score.total} corretas</span>
          </div>
        </div>

        <div className="flex items-center justify-center gap-6 mb-6">
          <div className="text-center p-3 rounded-xl bg-green-50">
            <div className="text-2xl font-bold text-green-600">{score.correct}</div>
            <div className="text-sm text-green-700">Acertos</div>
          </div>
          <div className="text-center p-3 rounded-xl bg-red-50">
            <div className="text-2xl font-bold text-red-600">{score.incorrect}</div>
            <div className="text-sm text-red-700">Erros</div>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-center gap-3 mb-6">
          <button
            className="btn-secondary"
            onClick={() => setReview(!review)}
          >
            {review ? 'Ocultar revisão' : 'Revisar respostas'}
          </button>
          <button className="btn-primary" onClick={() => reset()}>
            <RotateCcw size={16} /> Refazer simulado
          </button>
          {score.incorrect > 0 && (
            <button className="btn-secondary" onClick={() => 
              reset(attempt.filter((q, i) => !q.answerOptions[answers[i] ?? -1]?.isCorrect))
            }>
              Refazer erros ({score.incorrect})
            </button>
          )}
        </div>

        {review && (
          <div className="question-list space-y-4">
            {attempt.map((q, i) => (
              <article key={i} className="question p-4 rounded-xl bg-surface border border-rosa-suave">
                <h3 className="font-medium text-text mb-3">{i + 1}. {q.question}</h3>
                <div className="space-y-2">
                  {q.answerOptions.map((o, j) => {
                    const isCorrect = o.isCorrect;
                    const isUserAnswer = answers[i] === j;
                    const showCorrect = review && (isCorrect || isUserAnswer);
                    
                    return (
                      <div
                        key={j}
                        className={cn(
                          'p-3 rounded-lg border transition-colors',
                          showCorrect && isCorrect ? 'border-green-300 bg-green-50' : 
                          showCorrect && isUserAnswer && !isCorrect ? 'border-red-300 bg-red-50' :
                          'border-rosa-suave'
                        )}
                      >
                        <div className="flex items-center gap-2">
                          <span className="w-6 h-6 rounded-full border-2 flex items-center justify-center text-sm font-medium"
                            style={{
                              borderColor: showCorrect && isCorrect ? '#22c55e' :
                                         showCorrect && isUserAnswer && !isCorrect ? '#ef4444' :
                                         '#e5e7eb',
                              backgroundColor: showCorrect && isCorrect ? '#dcfce7' :
                                           showCorrect && isUserAnswer && !isCorrect ? '#fef2f2' :
                                           'transparent',
                              color: showCorrect && isCorrect ? '#16a34a' :
                                     showCorrect && isUserAnswer && !isCorrect ? '#dc2626' :
                                     'transparent',
                            }}
                          >
                            {showCorrect && isCorrect && <CheckCircle2 size={14} />}
                            {showCorrect && isUserAnswer && !isCorrect && <XCircle size={14} />}
                          </span>
                          <span className="flex-1">{o.text}</span>
                          {showCorrect && isCorrect && (
                            <span className="text-xs font-medium text-green-600">Correta</span>
                          )}
                          {showCorrect && isUserAnswer && !isCorrect && (
                            <span className="text-xs font-medium text-red-600">Sua resposta</span>
                          )}
                        </div>
                        {o.rationale && showCorrect && (
                          <p className="mt-2 text-sm text-gray-600 pl-8">{o.rationale}</p>
                        )}
                      </div>
                    );
                  })}
                </div>
              </article>
            ))}
          </div>
        )}

        <p className="text-center text-sm text-gray-500 mt-6">Resultado desta sessão. O histórico ainda não é salvo entre dispositivos.</p>
      </section>
    );
  }

  const choose = (i: number) => {
    if (answer !== null) return;
    setAnswers(a => a.map((v, j) => j === index ? i : v));
  };

  return (
    <section className="study-panel space-y-4" style={{ color: '#382A34' }}>
      <div className="flex items-center justify-between">
        <strong>Questão {index + 1} de {attempt.length}</strong>
        <span className="text-sm text-gray-500">{score.correct + score.incorrect} respondidas</span>
      </div>
      <progress 
        className="w-full h-2 rounded-full bg-rosa-suave" 
        value={score.correct + score.incorrect} 
        max={attempt.length} 
        aria-label="Questões respondidas"
      >
        <div className="h-full rounded-full bg-primary" style={{ width: `${((score.correct + score.incorrect) / attempt.length) * 100}%` }} />
      </progress>

      <h3 className="text-lg font-medium text-text">{current.question}</h3>

      <div className="space-y-2" role="group" aria-label="Alternativas">
        {current.answerOptions.map((o, i) => {
          const marked = answer === i;
          const correct = answer !== null && o.isCorrect;
          const wrong = marked && !o.isCorrect;

          return (
            <button
              key={i}
              type="button"
              className={cn(
                'w-full p-4 rounded-xl border-2 text-left transition-all',
                'hover:border-primary/50 focus:outline-none focus:ring-2 focus:ring-primary/20',
                correct ? 'border-green-400 bg-green-50' :
                wrong ? 'border-red-400 bg-red-50' :
                'border-rosa-suave hover:bg-rosa-suave/50'
              )}
              disabled={answer !== null}
              onClick={() => choose(i)}
            >
              <div className="flex items-center gap-3">
                <span className={cn(
                  'w-8 h-8 rounded-full border-2 flex items-center justify-center text-sm font-medium flex-shrink-0',
                  correct ? 'border-green-400 bg-green-50 text-green-600' :
                  wrong ? 'border-red-400 bg-red-50 text-red-600' :
                  'border-gray-300 text-gray-500'
                )}>
                  {String.fromCharCode(65 + i)}
                </span>
                <span className="flex-1">{o.text}</span>
                {correct && <CheckCircle2 size={20} className="text-green-500" />}
                {wrong && <XCircle size={20} className="text-red-500" />}
              </div>
            </button>
          );
        })}
      </div>

      {answer !== null && (
        <div className={cn(
          'p-4 rounded-xl',
          current.answerOptions[answer].isCorrect ? 'bg-green-50 border border-green-200' : 'bg-red-50 border border-red-200'
        )} role="status">
          <div className="flex items-start gap-3">
            {current.answerOptions[answer].isCorrect ? (
              <CheckCircle2 size={24} className="text-green-500 flex-shrink-0" />
            ) : (
              <XCircle size={24} className="text-red-500 flex-shrink-0" />
            )}
            <div>
              <strong>{current.answerOptions[answer].isCorrect ? 'Resposta correta!' : 'Resposta incorreta.'}</strong>
              {current.answerOptions[answer].rationale && (
                <p className="mt-2 text-sm">{current.answerOptions[answer].rationale}</p>
              )}
              {!current.answerOptions[answer].isCorrect && current.answerOptions.find(o => o.isCorrect)?.rationale && (
                <p className="mt-2 text-sm">
                  <strong>Explicação da correta: </strong>
                  {current.answerOptions.find(o => o.isCorrect)?.rationale}
                </p>
              )}
            </div>
          </div>
        </div>
      )}

      <div className="flex items-center justify-between pt-4 border-t border-rosa-suave">
        <button
          className="btn-secondary"
          disabled={index === 0}
          onClick={() => setIndex(i => i - 1)}
        >
          <ArrowLeft size={16} /> Anterior
        </button>
        <button
          className="btn-primary"
          disabled={answer === null}
          onClick={() => index === attempt.length - 1 ? setFinished(true) : setIndex(i => i + 1)}
        >
          {index === attempt.length - 1 ? 'Ver resultado' : 'Próxima questão'} 
          <ArrowRight size={16} />
        </button>
      </div>
    </section>
  );
}

interface CardStudyProps {
  cards: Flashcard[] | null;
}

export function CardStudy({ cards }: CardStudyProps) {
  const parsedCards = useMemo(() => cards || [], [cards]);
  const [index, setIndex] = useState(0);
  const [revealed, setRevealed] = useState(false);
  const [ratings, setRatings] = useState<(boolean | null)[]>(() => parsedCards.map(() => null));

  const done = ratings.filter(v => v !== null).length;
  const known = ratings.filter(v => v === true).length;
  const card = parsedCards[index];

  const rate = (value: boolean) => {
    if (!revealed || ratings[index] !== null) return;
    setRatings(r => r.map((v, i) => i === index ? value : v));
    setRevealed(false);
    setIndex(i => Math.min(i + 1, parsedCards.length - 1));
  };

  if (done === parsedCards.length) {
    return (
      <section className="study-panel space-y-4 text-center" style={{ color: '#382A34' }}>
        <h3 className="text-xl font-bold text-text">Revisão concluída</h3>
        <div className="study-score inline-flex items-center gap-4 p-4 rounded-xl bg-rosa-suave">
          <span className="text-3xl font-bold text-primary">{known}/{parsedCards.length}</span>
          <span className="text-gray-600">Cartões que você lembrou</span>
        </div>
        <p className="text-gray-500">{parsedCards.length - known} para revisar novamente.</p>
        <button className="btn-primary" onClick={() => { 
          setRatings(parsedCards.map(() => null)); 
          setIndex(0); 
          setRevealed(false); 
        }}>
          <RotateCcw size={16} /> Revisar novamente
        </button>
        <p className="text-sm text-gray-500 mt-4">Autoavaliação desta sessão, sem histórico sincronizado.</p>
      </section>
    );
  }

  return (
    <section className="study-panel space-y-4" style={{ color: '#382A34' }}>
      <div className="flex items-center justify-between">
        <strong>Cartão {index + 1} de {parsedCards.length}</strong>
        <span className="text-sm text-gray-500">{done} revisados</span>
      </div>
      <progress 
        className="w-full h-2 rounded-full bg-rosa-suave" 
        value={done} 
        max={parsedCards.length} 
        aria-label="Cartões revisados"
      >
        <div className="h-full rounded-full bg-primary" style={{ width: `${(done / parsedCards.length) * 100}%` }} />
      </progress>

      <div className="study-card aspect-[4/3] rounded-2xl border border-rosa-suave bg-surface p-6 flex flex-col justify-center">
        <span className="text-xs text-gray-400 uppercase tracking-wide mb-2">Pergunta</span>
        <p className="text-xl font-medium text-text flex-1 flex items-center">{card.front}</p>
        
        {revealed && (
          <>
            <hr className="my-4 border-rosa-suave" />
            <span className="text-xs text-gray-400 uppercase tracking-wide mb-2">Resposta</span>
            <p className="text-lg text-text flex-1 flex items-center">{card.back}</p>
          </>
        )}
      </div>

      {revealed ? (
        <div className="flex gap-3">
          <button className="btn-secondary flex-1" onClick={() => rate(false)}>
            Preciso revisar
          </button>
          <button className="btn-primary flex-1" onClick={() => rate(true)}>
            Lembrei!
          </button>
        </div>
      ) : (
        <button className="btn-primary w-full py-3" onClick={() => setRevealed(true)}>
          Revelar resposta
        </button>
      )}
    </section>
  );
}

function cn(...classes: (string | boolean | undefined | null)[]) {
  return classes.filter(Boolean).join(' ');
}
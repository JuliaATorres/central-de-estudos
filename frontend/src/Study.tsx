import {useState} from 'react'
import {CheckCircle2, XCircle, RotateCcw, ArrowRight, ArrowLeft} from 'lucide-react'
import {makeAttempt,scoreAttempt,type QuizQuestion,type Flashcard} from './study'
export function QuizStudy({questions}:{questions:QuizQuestion[]}){
 const [attempt,setAttempt]=useState(()=>makeAttempt(questions))
 const [answers,setAnswers]=useState<(number|null)[]>(()=>attempt.map(()=>null))
 const [index,setIndex]=useState(0),[finished,setFinished]=useState(false),[review,setReview]=useState(false)
 const current=attempt[index],answer=answers[index]
 const score=scoreAttempt(attempt,answers)
 const reset=(retry:QuizQuestion[]=questions)=>{const next=makeAttempt(retry);setAttempt(next);setAnswers(next.map(()=>null));setIndex(0);setFinished(false);setReview(false)}
 if(finished)return <section className="study-panel"><h3>Simulado concluído</h3><div className="study-score"><strong>{score.percentage}%</strong><span>{score.correct} de {score.total} corretas</span></div>
 <div className="study-results"><span>Acertos: <b>{score.correct}</b></span><span>Erros: <b>{score.incorrect}</b></span></div>
 <div className="study-actions"><button className="secondary-btn" onClick={()=>setReview(!review)}>{review?'Ocultar revisão':'Revisar respostas'}</button><button className="study-primary" onClick={()=>reset()}><RotateCcw size={16}/> Refazer simulado</button>{score.incorrect>0&&<button className="secondary-btn" onClick={()=>reset(attempt.filter((q,i)=>!q.answerOptions[answers[i]??-1]?.isCorrect))}>Refazer erros</button>}</div>
 {review&&<div className="question-list">{attempt.map((q,i)=><article className="question" key={i}><h3>{i+1}. {q.question}</h3>{q.answerOptions.map((o,j)=><div className={'study-review '+(o.isCorrect?'correct':answers[i]===j?'wrong':'')} key={j}><strong>{o.isCorrect?'Correta':answers[i]===j?'Sua resposta':'Alternativa'}: {o.text}</strong>{o.rationale&&<p>{o.rationale}</p>}</div>)}</article>)}</div>}
 <p className="study-muted">Resultado desta sessão. O histórico ainda não é salvo entre dispositivos.</p></section>
 const choose=(i:number)=>{if(answer!==null)return;setAnswers(a=>a.map((v,j)=>j===index?i:v))}
 return <section className="study-panel">
 <div className="study-top"><strong>Questão {index+1} de {attempt.length}</strong><span>{score.correct+score.incorrect} respondidas</span></div>
 <progress className="study-progress" value={score.correct+score.incorrect} max={attempt.length} aria-label="Questões respondidas"/>
 <h3 className="study-prompt">{current.question}</h3>
 <div className="study-options" role="group" aria-label="Alternativas">{current.answerOptions.map((o,i)=>{
 const marked=answer===i,correct=answer!==null&&o.isCorrect,wrong=marked&&!o.isCorrect
 return <button type="button" className={'study-option'+(correct?' correct':wrong?' wrong':'')} key={i} aria-pressed={marked} disabled={answer!==null} onClick={()=>choose(i)}><span className="study-letter">{String.fromCharCode(65+i)}</span><span>{o.text}</span>{correct?<CheckCircle2 size={20}/>:wrong?<XCircle size={20}/>:null}</button>
 })}</div>
 {answer!==null&&<div className={'study-feedback '+(current.answerOptions[answer].isCorrect?'correct':'wrong')} role="status"><strong>{current.answerOptions[answer].isCorrect?'Resposta correta!':'Resposta incorreta.'}</strong>{current.answerOptions[answer].rationale&&<p>{current.answerOptions[answer].rationale}</p>}{!current.answerOptions[answer].isCorrect&&current.answerOptions.find(o=>o.isCorrect)?.rationale&&<p><b>Explicação da correta: </b>{current.answerOptions.find(o=>o.isCorrect)?.rationale}</p>}</div>}
 <div className="study-actions"><button className="secondary-btn" disabled={index===0} onClick={()=>setIndex(i=>i-1)}><ArrowLeft size={16}/> Anterior</button><button className="study-primary" disabled={answer===null} onClick={()=>index===attempt.length-1?setFinished(true):setIndex(i=>i+1)}>{index===attempt.length-1?'Ver resultado':'Próxima questão'} <ArrowRight size={16}/></button></div>
 </section>
}
export function CardStudy({cards}:{cards:Flashcard[]}){
 const [index,setIndex]=useState(0),[revealed,setRevealed]=useState(false)
 const [ratings,setRatings]=useState<(boolean|null)[]>(()=>cards.map(()=>null))
 const done=ratings.filter(v=>v!==null).length,known=ratings.filter(v=>v===true).length
 const card=cards[index]
 const rate=(value:boolean)=>{if(!revealed||ratings[index]!==null)return;setRatings(r=>r.map((v,i)=>i===index?value:v));setRevealed(false);setIndex(i=>Math.min(i+1,cards.length-1))}
 if(done===cards.length)return <section className="study-panel"><h3>Revisão concluída</h3><div className="study-score"><strong>{known}/{cards.length}</strong><span>Cartões que você lembrou</span></div><p>{cards.length-known} para revisar novamente.</p><button className="study-primary" onClick={()=>{setRatings(cards.map(()=>null));setIndex(0);setRevealed(false)}}><RotateCcw size={16}/> Revisar novamente</button><p className="study-muted">Autoavaliação desta sessão, sem histórico sincronizado.</p></section>
 return <section className="study-panel"><div className="study-top"><strong>Cartão {index+1} de {cards.length}</strong><span>{done} revisados</span></div><progress className="study-progress" value={done} max={cards.length} aria-label="Cartões revisados"/><div className="study-card"><span className="study-muted">Pergunta</span><p>{card.front}</p>{revealed&&<><hr/><span className="study-muted">Resposta</span><p>{card.back}</p></>}</div>{revealed?<div className="study-actions"><button className="secondary-btn" onClick={()=>rate(false)}>Preciso revisar</button><button className="study-primary" onClick={()=>rate(true)}>Lembrei!</button></div>:<button className="study-primary" onClick={()=>setRevealed(true)}>Revelar resposta</button>}</section>
}

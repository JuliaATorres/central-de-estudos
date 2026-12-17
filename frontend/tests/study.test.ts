import test from 'node:test'
import assert from 'node:assert/strict'
import {parseQuiz,parseCards,makeAttempt,scoreAttempt} from '../src/study.ts'
const quiz={questions:[{type:'multiple_choice',question:'Pergunta',answerOptions:[{text:'A',isCorrect:true,rationale:'Motivo A'},{text:'B',isCorrect:false,rationale:'Motivo B'}]}]}
test('reads exported multiple-choice schema',()=>{assert.deepEqual(parseQuiz(quiz),quiz.questions.map(({question,answerOptions})=>({question,answerOptions})))})
test('does not invent a key',()=>{assert.equal(parseQuiz({questions:[{question:'Q',answerOptions:[{text:'A'},{text:'B'}]}]}),null)})
test('rejects two correct answers and duplicates',()=>{for(const answerOptions of [[{text:'A',isCorrect:true},{text:'B',isCorrect:true}],[{text:'A',isCorrect:true},{text:'A',isCorrect:false}]])assert.equal(parseQuiz({questions:[{question:'Q',answerOptions}]}),null)})
test('rejects unsupported question types and malformed structure',()=>{assert.equal(parseQuiz({questions:[{...quiz.questions[0],type:'short_answer'}]}),null);assert.equal(parseQuiz({questions:[null]}),null);assert.equal(parseQuiz({questions:[]}),null)})
test('shuffle preserves associated keys and rationales without modifying source',()=>{const original=parseQuiz(quiz)!;const reordered=makeAttempt(original,()=>0);assert.equal(reordered[0].answerOptions[1].isCorrect,true);assert.equal(reordered[0].answerOptions[1].rationale,'Motivo A');assert.equal(original[0].answerOptions[0].text,'A')})
test('counts mistakes and unanswered separately',()=>{const q=parseQuiz(quiz)![0];assert.deepEqual(scoreAttempt([q,q,q],[0,1,null]),{correct:1,incorrect:1,unanswered:1,total:3,percentage:33})})
test('rejects out-of-range answer',()=>{const q=parseQuiz(quiz)![0];assert.equal(scoreAttempt([q],[200]).unanswered,1)})
test('reads textual NotebookLM blocks and direct strings',()=>{assert.deepEqual(parseCards({cards:[{front:{flashcardContentBlock:[{type:'text',content:'Q'}]},back:{flashcardContentBlock:[{type:'text',content:'A'},{type:'text',content:'B'}]}},{front:'X',back:'Y'}]}),[{front:'Q',back:'A\n\nB'},{front:'X',back:'Y'}])})
test('rejects empty and unsupported flashcard blocks',()=>{assert.equal(parseCards({cards:[{front:'Q',back:''}]}),null);assert.equal(parseCards({cards:[{front:'Q',back:{flashcardContentBlock:[{type:'image',content:'A'}]}}]}),null)})

// Regression tests for material opening (double parsing fix)
test('parseQuiz returns structured data for TextContent consumption',()=>{
  const rawQuiz={questions:[{type:'multiple_choice',question:'Qual é a capital do Brasil?',answerOptions:[{text:'Brasília',isCorrect:true,rationale:'Brasília é a capital federal.'},{text:'Rio de Janeiro',isCorrect:false,rationale:'Foi capital até 1960.'},{text:'São Paulo',isCorrect:false,rationale:'É a maior cidade, mas não a capital.'}]}]}
  const parsed=parseQuiz(rawQuiz)
  assert.ok(parsed!==null)
  assert.equal(parsed!.length,1)
  assert.equal(parsed![0].question,'Qual é a capital do Brasil?')
  assert.equal(parsed![0].answerOptions.length,3)
  assert.ok(parsed![0].answerOptions.some(o=>o.isCorrect))
  assert.ok(parsed![0].answerOptions.every(o=>typeof o.rationale==='string' && o.rationale.length>0))
})

test('parseCards returns structured data for TextContent consumption',()=>{
  const rawCards={cards:[{front:'O que é fotossíntese?',back:{flashcardContentBlock:[{type:'text',content:'Processo pelo qual plantas verdes convertem luz em energia química.'}]}},{front:'Fórmula da água',back:'H₂O'}]}
  const parsed=parseCards(rawCards)
  assert.ok(parsed!==null)
  assert.equal(parsed!.length,2)
  assert.equal(parsed![0].front,'O que é fotossíntese?')
  assert.ok(parsed![0].back.includes('Processo pelo qual plantas'))
  assert.equal(parsed![1].front,'Fórmula da água')
  assert.equal(parsed![1].back,'H₂O')
})

test('parseQuiz accepts raw content with empty rationale (rationale is optional)',()=>{
  const rawQuiz={questions:[{type:'multiple_choice',question:'Teste',answerOptions:[{text:'A',isCorrect:true},{text:'B',isCorrect:false}]}]}
  const parsed=parseQuiz(rawQuiz)
  assert.ok(parsed!==null)
  assert.equal(parsed!.length,1)
  assert.equal(parsed![0].answerOptions[0].rationale,'')
  assert.equal(parsed![0].answerOptions[1].rationale,'')
})

test('parseQuiz rejects raw content with duplicate answer text',()=>{
  const rawQuiz={questions:[{type:'multiple_choice',question:'Teste',answerOptions:[{text:'A',isCorrect:true,rationale:'R1'},{text:'A',isCorrect:false,rationale:'R2'}]}]}
  assert.equal(parseQuiz(rawQuiz),null)
})
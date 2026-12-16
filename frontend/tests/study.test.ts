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

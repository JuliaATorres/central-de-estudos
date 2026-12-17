import test from 'node:test';
import assert from 'node:assert/strict';
import {mergeHistory,type HistoryRecord} from '../src/remote/history';
import {LabSession} from '../src/remote/api';
const record=(id:string,date:string,correct:boolean):HistoryRecord=>({session:{id,subjectId:'subject',dateISO:'2026-12-17',minutes:2,modality:'Questões'},attempts:[{id:'att-'+id,sessionId:id,questionId:'stable-q',subjectId:'subject',dateISO:'2026-12-17',answeredAtISO:date,isCorrect:correct,isFirstAttempt:true,attemptNumber:1}]});
test('history merges sessions and corrects repeated questions across devices',()=>{
 const a=record('s1','2026-12-17T10:00:00Z',false),b=record('s2','2026-12-17T10:10:00Z',true);
 const m=mergeHistory([b],[a,b]);
 assert.equal(m.sessions.length,2);assert.deepEqual(m.questionAttempts.map(x=>[x.attemptNumber,x.isFirstAttempt]),[[1,true],[2,false]]);
 assert.equal(m.sessions.find(s=>s.id==='s2')?.repeatedCorrect,1);
});
test('history API paginates and transmits a stable key',async()=>{
 const a=record('s1','2026-12-17T10:00:00Z',true);let calls=0;
 const api=new LabSession('https://central-estudos-real.onrender.com',(async(url,opts)=>{
  const json=(v:unknown)=>new Response(JSON.stringify(v),{headers:{'Content-Type':'application/json'}});
  if(String(url).endsWith('/auth/session'))return json({authenticated:true,mode:'real-study-cloud',email:'test@example.test',session_token:'fake'});
  if(opts?.method==='POST'){assert.equal(new Headers(opts.headers).get('Idempotency-Key'),'s1');return json({saved:true,id:'s1'});}
  calls++;return calls===1?json({records:[a],next:1}):json({records:[],next:null});
 }) as typeof fetch,'real-study-cloud');
 await api.login('test.mock.token');assert.equal((await api.history()).length,1);await api.saveHistory(a);assert.equal(calls,2);
});

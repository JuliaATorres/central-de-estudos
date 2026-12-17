import test from 'node:test';
import assert from 'node:assert/strict';
import {LabSession} from '../src/remote/api';
import {mapCatalog} from '../src/remote/mapCatalog';
import type {Catalog} from '../src/remote/catalog';
const endpoint='https://central-estudos-real.onrender.com';
const json=(x:unknown,status=200)=>new Response(JSON.stringify(x),{status,headers:{'Content-Type':'application/json'}});
const catalog:Catalog={collections:[{id:'c1',name:'Anatomia',notebooks:[{id:'n1',title:'Tópico',sources:[{id:'s1',title:'PDF'}],generations:[{id:'g1',created_at:'2026-12-17',outputs:{quiz:{title:'Questões reais'},report:{title:'Resumo real'},flashcards:{title:'Cartões'}}}]}]}]};
test('only authenticated real session may read catalog and uses exchanged token',async()=>{
 const requests:{path:string;auth:string|null;method:string}[]=[];
 const s=new LabSession(endpoint,(async(url,opts)=>{
   const path=String(url).replace(endpoint,'');requests.push({path,auth:new Headers(opts?.headers).get('Authorization'),method:opts?.method||'GET'});
   if(path==='/auth/session')return json({authenticated:true,mode:'real-study-cloud',email:'test@example.test',session_token:'mock-session'});
   if(path==='/catalogo')return json(catalog);
   return json({});
 }) as typeof fetch,'real-study-cloud');
 await assert.rejects(()=>s.catalog());
 await s.login('test.mock.token');assert.equal(s.signedIn,true);
 assert.deepEqual(await s.catalog(),catalog);
 assert.equal(requests[0].method,'POST');assert.equal(requests[0].auth,'Bearer test.mock.token');
 assert.equal(requests[1].auth,'Bearer mock-session');
 s.logout();assert.equal(s.signedIn,false);
 await assert.rejects(()=>s.catalog());
});
test('reject wrong backend mode and unauthorized request clears session',async()=>{
 const bad=new LabSession(endpoint,(async()=>json({authenticated:true,mode:'synthetic-write-lab',email:'test@example.test',session_token:'bad'})) as typeof fetch,'real-study-cloud');
 await assert.rejects(()=>bad.login('test.mock.token'));assert.equal(bad.signedIn,false);
 const s=new LabSession(endpoint,(async(url)=>String(url).endsWith('/auth/session')?json({authenticated:true,mode:'real-study-cloud',email:'test@example.test',session_token:'mock-session'}):json({},401)) as typeof fetch,'real-study-cloud');
 await s.login('test.mock.token');await assert.rejects(()=>s.catalog());assert.equal(s.signedIn,false);
});
test('catalog mapping uses actual data, leaves empty history and refuses invalid content',async()=>{
 const {state,warnings}=await mapCatalog(catalog,'test@example.test',{content:async m=>{
   if(m.kind==='quiz')return {questions:[{question:'Q',answerOptions:[{text:'wrong',isCorrect:false},{text:'right',isCorrect:true,rationale:'because'}]}]};
   if(m.kind==='report')return '# Report';
   return {cards:[{front:'Q',back:''}]};
 }});
 assert.equal(state.isDemoData,false);assert.equal(state.profile.email,'test@example.test');
 assert.equal(state.tasks.length,0);assert.equal(state.sessions.length,0);assert.equal(state.materials.length,0);
 const generated=state.subjects[0].topics[0].generatedMaterials!;
 assert.equal(generated.length,2);assert.equal(generated.find(x=>x.kind==='Questões')?.questions?.[0].correctIndex,1);
 assert.deepEqual(warnings,['Cartões']);
});
test('empty real catalog does not fall back to demonstration',async()=>{
 const {state,warnings}=await mapCatalog({collections:[]},'test@example.test',{content:async()=>{throw Error('should not read')}});
 assert.equal(state.subjects.length,0);assert.equal(state.questionAttempts.length,0);assert.deepEqual(warnings,[]);
});
test('rejects invalid origin',()=>assert.throws(()=>new LabSession('https://example.test',undefined,'real-study-cloud')));

test('maps only validated Drive file IDs for original PDFs', async()=>{
 const c=structuredClone(catalog);
 Object.assign(c.collections[0].notebooks[0].sources[0],{drive_file_id:'valid_Original-123'});
 const r=await mapCatalog(c,'test@example.invalid',{content:async()=>{throw Error('skip')}});
 assert.equal(r.state.subjects[0].topics[0].sources?.[0].driveFileId,'valid_Original-123');
 Object.assign(c.collections[0].notebooks[0].sources[0],{drive_file_id:'https://untrusted.example'});
 const q=await mapCatalog(c,'test@example.invalid',{content:async()=>{throw Error('skip')}});
 assert.equal(q.state.subjects[0].topics[0].sources?.[0].driveFileId,undefined);
});

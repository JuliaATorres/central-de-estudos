import test from 'node:test';
import assert from 'node:assert/strict';
import {LabSession,ApiError} from '../src/remote/api';
import {workspaceOf,applyWorkspace,validWorkspacePage} from '../src/remote/workspace';
import {INITIAL_STUDY_STATE} from '../src/data/initialData';

test('workspace excludes academic catalog, history, auth and demos',()=>{
 const s={...INITIAL_STUDY_STATE,tasks:[]};
 const w=workspaceOf(s);
 assert.deepEqual(Object.keys(w).sort(),['marks','preferences','profile','tasks']);
 assert.equal('email' in w.profile,false);
 const next=applyWorkspace(s,{...w,preferences:{...w.preferences,defaultReminderMinutes:10}});
 assert.equal(next.preferences.defaultReminderMinutes,10);
 assert.equal(next.profile.email,s.profile.email);
 assert.equal(next.sessions,s.sessions);assert.deepEqual(next.subjects.map(x=>x.id),s.subjects.map(x=>x.id));
 assert.equal(validWorkspacePage({revision:0,workspace:null}),true);
 assert.equal(validWorkspacePage({revision:2,workspace:null}),false);
});
test('workspace requests use revision key and conflict never clears authenticated session',async()=>{
 const calls:Array<{url:string,opts?:RequestInit}>=[];
 const workspace=workspaceOf({...INITIAL_STUDY_STATE,tasks:[]});
 const fetcher=async (input:RequestInfo|URL,opts?:RequestInit)=>{
   const url=String(input);calls.push({url,opts});
   if(url.endsWith('/auth/session'))return Response.json({authenticated:true,mode:'real-study-cloud',email:'test@example.invalid',session_token:'synthetic'});
   if(opts?.method==='POST')return Response.json({detail:'Conflict'},{status:409});
   return Response.json({revision:4,workspace});
 };
 const client=new LabSession('https://example.onrender.com',fetcher as typeof fetch,'real-study-cloud');
 await client.login('a.b.c');
 assert.equal((await client.workspace()).revision,4);
 await assert.rejects(client.saveWorkspace(4,workspace),(e:unknown)=>e instanceof ApiError&&e.status===409);
 assert.equal(client.signedIn,true);
 const request=calls.at(-1)!;
 assert.equal(new Headers(request.opts?.headers).get('Idempotency-Key'),'workspace-4');
 assert.equal(JSON.parse(String(request.opts?.body)).revision,4);
});

test('marks preserve completion/favorites through catalog refresh and relogin',()=>{
 const s={...INITIAL_STUDY_STATE,subjects:INITIAL_STUDY_STATE.subjects.map(sub=>({...sub,topics:sub.topics.map(top=>({...top,completed:true}))}))};
 const w=workspaceOf(s);
 const fresh={...INITIAL_STUDY_STATE,subjects:INITIAL_STUDY_STATE.subjects.map(sub=>({...sub,topics:sub.topics.map(top=>({...top,completed:false}))}))};
 const loaded=applyWorkspace(fresh,w);
 assert.ok(loaded.subjects.every(sub=>sub.topics.every(top=>top.completed)));
});

import test from 'node:test';
import assert from 'node:assert/strict';
import {calendarEvent,exportCalendarEvent,requestCalendarAuth} from '../src/remote/calendar';
import type {StudyTask,StudyPreferences} from '../src/types/study';
const task={id:'task-test',title:'Prova',dateISO:'2026-12-17',endDateISO:'2026-12-17',allDay:true} as StudyTask;
const prefs={timezone:'America/Sao_Paulo',notificationsEnabled:true,defaultReminderMinutes:30} as StudyPreferences;
test('all-day calendar uses exclusive end and reminders',()=>{const v=calendarEvent(task,prefs);assert.deepEqual(v.end,{date:'2026-12-18'});assert.deepEqual(v.reminders.overrides,[{method:'popup',minutes:30}]);});
test('calendar rejects wrong Google account',async()=>{
 const oauth={initTokenClient:(opts:any)=>({requestAccessToken:()=>opts.callback({access_token:'test',expires_in:3600,scope:'https://www.googleapis.com/auth/calendar.events.owned'})})};
 await assert.rejects(()=>requestCalendarAuth('test@example.test',oauth,(async()=>new Response(JSON.stringify({email:'other@example.test',email_verified:true}))) as typeof fetch),/mesma conta/);
});
test('calendar export only updates its own duplicate event',async()=>{
 let id='',n=0;const fetcher=(async(_url,opts)=>{n++;
  if(opts?.method==='POST'){id=JSON.parse(String(opts.body)).id;return new Response('',{status:409})}
  if(opts?.method==='PATCH')return new Response(JSON.stringify({id}));
  return new Response(JSON.stringify({extendedProperties:{private:{learnthruTaskId:'task-test'}}}));
 }) as typeof fetch;
 assert.equal(await exportCalendarEvent(task,prefs,{token:'fake',expiresAt:Date.now()+10000},fetcher),id);assert.equal(n,3);
});
import {createCalendarTask,listCalendar,toCalendarTask,changeCalendarTask} from '../src/remote/calendar';
const auth={token:'fake',expiresAt:Date.now()+999999};
test('imports timed events in São Paulo and all-day inclusive end',()=>{
 const e=toCalendarTask({id:'x',summary:'Aula',start:{dateTime:'2026-12-17T14:00:00Z'},end:{dateTime:'2026-12-17T15:00:00Z'}});
 assert.equal(e?.time,'11:00');assert.equal(e?.externalEventId,'x');
 const day=toCalendarTask({id:'x',start:{date:'2026-12-17'},end:{date:'2026-12-19'}});
 assert.equal(day?.endDateISO,'2026-12-18');assert.equal(day?.allDay,true);
});
test('list fetches every page',async()=>{
 let n=0;const f=(async()=>new Response(JSON.stringify(++n===1?{items:[{id:'a'}],nextPageToken:'p'}:{items:[{id:'b'}]}))) as typeof fetch;
 assert.deepEqual((await listCalendar(auth,{start:'2026-01-01T00:00:00Z',end:'2027-01-01T00:00:00Z'},f)).map(e=>e.id),['a','b']);
});
test('automatic creation never overwrites existing event',async()=>{
 let id='',methods:string[]=[];const f=(async(_,o)=>{methods.push(o?.method||'GET');if(o?.method==='POST'){id=JSON.parse(String(o.body)).id;return new Response('',{status:409})}return new Response(JSON.stringify({id,summary:'Changed in Google',extendedProperties:{private:{learnthruTaskId:task.id}}}));}) as typeof fetch;
 assert.equal((await createCalendarTask(task,prefs,auth,f)).summary,'Changed in Google');assert.deepEqual(methods,['POST','GET']);
});
test('external edit refuses events with guests and uses conditional writes',async()=>{
 const e={id:'ext',etag:'"v1"',start:{date:'2026-12-17'},end:{date:'2026-12-18'}};
 await assert.rejects(()=>changeCalendarTask({...e,attendees:[{}]},task,prefs,auth,fetch),/convidados/);
 let tag='';const f=(async(_,o)=>{tag=new Headers(o?.headers).get('if-match')||'';return new Response('',{status:412})}) as typeof fetch;
 await assert.rejects(()=>changeCalendarTask(e,task,prefs,auth,f),/mudou/);assert.equal(tag,'"v1"');
});
test('explicit no reminders remains no reminders; instant reminder has valid end',()=>{
 const e=calendarEvent({...task,allDay:false,time:'14:00',endTime:'14:00',reminders:[]},prefs);assert.equal('dateTime' in e.end?e.end.dateTime:'','2026-12-17T14:01:00');assert.deepEqual(e.reminders.overrides,[]);
});

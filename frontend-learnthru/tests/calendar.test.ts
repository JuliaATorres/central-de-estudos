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

import {CLIENT_ID} from './api';
import type {StudyTask,StudyPreferences} from '../types/study';
const SCOPE='https://www.googleapis.com/auth/calendar.events.owned';
type GoogleTokenResponse={access_token?:string;expires_in?:number|string;scope?:string;error?:string};
type TokenClient={requestAccessToken:()=>void};
type CalendarOAuth={initTokenClient:(options:{client_id:string;scope:string;login_hint:string;include_granted_scopes:boolean;callback:(response:GoogleTokenResponse)=>void;error_callback:()=>void})=>TokenClient};
export type CalendarAuth={token:string;expiresAt:number};
export function requestCalendarAuth(email:string,oauth:CalendarOAuth,fetcher=fetch):Promise<CalendarAuth>{
 return new Promise((resolve,reject)=>{
  const c=oauth.initTokenClient({client_id:CLIENT_ID,scope:'openid email '+SCOPE,login_hint:email,include_granted_scopes:false,
   error_callback:()=>reject(new Error('Autorização cancelada ou janela bloqueada.')),
   callback:async r=>{
    try{
      if(r.error||!r.access_token||!r.scope?.split(' ').includes(SCOPE))throw new Error('Permissão para Agenda não concedida.');
      const res=await fetcher('https://www.googleapis.com/oauth2/v3/userinfo',{headers:{Authorization:'Bearer '+r.access_token},credentials:'omit',cache:'no-store',redirect:'error',referrerPolicy:'no-referrer'});
      if(!res.ok)throw new Error('Não foi possível verificar a conta Google.');
      const info=await res.json();
      if(info.email_verified!==true||typeof info.email!=='string'||info.email.toLowerCase()!==email.toLowerCase())throw new Error('Selecione a mesma conta autenticada no Learnthru.');
      const ttl=Number(r.expires_in);if(!Number.isFinite(ttl)||ttl<=0)throw new Error('Token de Agenda inválido.');
      resolve({token:r.access_token,expiresAt:Date.now()+ttl*1000});
    }catch(e){reject(e)}
   }});
  c.requestAccessToken();
 })
}
function tomorrow(date:string){const d=new Date(date+'T00:00:00Z');if(!Number.isFinite(d.getTime()))throw Error('Data inválida.');d.setUTCDate(d.getUTCDate()+1);return d.toISOString().slice(0,10)}
export function calendarEvent(task:StudyTask,prefs:StudyPreferences){
 const date=task.dateISO,endDate=task.endDateISO||date,tz=task.timezone||prefs.timezone||'America/Sao_Paulo';
 if(!/^\d{4}-\d{2}-\d{2}$/.test(date)||!/^\d{4}-\d{2}-\d{2}$/.test(endDate)||endDate<date)throw Error('Data de compromisso inválida.');
 const start=task.allDay?{date}:{dateTime:date+'T'+task.time+':00',timeZone:tz};
 let end:{date:string}|{dateTime:string;timeZone:string};
 if(task.allDay)end={date:tomorrow(endDate)};
 else{
   const st=task.time,et=task.endTime;
   if(!/^\d{2}:\d{2}$/.test(st)||!et||!/^\d{2}:\d{2}$/.test(et)||endDate+'T'+et<date+'T'+st)throw Error('Informe horário final posterior ao início.');
   if(endDate===date&&et===st){const next=new Date(date+'T'+st+':00Z');next.setUTCMinutes(next.getUTCMinutes()+1);end={dateTime:next.toISOString().slice(0,19),timeZone:tz};}
   else end={dateTime:endDate+'T'+et+':00',timeZone:tz};
 }
 const reminders=(task.reminders!==undefined?task.reminders.map(r=>({method:r.method==='email'?'email':'popup',minutes:r.minutesBefore})):prefs.notificationsEnabled?[{method:'popup',minutes:prefs.defaultReminderMinutes}]:[]).filter(r=>Number.isInteger(r.minutes)&&r.minutes>=0&&r.minutes<=40320).slice(0,5);
 return {summary:task.title,description:task.description||'',start,end,reminders:{useDefault:false,overrides:reminders},extendedProperties:{private:{learnthruTaskId:task.id,learnthruCategory:task.category||'Compromisso pessoal',learnthruSubject:task.subjectId||'',learnthruSubjectCode:task.subjectCode||'',learnthruStatus:task.status||'pending'}}};
}
export async function exportCalendarEvent(task:StudyTask,prefs:StudyPreferences,auth:CalendarAuth,fetcher=fetch){
 if(Date.now()>=auth.expiresAt)throw Error('Permissão expirada. Autorize novamente.');
 const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode('learnthru:'+task.id));
 const id='lt'+[...new Uint8Array(digest)].map(x=>x.toString(16).padStart(2,'0')).join('');
 const base='https://www.googleapis.com/calendar/v3/calendars/primary/events';
 const headers={Authorization:'Bearer '+auth.token,'Content-Type':'application/json'};
 const opts:RequestInit={headers,credentials:'omit',cache:'no-store',redirect:'error',referrerPolicy:'no-referrer'};
 const body=calendarEvent(task,prefs);
 let result=await fetcher(base,{...opts,method:'POST',body:JSON.stringify({...body,id})});
 if(result.status===409){
   const existing=await fetcher(base+'/'+id,opts);
   if(!existing.ok)throw Error('Evento existente não pôde ser conferido.');
   const record=await existing.json();
   if(record.extendedProperties?.private?.learnthruTaskId!==task.id)throw Error('Conflito de evento. Nada foi alterado.');
   result=await fetcher(base+'/'+id,{...opts,method:'PATCH',body:JSON.stringify(body)});
 }
 if(!result.ok)throw Error(result.status===401?'A autorização expirou.':result.status===403?'Permissão ou API do Google Agenda ainda não habilitada.':'Não foi possível confirmar o evento na Agenda.');
 const event=await result.json();
 if(event.id!==id)throw Error('Evento não confirmado.');
 return event.id as string;
}

// Read a bounded range of the primary calendar, expanding recurring occurrences.
// No event details or credentials are written to localStorage.
export type GoogleEvent={id:string;etag?:string;status?:string;summary?:string;description?:string;start?:{date?:string;dateTime?:string};end?:{date?:string;dateTime?:string};organizer?:{self?:boolean};attendees?:unknown[];eventType?:string;reminders?:{useDefault?:boolean;overrides?:{method:string;minutes:number}[]};extendedProperties?:{private?:Record<string,string>};htmlLink?:string};
const eventsUrl='https://www.googleapis.com/calendar/v3/calendars/primary/events';
function headers(auth:CalendarAuth):RequestInit{
 if(Date.now()>=auth.expiresAt)throw Error('Autorização expirada.');
 return {headers:{Authorization:'Bearer '+auth.token,'Content-Type':'application/json'},credentials:'omit',cache:'no-store',redirect:'error',referrerPolicy:'no-referrer'};
}
async function checked(r:Response){if(!r.ok)throw Error(r.status===401?'Autorização expirada.':r.status===412?'O compromisso mudou no Google. Confira antes de editar novamente.':'Não foi possível sincronizar com o Google Agenda.');return r;}
export async function listCalendar(auth:CalendarAuth,range:{start:string;end:string},fetcher=fetch):Promise<GoogleEvent[]>{
 const all:GoogleEvent[]=[];let page='';
 for(let i=0;i<30;i++){
  const q=new URLSearchParams({timeMin:range.start,timeMax:range.end,singleEvents:'true',orderBy:'startTime',maxResults:'250',timeZone:'America/Sao_Paulo',showDeleted:'false'});
  if(page)q.set('pageToken',page);
  const v=await (await checked(await fetcher(eventsUrl+'?'+q,headers(auth)))).json();
  if(!Array.isArray(v.items??[]))throw Error('Agenda retornou dados inválidos.');
  all.push(...(v.items??[]));page=v.nextPageToken;if(!page)return all;
 }
 throw Error('Agenda acima do limite de leitura.');
}
export function eventId(task:StudyTask){return crypto.subtle.digest('SHA-256',new TextEncoder().encode('learnthru:'+task.id)).then(d=>'lt'+[...new Uint8Array(d)].map(x=>x.toString(16).padStart(2,'0')).join(''))}
export async function createCalendarTask(task:StudyTask,prefs:StudyPreferences,auth:CalendarAuth,fetcher=fetch):Promise<GoogleEvent>{
 const id=await eventId(task),opts=headers(auth),body=calendarEvent(task,prefs);
 let r=await fetcher(eventsUrl,{...opts,method:'POST',body:JSON.stringify({...body,id})});
 // Idempotent retry must never overwrite edits made on Google's side.
 if(r.status===409)r=await fetcher(eventsUrl+'/'+id,opts);
 const v=await (await checked(r)).json();
 if(v.id!==id||v.extendedProperties?.private?.learnthruTaskId!==task.id||v.status==='cancelled')throw Error('Compromisso não confirmado.');
 return v;
}
const categories=['Prova','Aula','Trabalho','Sessão de estudo','Compromisso pessoal'] as const;
const localParts=(v:string)=>{
 const d=new Date(v);if(!Number.isFinite(+d))throw Error('Data Google inválida.');
 const parts=Object.fromEntries(new Intl.DateTimeFormat('en-CA',{timeZone:'America/Sao_Paulo',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).formatToParts(d).map(p=>[p.type,p.value]));
 return {date:parts.year+'-'+parts.month+'-'+parts.day,time:parts.hour+':'+parts.minute};
};
export function toCalendarTask(e:GoogleEvent):StudyTask|null{
 if(!e.id||e.status==='cancelled'||!e.start||!e.end)return null;
 try{
  const allDay=!!e.start.date;
  const s=allDay?{date:e.start.date!,time:'00:00'}:localParts(e.start.dateTime!);
  let end=allDay?{date:new Date(Date.parse(e.end.date!+'T00:00:00Z')-86400000).toISOString().slice(0,10),time:'23:59'}:localParts(e.end.dateTime!);
  const p=e.extendedProperties?.private??{};
  const category=categories.find(c=>c===p.learnthruCategory)||'Compromisso pessoal';
  const durationMinutes=Math.max(0,Math.round((Date.parse(end.date+'T'+end.time+'Z')-Date.parse(s.date+'T'+s.time+'Z'))/60000));
  return {id:'google:'+e.id,externalEventId:e.id,source:'google_calendar',subjectId:p.learnthruSubject||'',subjectCode:p.learnthruSubjectCode||'Pessoal',title:e.summary||'Compromisso sem título',description:e.description,dateISO:s.date,endDateISO:end.date,time:s.time,endTime:end.time,allDay,durationMinutes,materialLabel:'Google Agenda',status:p.learnthruStatus==='done'?'done':'pending',category,type:category==='Prova'?'Questões':category==='Aula'?'Aula':'Leitura',timezone:'America/Sao_Paulo',reminders:e.reminders?.overrides?.map((r,i)=>({id:'google-rem-'+i,method:r.method==='email'?'email':'notification',minutesBefore:r.minutes}))};
 }catch{return null;}
}
export function editableCalendarEvent(e:GoogleEvent){return e.organizer?.self!==false&&!e.attendees?.length&&(!e.eventType||e.eventType==='default')&&!!e.etag}
export async function changeCalendarTask(event:GoogleEvent,task:StudyTask|null,prefs:StudyPreferences,auth:CalendarAuth,fetcher=fetch){
 if(!editableCalendarEvent(event))throw Error('Para alterar este compromisso com convidados ou de tipo especial, use o Google Agenda.');
 const opts=headers(auth);const h=new Headers(opts.headers);h.set('If-Match',event.etag!);
 const url=eventsUrl+'/'+encodeURIComponent(event.id)+'?sendUpdates=none';
 if(!task){await checked(await fetcher(url,{...opts,headers:h,method:'DELETE'}));return null}
 const body=calendarEvent({...task,id:event.extendedProperties?.private?.learnthruTaskId||task.id},prefs);
 // Keep Google default reminder settings unless explicitly changed by the student.
 const existing=toCalendarTask(event);
 const next={...body,extendedProperties:{private:{...event.extendedProperties?.private,...body.extendedProperties.private}}};
 if(JSON.stringify(existing?.reminders)===JSON.stringify(task.reminders)&&event.reminders?.useDefault)next.reminders={useDefault:true,overrides:[]};
 return await (await checked(await fetcher(url,{...opts,headers:h,method:'PATCH',body:JSON.stringify(next)}))).json() as GoogleEvent;
}
export function requestCalendarCode(email:string):Promise<string>{
 const oauth=(window.google?.accounts as unknown as {oauth2?:{initCodeClient:(o:Record<string,unknown>)=>{requestCode:()=>void}}})?.oauth2;
 if(!oauth)return Promise.reject(Error('Login Google indisponível.'));
 return new Promise((resolve,reject)=>{
  oauth.initCodeClient({client_id:CLIENT_ID,scope:'openid email '+SCOPE,ux_mode:'popup',login_hint:email,include_granted_scopes:false,callback:(r:{code?:string;error?:string})=>r.code&&!r.error?resolve(r.code):reject(Error('Autorização não concluída.')),error_callback:()=>reject(Error('Autorização cancelada.'))}).requestCode();
 });
}

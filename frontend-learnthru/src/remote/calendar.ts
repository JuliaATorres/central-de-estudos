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
   if(!/^\d{2}:\d{2}$/.test(st)||!et||!/^\d{2}:\d{2}$/.test(et)||endDate+'T'+et<=date+'T'+st)throw Error('Informe horário final posterior ao início.');
   end={dateTime:endDate+'T'+et+':00',timeZone:tz};
 }
 const reminders=(task.reminders?.length?task.reminders.map(r=>({method:r.method==='email'?'email':'popup',minutes:r.minutesBefore})):prefs.notificationsEnabled?[{method:'popup',minutes:prefs.defaultReminderMinutes}]:[]).filter(r=>Number.isInteger(r.minutes)&&r.minutes>=0&&r.minutes<=40320).slice(0,5);
 return {summary:task.title,description:task.description||'',start,end,reminders:{useDefault:false,overrides:reminders},extendedProperties:{private:{learnthruTaskId:task.id}}};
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

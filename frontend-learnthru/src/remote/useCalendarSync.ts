import {useCallback,useEffect,useRef,useState} from 'react';
import type {LabSession} from './api';
import type {StudyAppState,StudyTask} from '../types/study';
import {requestCalendarAuth,requestCalendarCode,listCalendar,createCalendarTask,changeCalendarTask,toCalendarTask,type CalendarAuth,type GoogleEvent} from './calendar';
type State='checking'|'disconnected'|'connected'|'error';
export function useCalendarSync(client:LabSession|undefined,state:StudyAppState,setState:React.Dispatch<React.SetStateAction<StudyAppState>>,selectedDate:string,workspaceStatus:string){
 const [status,setStatus]=useState<State>(client?'checking':'disconnected'),[message,setMessage]=useState(''),[persistent,setPersistent]=useState(false),[busy,setBusy]=useState(false);
 const [events,setEvents]=useState<GoogleEvent[]>([]);
 const auth=useRef<CalendarAuth|null>(null),configured=useRef(false),live=useRef(true),running=useRef(false),stateRef=useRef(state),dateRef=useRef(selectedDate),workspaceRef=useRef(workspaceStatus);
 stateRef.current=state;dateRef.current=selectedDate;workspaceRef.current=workspaceStatus;
 const install=useCallback((v:{status:string;access_token?:string;expires_in?:number})=>{
  configured.current=v.status!=='not_configured';setPersistent(configured.current);
  if(v.status==='connected'&&v.access_token&&v.expires_in){auth.current={token:v.access_token,expiresAt:Date.now()+v.expires_in*1000};setStatus('connected');setMessage('');return true}
  auth.current=null;setStatus('disconnected');return false;
 },[]);
 const refreshToken=useCallback(async()=>{
  if(auth.current&&auth.current.expiresAt>Date.now()+60000)return auth.current;
  if(configured.current&&client&&install(await client.calendarToken()))return auth.current;
  auth.current=null;setStatus('disconnected');return null;
 },[client,install]);
 const sync=useCallback(async()=>{
  if(!client||running.current||!auth.current)return;
  running.current=true;setBusy(true);
  try{
   const token=await refreshToken();if(!token||!live.current)return;
   const now=new Date(),selected=new Date(dateRef.current+'T12:00:00Z');
   const start=new Date(Math.min(+now,+selected));start.setUTCMonth(start.getUTCMonth()-12);
   const end=new Date(Math.max(+now,+selected));end.setUTCMonth(end.getUTCMonth()+12);
   const loaded=await listCalendar(token,{start:start.toISOString(),end:end.toISOString()});
   if(!live.current)return;
   // Only transfer a local appointment after its workspace write is confirmed.
   // Google is authoritative after transfer; never PATCH on duplicate creation.
   if(workspaceRef.current==='saved'){
    for(const task of stateRef.current.tasks.filter(t=>!t.externalEventId)){
     if(!live.current||!auth.current)break;
     const existing=loaded.find(e=>e.extendedProperties?.private?.learnthruTaskId===task.id);
     const result=existing??await createCalendarTask(task,stateRef.current.preferences,token);
     if(!existing)loaded.push(result);
     if(live.current)setEvents([...loaded]);
     if(live.current)setState(prev=>({...prev,tasks:prev.tasks.filter(t=>t.id!==task.id||JSON.stringify(t)!==JSON.stringify(task))}));
    }
   }
   if(live.current){setEvents(loaded);setStatus('connected');setMessage('')}
  }catch(e){if(live.current){setStatus('error');setMessage(e instanceof Error?e.message:'Não foi possível sincronizar.');}}
  finally{running.current=false;if(live.current)setBusy(false)}
 },[client,refreshToken,setState]);
 useEffect(()=>{
  live.current=true;
  if(client)void client.calendarToken().then(v=>{if(live.current&&install(v))void sync()}).catch(()=>{if(live.current){setStatus('disconnected');setMessage('Não foi possível verificar a conexão persistente.')}})
  return()=>{live.current=false;auth.current=null};
 },[client,install,sync]);
 useEffect(()=>{
  if(!client)return;
  const poll=()=>{if(document.visibilityState==='visible')void sync()};
  const timer=window.setInterval(poll,30000);
  window.addEventListener('focus',poll);document.addEventListener('visibilitychange',poll);
  return()=>{window.clearInterval(timer);window.removeEventListener('focus',poll);document.removeEventListener('visibilitychange',poll)}
 },[client,sync]);
 useEffect(()=>{if(auth.current&&workspaceStatus==='saved')void sync()},[state.tasks,workspaceStatus,selectedDate,sync]);
 const connect=useCallback(async()=>{
  if(!client||running.current)return;
  setBusy(true);setMessage('');
  try{
   if(configured.current){const code=await requestCalendarCode(stateRef.current.profile.email);if(!install(await client.calendarConnect(code)))throw Error('Autorização persistente não confirmada.')}
   else{
    const oauth=(window.google?.accounts as unknown as {oauth2?:Parameters<typeof requestCalendarAuth>[1]})?.oauth2;
    if(!oauth)throw Error('Login Google indisponível.');
    auth.current=await requestCalendarAuth(stateRef.current.profile.email,oauth);setStatus('connected');setPersistent(false);
   }
   await sync();
  }catch(e){setMessage(e instanceof Error?e.message:'Conexão não concluída.');setStatus('error');}
  finally{setBusy(false)}
 },[client,install,sync]);
 const disconnect=useCallback(async()=>{
  if(running.current)return;
  try{if(configured.current&&client)await client.calendarDisconnect();auth.current=null;setEvents([]);setStatus('disconnected');setMessage('Conexão encerrada. Os eventos continuam no Google Agenda.')}
  catch{setMessage('Não foi possível confirmar a desconexão.')}
 },[client]);
 const mutate=useCallback(async(id:string,patch:Partial<StudyTask>|null)=>{
  if(running.current){setMessage('Aguarde a sincronização atual e tente novamente.');return;}
  const event=events.find(e=>'google:'+e.id===id);
  if(!event)return;
  const task=toCalendarTask(event);if(!task)return;
  running.current=true;setBusy(true);
  try{
   const token=await refreshToken();if(!token)throw Error('Conecte a agenda novamente.');
   const next=await changeCalendarTask(event,patch===null?null:{...task,...patch},stateRef.current.preferences,token);
   setEvents(prev=>prev.flatMap(e=>e.id===event.id?(next?[next]:[]):[e]));setMessage('');
  }catch(e){setMessage(e instanceof Error?e.message:'Alteração não confirmada.');setStatus('error')}
  finally{running.current=false;setBusy(false)}
 },[events,refreshToken]);
 const tasks=events.map(toCalendarTask).filter((t):t is StudyTask=>t!==null);
 const linked=new Set(events.map(e=>e.extendedProperties?.private?.learnthruTaskId).filter(Boolean));
 return {status,message,persistent,busy,connect,disconnect,sync,mutate,tasks,linked};
}

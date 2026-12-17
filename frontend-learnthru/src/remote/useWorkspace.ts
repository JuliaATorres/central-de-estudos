import {useCallback,useEffect,useRef,useState} from 'react';
import {ApiError,type LabSession} from './api';
import {applyWorkspace,workspaceOf,type WorkspacePage,type WorkspaceStatus} from './workspace';
import type {StudyAppState} from '../types/study';
export function useWorkspace(state:StudyAppState,setState:React.Dispatch<React.SetStateAction<StudyAppState>>,client?:LabSession,initial?:WorkspacePage){
 const [status,setStatus]=useState<WorkspaceStatus>(client&&initial?'saved':'unavailable');
 const revision=useRef(initial?.revision??0);
 const saved=useRef(JSON.stringify(workspaceOf(state)));
 const active=useRef(true),inFlight=useRef(false),blocked=useRef(false);
 const [tick,setTick]=useState(0);
 const pending=useRef<{revision:number;json:string}|null>(null);
 useEffect(()=>{active.current=true;return()=>{active.current=false}},[]);
 const json=JSON.stringify(workspaceOf(state));
 useEffect(()=>{
   if(!client||!initial||blocked.current||inFlight.current)return;
   if(json===saved.current&&!pending.current){setStatus('saved');return;}
   setStatus('pending');
   const timer=window.setTimeout(()=>{
     if(inFlight.current||blocked.current)return;
     inFlight.current=true;
     const attempt=pending.current??{revision:revision.current,json};
     pending.current=attempt;
     void client.saveWorkspace(attempt.revision,JSON.parse(attempt.json)).then(next=>{
       revision.current=next;saved.current=attempt.json;pending.current=null;
       if(active.current)setTick(v=>v+1);
     }).catch(e=>{
       blocked.current=true;
       if(active.current)setStatus(e instanceof ApiError&&e.status===409?'conflict':'error');
     }).finally(()=>{inFlight.current=false});
   },300);
   return()=>window.clearTimeout(timer);
 },[client,initial,json,tick]);
 const retry=useCallback(()=>{
   if(status!=='error')return;
   blocked.current=false;setTick(v=>v+1);
 },[status]);
 const reload=useCallback(async()=>{
   if(!client||inFlight.current||status!=='conflict')return;
   try{
     const fresh=await client.workspace();
     if(!active.current)return;
     if(!fresh.workspace)throw Error('Nenhum espaço remoto');
     revision.current=fresh.revision;
     pending.current=null;blocked.current=false;
     const next=applyWorkspace(state,fresh.workspace);
     saved.current=JSON.stringify(workspaceOf(next));
     setState(prev=>applyWorkspace(prev,fresh.workspace));setStatus('saved');setTick(v=>v+1);
   }catch{if(active.current)setStatus('conflict')}
 },[client,state,setState,status]);
 useEffect(()=>{
   if(!client||json===saved.current&&!pending.current)return;
   const warn=(event:BeforeUnloadEvent)=>{event.preventDefault();event.returnValue=''};
   window.addEventListener('beforeunload',warn);return()=>window.removeEventListener('beforeunload',warn);
 },[client,json,status,tick]);
 return {workspaceStatus:status,retryWorkspace:retry,reloadWorkspace:reload};
}

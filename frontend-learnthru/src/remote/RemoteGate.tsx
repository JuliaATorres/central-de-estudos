import {applyWorkspace,type WorkspacePage} from './workspace';
import {useCallback, useEffect, useRef, useState, type ReactNode} from 'react';
import {LabSession, session, errorMessage} from './api';
import {loadGoogle,renderGoogle,disableAutoSelect} from './google';
import {mergeHistory} from './history';
import {mapCatalog} from './mapCatalog';
import type {Catalog} from './catalog';
import type {StudyAppState} from '../types/study';

export type RemoteData = {
  session:LabSession; catalog:Catalog; state:StudyAppState; warnings:string[]; historyAvailable:boolean; workspacePage?:WorkspacePage;
  refresh:()=>Promise<void>; logout:()=>void;
};
export function RemoteGate({children}:{children:(data:RemoteData)=>ReactNode}) {
  const googleButton=useRef<HTMLDivElement>(null);
  const epoch=useRef(0);
  const [account,setAccount]=useState('');
  const [data,setData]=useState<{catalog:Catalog;state:StudyAppState;warnings:string[];historyAvailable:boolean;workspacePage?:WorkspacePage}|null>(null);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  const logout=useCallback(()=>{
    epoch.current++;session.logout();disableAutoSelect();setAccount('');setData(null);setBusy(false);setError('');
  },[]);
  const read=useCallback(async (email:string, version:number)=>{
    const catalog=await session.catalog();
    const result=await mapCatalog(catalog,email,session);
    let historyAvailable=false;
    try {const rows=await session.history(); Object.assign(result.state,mergeHistory([],rows));historyAvailable=true;}
    catch { /* Old backend: no history features declared; do not claim persistence. */ }
    let workspacePage:WorkspacePage|undefined;
    try {workspacePage=await session.workspace();result.state=applyWorkspace(result.state,workspacePage.workspace);}
    catch { /* Older backend or unavailable workspace; never claim remote persistence. */ }
    if(version!==epoch.current||!session.signedIn)throw new Error('Sessão encerrada');
    setData({catalog,...result,historyAvailable,workspacePage});
  },[]);
  const refresh=useCallback(async()=>{
    const version=epoch.current;
    try{await read(account,version)}catch(e){
      if(!session.signedIn)logout();
      throw e;
    }
  },[account,read,logout]);
  const login=useCallback(async (credential:string)=>{
    const version=++epoch.current;
    setBusy(true);setError('');
    try {
      const identity=await session.login(credential);
      if(version!==epoch.current)return;
      setAccount(identity.email);
      await read(identity.email,version);
    } catch(e) {
      if(version===epoch.current){session.logout();setAccount('');setData(null);setError(errorMessage(e))}
    } finally {
      if(version===epoch.current)setBusy(false);
    }
  },[read]);
  useEffect(()=>{
    if(data||busy)return;
    let live=true;
    loadGoogle().then(g=>{
      if(live&&googleButton.current)renderGoogle(g,googleButton.current,credential=>void login(credential));
    }).catch(()=>{if(live)setError('Não foi possível carregar o login oficial do Google. Recarregue e tente novamente.')});
    return()=>{live=false};
  },[data,busy,login]);
  // Detect an expired/unauthorized session cleared by the API adapter.
  useEffect(()=>{
    if(!data)return;
    const timer=window.setInterval(()=>{if(!session.signedIn)logout()},1000);
    return()=>window.clearInterval(timer);
  },[data,logout]);
  if(data)return children({session,...data,refresh,logout});
  return <main className="min-h-dvh grid place-items-center bg-[#ECECF0] px-5">
    <section className="bg-white rounded-2xl p-8 max-w-md w-full space-y-5">
      <p className="text-[#3B599A] font-bold text-lg">Learnthru</p>
      <h1 className="text-2xl font-bold text-[#25354F]">Central de Estudos</h1>
      <p className="text-sm text-[#526074]">Entre com sua conta autorizada para acessar disciplinas, documentos e materiais reais.</p>
      {busy?<p role="status">Conectando e carregando seu catálogo…</p>:<div ref={googleButton} />}
      {error&&<p role="alert" className="text-[#A52F48] text-sm">{error}</p>}
      <p className="text-xs text-[#526074]">Sem conta autenticada, nenhum dado acadêmico real é exibido.</p>
    </section>
  </main>;
}

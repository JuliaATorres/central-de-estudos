import {useEffect,useRef,useState} from 'react';
import {useStudy} from '../../context/StudyContext';
import {requestCalendarAuth,exportCalendarEvent,type CalendarAuth} from '../../remote/calendar';
export function CalendarExportPanel({open}:{open:boolean}){
 const {state}=useStudy();
 const auth=useRef<CalendarAuth|null>(null);const epoch=useRef(0);
 const [connected,setConnected]=useState(false),[busy,setBusy]=useState(false),[message,setMessage]=useState(''),[selected,setSelected]=useState('');
 useEffect(()=>{if(!open){epoch.current++;auth.current=null;setConnected(false);setMessage('');setBusy(false);}},[open]);
 useEffect(()=>()=>{epoch.current++;auth.current=null;},[]);
 const authorize=async()=>{
  const oauth=(window.google?.accounts as unknown as {oauth2?:Parameters<typeof requestCalendarAuth>[1]})?.oauth2;
  if(!oauth||!state.profile.email){setMessage('Login Google ainda não disponível.');return;}
  const version=++epoch.current;setBusy(true);setMessage('');
  try{const next=await requestCalendarAuth(state.profile.email,oauth);if(version!==epoch.current)return;auth.current=next;setConnected(true);setMessage('Conta verificada. Escolha um compromisso para enviar.');}
  catch(e){if(version===epoch.current)setMessage(e instanceof Error?e.message:'Autorização não concluída.');}
  finally{if(version===epoch.current)setBusy(false)}
 };
 const send=async()=>{
  const task=state.tasks.find(t=>t.id===selected);if(!task||!auth.current)return;
  const version=epoch.current;setBusy(true);setMessage('');
  try{await exportCalendarEvent(task,state.preferences,auth.current);if(version===epoch.current)setMessage('Evento confirmado na Agenda Google. As notificações dependem das configurações do celular.');}
  catch(e){if(version===epoch.current)setMessage(e instanceof Error?e.message:'Envio não confirmado.');}
  finally{if(version===epoch.current)setBusy(false)}
 };
 return <div className="space-y-4">
  <p className="text-sm text-[#526074]">Envie voluntariamente seus compromissos à agenda principal da mesma conta Google. A autorização é temporária e não é salva. Não serão importados ou apagados eventos existentes.</p>
  <button type="button" onClick={()=>void authorize()} disabled={busy} className="lt-btn lt-btn--primary">{connected?'Renovar autorização Google':'Autorizar Google Agenda'}</button>
  {connected&&<><label className="block text-sm font-semibold">Compromisso para enviar ou atualizar
   <select value={selected} onChange={e=>setSelected(e.target.value)} className="block mt-2 w-full rounded-lg border border-[#D6DDE6] p-3"><option value="">Escolher compromisso</option>{state.tasks.filter(t=>!t.externalEventId).map(t=><option key={t.id} value={t.id}>{t.dateISO} · {t.title}</option>)}</select></label>
   <button type="button" onClick={()=>void send()} disabled={busy||!selected} className="lt-btn lt-btn--primary">Enviar / atualizar na Agenda</button>
   <button type="button" className="lt-btn lt-btn--subtle" disabled={busy} onClick={()=>{auth.current=null;setConnected(false);setMessage('Permissão descartada desta sessão.')}}>Desconectar sessão</button></>}
  {message&&<p role="status" className="text-sm text-[#526074]">{message}</p>}
  <p className="text-xs text-[#526074]">Sincronização automática e importação bidirecional ainda não habilitadas. Para os lembretes, ative notificações no aplicativo Google Agenda do celular.</p>
 </div>;
}
